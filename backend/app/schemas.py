from datetime import date, datetime, timezone
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, EmailStr, Field, field_validator

from .security import public_text

Category = Literal["documents", "wallets", "keys", "electronics", "pets", "other"]


class Register(BaseModel):
    email: EmailStr
    password: str = Field(min_length=12, max_length=128)
    display_name: str = Field(min_length=2, max_length=40)
    terms_accepted: Literal[True]
    adult_confirmed: Literal[True]

    @field_validator("display_name")
    @classmethod
    def safe_name(cls, value):
        return public_text(value)


class Login(BaseModel):
    email: EmailStr
    password: str = Field(max_length=128)


class TokenInput(BaseModel):
    token: str = Field(min_length=20, max_length=200)


class EmailInput(BaseModel):
    email: EmailStr


class ResetInput(TokenInput):
    password: str = Field(min_length=12, max_length=128)


class DeleteInput(BaseModel):
    password: str = Field(max_length=128)


class PostInput(BaseModel):
    kind: Literal["lost", "found"]
    category: Category
    title: str = Field(min_length=4, max_length=90)
    description: str = Field(min_length=10, max_length=1200)
    occurred_on: date
    latitude: float = Field(ge=-80, le=80, allow_inf_nan=False)
    longitude: float = Field(ge=-180, le=180, allow_inf_nan=False)

    @field_validator("title", "description")
    @classmethod
    def no_sensitive_data(cls, value):
        return public_text(value)

    @field_validator("occurred_on")
    @classmethod
    def valid_date(cls, value):
        if value > datetime.now(timezone.utc).date():
            raise ValueError("La fecha no puede ser futura")
        return value


class ClaimInput(BaseModel):
    proof: str = Field(min_length=12, max_length=1000)

    @field_validator("proof")
    @classmethod
    def minimize_evidence(cls, value):
        return public_text(value)


class MessageInput(BaseModel):
    body: str = Field(min_length=1, max_length=1000)

    @field_validator("body")
    @classmethod
    def no_ids(cls, value):
        return public_text(value)


class ReportInput(BaseModel):
    reason: Literal["false", "abuse", "personal_data", "scam", "other"]
    detail: str = Field(min_length=5, max_length=500)


class DecisionInput(BaseModel):
    action: Literal["approve", "hide"]
    reason: str = Field(min_length=5, max_length=300)


class RewardDecision(BaseModel):
    action: Literal["approve", "reject"]
    reason: str = Field(min_length=5, max_length=300)


class PartnerInput(BaseModel):
    name: str = Field(min_length=2, max_length=80)


class CouponInput(BaseModel):
    partner_id: UUID
    title: str = Field(min_length=4, max_length=120)
    terms: str = Field(min_length=10, max_length=1000)
    points_cost: int = Field(ge=1, le=10000)
    stock: int = Field(ge=1, le=10000)
    expires_at: datetime


class RedemptionInput(BaseModel):
    idempotency_key: str = Field(min_length=16, max_length=64, pattern=r"^[a-zA-Z0-9-]+$")


class ConsumeInput(BaseModel):
    code: str = Field(min_length=20, max_length=100)
