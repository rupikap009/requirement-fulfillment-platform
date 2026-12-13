from functools import lru_cache

from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_env: str = "development"
    secret_key: str = "development-only-not-for-deploy-change-this-secret"
    database_url: str = "sqlite:///./assemble.db"
    web_origins: str = "http://localhost:5173"
    web_origins_extra: str = ""
    gemini_api_key: str | None = None
    gemini_model: str = "gemini-2.5-flash"
    admin_emails: str = ""
    access_token_minutes: int = 60

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    @property
    def cors_origins(self) -> list[str]:
        origins = []
        for origin in f"{self.web_origins},{self.web_origins_extra}".split(","):
            normalized = origin.strip()
            if normalized:
                origins.append(normalized if "://" in normalized else f"https://{normalized}")
        return origins

    @property
    def configured_admin_emails(self) -> set[str]:
        return {email.strip().lower() for email in self.admin_emails.split(",") if email.strip()}

    @property
    def sqlalchemy_database_url(self) -> str:
        if self.database_url.startswith("postgres://"):
            return self.database_url.replace("postgres://", "postgresql+psycopg://", 1)
        if self.database_url.startswith("postgresql://"):
            return self.database_url.replace("postgresql://", "postgresql+psycopg://", 1)
        return self.database_url

    @model_validator(mode="after")
    def production_requires_secure_configuration(self):
        if self.app_env == "production":
            placeholder_keys = {
                "development-only-not-for-deploy-change-this-secret",
                "development-only-change-me",
                "replace-with-a-long-random-secret",
            }
            if len(self.secret_key) < 32 or self.secret_key in placeholder_keys:
                raise ValueError("Production requires a strong SECRET_KEY.")
            if not self.sqlalchemy_database_url.startswith("postgresql+psycopg://"):
                raise ValueError("Production requires PostgreSQL.")
        return self


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
