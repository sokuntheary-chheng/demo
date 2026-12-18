"""Application configuration via environment variables."""

from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    app_name: str = "UrbanScope API"
    app_version: str = "0.1.0"
    api_v1_prefix: str = "/api/v1"

    database_url: str = "postgresql+psycopg://urbanscope:urbanscope_dev@localhost:5432/urbanscope"
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"

    # --- Phase 3: open data acquisition (DATA_STRATEGY.md §1.1) ---
    # Root for bundled snapshots, WorldPop rasters, and the Overpass disk cache.
    data_dir: str = "data"
    # Comma-separated Overpass interpreter endpoints; tried in order with rotation.
    overpass_endpoints: str = (
        "https://overpass-api.de/api/interpreter,"
        "https://overpass.kumi.systems/api/interpreter,"
        "https://overpass.private.coffee/api/interpreter,"
        "https://maps.mail.ru/osm/tools/overpass/api/interpreter"
    )
    # Runtime (discovery-time) live attempt budget: fail fast to cached/bundled.
    overpass_timeout_s: float = 15.0
    overpass_max_attempts: int = 3
    overpass_user_agent: str = "UrbanScope-dev/0.1 (hackathon prototype; one-off research queries)"
    # Disk cache freshness window: repeat discovery runs reuse results (§1.1.2).
    poi_cache_ttl_s: int = 3600
    # Contract §1.1.1: discovery attempts live retrieval. Disabled only for tests
    # or explicit offline operation; bundled fallback applies either way.
    overpass_live_enabled: bool = True

    @property
    def cors_origins_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def data_path(self) -> Path:
        return Path(self.data_dir)

    @property
    def overpass_endpoint_list(self) -> list[str]:
        return [e.strip() for e in self.overpass_endpoints.split(",") if e.strip()]


settings = Settings()
