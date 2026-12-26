from functools import lru_cache
from typing import List
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings loaded from environment variables."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    safelink_env: str = "development"
    safelink_log_level: str = "INFO"
    safelink_api_prefix: str = "/api/v1"
    safelink_cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"

    safelink_device_api_key: str = "dev-device-key-change-me"
    safelink_operator_api_key: str = "dev-operator-key-change-me"
    safelink_require_operator_auth: bool = False

    safelink_rate_limit_per_min: int = 120
    safelink_device_offline_ttl_seconds: int = 60
    safelink_gateway_offline_ttl_seconds: int = 60

    safelink_storage_mode: str = "local"  # "local" or "firebase"
    firebase_database_url: str = ""
    google_application_credentials: str = ""
    firebase_service_account_json: str = ""

    @property
    def is_production(self) -> bool:
        return self.safelink_env.lower() == "production"

    @property
    def operator_auth_required(self) -> bool:
        return self.is_production or self.safelink_require_operator_auth

    @property
    def cors_origins_list(self) -> List[str]:
        return [o.strip() for o in self.safelink_cors_origins.split(",") if o.strip()]

    @property
    def allowed_device_keys(self) -> List[str]:
        return [k.strip() for k in self.safelink_device_api_key.split(",") if k.strip()]

    def validate_production_secrets(self) -> None:
        if not self.is_production:
            return
        insecure_defaults = {"dev-device-key-change-me", "dev-operator-key-change-me", ""}
        if any(k in insecure_defaults for k in self.allowed_device_keys):
            raise RuntimeError("SAFELINK_DEVICE_API_KEY must be set to a strong secret in production.")
        if self.safelink_operator_api_key in insecure_defaults:
            raise RuntimeError("SAFELINK_OPERATOR_API_KEY must be set to a strong secret in production.")


@lru_cache
def get_settings() -> Settings:
    return Settings()
