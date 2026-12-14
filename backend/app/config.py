from functools import lru_cache

from cryptography.fernet import Fernet
from pydantic import Field, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")
    database_url: str = "postgresql://lost:lost@localhost:5432/lost"
    jwt_secret: str = Field(min_length=32)
    encryption_key: str
    environment: str = "development"
    cors_origins: str = "http://localhost:8081,http://localhost:19006"
    smtp_host: str = "localhost"
    smtp_port: int = 1025
    smtp_user: str = ""
    smtp_password: str = ""
    smtp_starttls: bool = False
    mail_from: str = "Lost Things <no-reply@lost.local>"
    resend_api_key: str = ""
    resend_api_url: str = "https://api.resend.com/emails"
    rate_limits_enabled: bool = True
    public_site_url: str = "https://lostthings.us"
    public_api_url: str = "https://api.lostthings.us"
    geocoder_url: str = "https://nominatim.openstreetmap.org/search"

    @model_validator(mode="after")
    def valid_secrets(self):
        Fernet(self.encryption_key.encode())
        if self.environment == "production":
            if not self.smtp_starttls or "localhost" in self.cors_origins:
                raise ValueError("Producción requiere SMTP TLS y CORS explícito HTTPS")
            if any(not origin.startswith("https://") for origin in self.origins):
                raise ValueError("CORS de producción sólo HTTPS")
        return self

    @property
    def origins(self):
        return [x.strip() for x in self.cors_origins.split(",") if x.strip()]


@lru_cache
def settings():
    return Settings()
