from datetime import datetime, timedelta, timezone

import pytest
from pydantic import ValidationError

from app.schemas import ClaimInput, PostInput, Register
from app.security import decrypt, encrypt, passwords, public_text


@pytest.mark.parametrize(
    "text",
    [
        "DNI 12.345.678",
        "Número 12345678",
        "Cel 11 3456 7890",
        "mail: vecino@example.com",
        "https://example.com",
    ],
)
def test_reject_personal_data_in_public_text(text):
    with pytest.raises(ValueError):
        public_text(text)


def test_encryption_and_password_hashing():
    secret = {"latitude": -34.6, "proof": "marca azul"}
    cipher = encrypt(secret)
    assert "marca azul" not in cipher
    assert decrypt(cipher) == secret
    hashed = passwords.hash("Strong-password-for-test")
    assert hashed.startswith("$argon2id$")
    assert passwords.verify("Strong-password-for-test", hashed)
    assert not passwords.verify("wrong-password", hashed)


def test_no_full_id_in_private_claim_either():
    with pytest.raises(ValidationError):
        ClaimInput(proof="Mi documento es 12345678")


def test_register_requires_terms_and_adult_confirmation():
    with pytest.raises(ValidationError):
        Register(
            email="person@example.com",
            password="Strong-password-for-test",
            display_name="Alias",
            terms_accepted=False,
            adult_confirmed=False,
        )


@pytest.mark.parametrize(
    "field,value", [("latitude", float("nan")), ("longitude", float("inf")), ("latitude", 90)]
)
def test_reject_invalid_coordinates(field, value):
    data = dict(
        kind="found",
        category="keys",
        title="Llaves",
        description="Unas llaves con un llavero",
        latitude=-34.6,
        longitude=-58.3,
        occurred_on="2026-01-01",
    )
    data[field] = value
    with pytest.raises(ValidationError):
        PostInput(**data)


def test_future_date_is_rejected():
    with pytest.raises(ValidationError):
        PostInput(
            kind="lost",
            category="keys",
            title="Llaves",
            description="Mis llaves con un llavero",
            latitude=-34.6,
            longitude=-58.3,
            occurred_on=(datetime.now(timezone.utc) + timedelta(days=2)).date(),
        )
