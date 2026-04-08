from functools import lru_cache
from typing import Any

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

from app.core.normalizers import normalize_cik


class Settings(BaseSettings):
    model_config = SettingsConfigDict(case_sensitive=False, extra="ignore", enable_decoding=False)

    app_name: str = "SEC Portfolio Signals"
    environment: str = "development"
    api_prefix: str = "/api"

    database_url: str = "postgresql+psycopg://investment:investment@postgres:5432/investment"
    redis_url: str = "redis://redis:6379/0"

    sec_user_agent: str = "sec-portfolio-app/1.0 (contact@example.com)"
    sec_rate_limit_per_sec: float = 2.0
    sec_timeout_seconds: float = 20.0
    sec_cache_ttl_seconds: int = 3600
    market_cache_ttl_seconds: int = 60
    manager_cache_ttl_seconds: int = 120

    edinet_api_key: str = ""
    edinet_rate_limit_per_sec: float = 2.0
    edinet_timeout_seconds: float = 20.0
    edinet_cache_ttl_seconds: int = 3600

    storage_root: str = "/app/storage"

    cors_origins: list[str] = Field(default_factory=lambda: ["http://localhost:3000"])

    sync_form4_limit: int = 15
    sync_13dg_limit: int = 30
    sync_13f_history_limit: int = 3
    sync_auto_enabled: bool = False
    sync_admin_token: str = ""
    admin_username: str = ""
    admin_password: str = ""
    admin_session_secret: str = ""
    admin_session_ttl_seconds: int = 60 * 60 * 12
    super_investor_ciks: list[str] = Field(
        default_factory=lambda: [
            "0001067983",  # Berkshire Hathaway
            "0001350694",  # Bridgewater Associates
            "0001336528",  # Pershing Square
            "0001345471",  # Trian Fund Management (Nelson Peltz)
            "0001549575",  # Dalal Street (Mohnish Pabrai)
            "0002012383",  # BlackRock
            "0001393818",  # Blackstone
            "0001274173",  # Janus Henderson
            "0000914208",  # Invesco
            "0000093751",  # State Street
            "0000895421",  # Morgan Stanley
            "0000886982",  # Goldman Sachs
            "0000831001",  # Citigroup
            "0000820027",  # Ameriprise
            "0001137774",  # Prudential
            "0001126328",  # Principal
            "0001099219",  # MetLife
            "0000927628",  # Capital One
            "0000759944",  # Citizens Financial
            "0000720005",  # Raymond James
            "0000720672",  # Stifel Financial
            "0000713676",  # PNC Financial
        ]
    )

    @field_validator("cors_origins", mode="before")
    @classmethod
    def parse_cors_origins(cls, value: Any) -> list[str]:
        if isinstance(value, str):
            return [origin.strip() for origin in value.split(",") if origin.strip()]
        if isinstance(value, list):
            return [str(origin).strip() for origin in value if str(origin).strip()]
        return ["http://localhost:3000"]

    @field_validator("super_investor_ciks", mode="before")
    @classmethod
    def parse_super_investor_ciks(cls, value: Any) -> list[str]:
        raw_items: list[str]
        if isinstance(value, str):
            raw_items = [item.strip() for item in value.split(",") if item.strip()]
        elif isinstance(value, list):
            raw_items = [str(item).strip() for item in value if str(item).strip()]
        elif value is None:
            raw_items = []
        else:
            raise ValueError("SUPER_INVESTOR_CIKS must be a comma-separated string or list")

        normalized: list[str] = []
        seen: set[str] = set()
        for raw in raw_items:
            cik = normalize_cik(raw)
            if cik not in seen:
                normalized.append(cik)
                seen.add(cik)
        return normalized


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
