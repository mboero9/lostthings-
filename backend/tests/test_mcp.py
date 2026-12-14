"""Servidor MCP público: protocolo, herramientas, privacidad y borradores."""

import json

import pytest

from app import mcp_server
from app.db import transaction
from app.geocode import PlaceNotFound

HEADERS = {
    "Accept": "application/json, text/event-stream",
    "Content-Type": "application/json",
}
CALLAO = {"name": "Callao, Buenos Aires", "latitude": -34.6037, "longitude": -58.3816}


def rpc(client, method, params=None, request_id=1):
    body = {"jsonrpc": "2.0", "id": request_id, "method": method}
    if params is not None:
        body["params"] = params
    response = client.post("/mcp", json=body, headers=HEADERS)
    assert response.status_code == 200, response.text
    return response.json()


def call(client, tool, arguments):
    data = rpc(client, "tools/call", {"name": tool, "arguments": arguments})
    result = data["result"]
    if result.get("isError"):
        return None, result["content"][0]["text"]
    return result["structuredContent"], None


@pytest.fixture
def fake_geocoder(monkeypatch):
    places = {"estación callao": CALLAO}

    def fake(query, country="ar"):
        hit = places.get(query.lower())
        if not hit:
            raise PlaceNotFound(f"No encontré «{query}».")
        return hit

    monkeypatch.setattr(mcp_server, "geocode", fake)


def test_initialize_and_tool_list(client):
    data = rpc(
        client,
        "initialize",
        {
            "protocolVersion": "2025-06-18",
            "capabilities": {},
            "clientInfo": {"name": "test", "version": "1"},
        },
    )
    info = data["result"]["serverInfo"]
    assert info["name"] == "lost-things"
    assert "Lost Things" in data["result"]["instructions"]
    tools = {t["name"]: t for t in rpc(client, "tools/list")["result"]["tools"]}
    assert set(tools) == {"search_lost_and_found", "get_post", "create_post_draft"}
    assert tools["search_lost_and_found"]["annotations"]["readOnlyHint"] is True
    assert tools["create_post_draft"]["annotations"]["destructiveHint"] is False


def test_get_is_not_a_session_endpoint(client):
    assert client.get("/mcp", headers={"Accept": "text/event-stream"}).status_code == 405


def test_search_finds_active_posts_without_private_data(client, found_post, fake_geocoder):
    data, error = call(
        client,
        "search_lost_and_found",
        {"place": "Estación Callao", "kind": "found", "radius_km": 2},
    )
    assert error is None
    ids = [item["id"] for item in data["items"]]
    assert found_post["id"] in ids
    item = data["items"][ids.index(found_post["id"])]
    assert item["url"].endswith(f"/?post={found_post['id']}")
    assert item["approximate_location"]["uncertainty_m"] == 400
    text = json.dumps(data)
    assert "exact_location_cipher" not in text and "publisher_id" not in text
    assert "example.com" not in text
    assert str(found_post["source"]["latitude"]) not in text
    lost_only, _ = call(
        client, "search_lost_and_found", {"place": "Estación Callao", "kind": "lost"}
    )
    assert found_post["id"] not in [item["id"] for item in lost_only["items"]]


def test_search_reports_unknown_place_and_needs_a_location(client, fake_geocoder):
    _, error = call(client, "search_lost_and_found", {"place": "Lugar inexistente"})
    assert "No encontré" in error
    _, error = call(client, "search_lost_and_found", {})
    assert "lugar" in error


def test_get_post_and_hidden_posts(client, accounts, found_post):
    data, error = call(client, "get_post", {"post_id": found_post["id"]})
    assert error is None and data["title"] == found_post["source"]["title"]
    assert "how_to_claim" in data
    with transaction() as conn:
        conn.execute("UPDATE posts SET status='hidden' WHERE id=%s", (found_post["id"],))
    _, error = call(client, "get_post", {"post_id": found_post["id"]})
    assert "no está activo" in error


def test_draft_round_trip_and_privacy_filter(client, fake_geocoder):
    args = {
        "kind": "lost",
        "category": "wallets",
        "title": "Billetera de cuero marrón",
        "description": "La perdí cerca de la estación, a la tarde.",
        "occurred_on": "2026-01-02",
        "place": "Estación Callao",
    }
    data, error = call(client, "create_post_draft", args)
    assert error is None
    url = data["publish_url"]
    assert "/?draft=" in url and data["draft"]["located"] is True
    token = url.split("draft=")[1]
    with transaction() as conn:
        stored = conn.execute("SELECT token_hash FROM post_drafts").fetchall()
    assert all(row["token_hash"] != token for row in stored)
    draft = client.get(f"/drafts/{token}").json()
    assert draft["title"] == args["title"] and draft["place"] == "Estación Callao"
    assert draft["latitude"] == CALLAO["latitude"]
    assert client.get("/drafts/" + "x" * 32).status_code == 404

    _, error = call(
        client, "create_post_draft", {**args, "description": "Llamame al 11 5555 1234 por favor"}
    )
    assert "Quitá documentos" in error
    _, error = call(client, "create_post_draft", {**args, "occurred_on": "2999-01-01"})
    assert "futura" in error


def test_draft_without_location_and_document_note(client, fake_geocoder):
    data, error = call(
        client,
        "create_post_draft",
        {
            "kind": "found",
            "category": "documents",
            "title": "Documento de identidad",
            "description": "Encontré un documento en un banco de la plaza.",
            "occurred_on": "2026-01-03",
            "place": "Plaza sin nombre conocido",
        },
    )
    assert error is None
    assert data["draft"]["located"] is False and "mapa" in data["note"]
    assert "Registro Civil" in data["legal_note"]


def test_expired_drafts_are_not_served(client, fake_geocoder):
    data, _ = call(
        client,
        "create_post_draft",
        {
            "kind": "lost",
            "category": "keys",
            "title": "Llaves con llavero",
            "description": "Se me cayeron en el andén del subte.",
            "occurred_on": "2026-01-02",
            "place": "Estación Callao",
        },
    )
    token = data["publish_url"].split("draft=")[1]
    with transaction() as conn:
        conn.execute("UPDATE post_drafts SET expires_at=now()-interval '1 minute'")
    assert client.get(f"/drafts/{token}").status_code == 404
