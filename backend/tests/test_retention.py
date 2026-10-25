from conftest import complete_return

from app.db import transaction
from app.manage import main


def test_retention_removes_private_evidence_and_keeps_earned_balance(
    client, accounts, found_post, monkeypatch
):
    return_id = complete_return(client, accounts, found_post["id"])
    result = client.post(
        f"/moderation/returns/{return_id}",
        json={"action": "approve", "reason": "Devolución validada"},
        headers=accounts["moderator"]["headers"],
    )
    assert result.status_code == 200
    with transaction() as conn:
        conn.execute(
            "UPDATE returns SET completed_at=now()-interval '31 days' WHERE id=%s", (return_id,)
        )
    monkeypatch.setattr("sys.argv", ["manage", "cleanup"])
    main()
    assert (
        client.get(
            f"/posts/{found_post['id']}/private-location", headers=accounts["finder"]["headers"]
        ).status_code
        == 404
    )
    rows = client.get("/me/claims", headers=accounts["finder"]["headers"]).json()
    assert rows[0]["proof"] == "Prueba eliminada por política de retención"
    with transaction() as conn:
        conn.execute(
            "UPDATE returns SET completed_at=now()-interval '91 days' WHERE id=%s", (return_id,)
        )
    main()
    assert client.get("/auth/me", headers=accounts["finder"]["headers"]).json()["points"] == 100
    with transaction() as conn:
        assert (
            conn.execute("SELECT id FROM posts WHERE id=%s", (found_post["id"],)).fetchone() is None
        )


def test_expired_posts_are_purged(client, accounts, found_post, monkeypatch):
    with transaction() as conn:
        conn.execute(
            "UPDATE posts SET expires_at=now()-interval '31 days' WHERE id=%s", (found_post["id"],)
        )
    monkeypatch.setattr("sys.argv", ["manage", "cleanup"])
    main()
    with transaction() as conn:
        assert (
            conn.execute("SELECT id FROM posts WHERE id=%s", (found_post["id"],)).fetchone() is None
        )
