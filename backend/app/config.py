from __future__ import annotations

from functools import lru_cache
from ipaddress import IPv4Address

from pydantic import AliasChoices, Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Runtime configuration, read from environment variables only."""

    model_config = SettingsConfigDict(extra="ignore", case_sensitive=False)

    site_address: str = Field(default="records.office.lan")
    site_ip: str | None = None

    database_url: str = Field(
        default="postgresql+psycopg://records:records@localhost:5432/records"
    )

    attachment_root: str = "/data/attachments"
    legacy_import_root: str = "/data/legacy-import"
    public_base_url: str | None = None
    upload_chunk_bytes: int = Field(default=1024 * 1024, ge=64 * 1024, le=8 * 1024 * 1024)

    import_staging_root: str = "/data/imports"
    legacy_path_map: dict[str, str] = Field(
        default_factory=lambda: {"C:\\LegacyDocs\\": ""}
    )
    max_workbook_bytes: int = Field(default=52_428_800, ge=1)
    max_import_rows: int = Field(default=50_000, ge=1, le=1_000_000)

    session_cookie_name: str = "records_session"
    session_idle_minutes: int = Field(default=30, ge=1)
    session_max_hours: int = Field(default=12, ge=1)
    password_min_length: int = Field(default=12, ge=8, le=128)
    lockout_threshold: int = Field(default=5, ge=1)
    lockout_minutes: int = Field(default=15, ge=1)
    cookie_secure: bool = True

    initial_admin_username: str | None = None
    initial_admin_password: str | None = None
    initial_admin_full_name: str = "Administrator"

    backup_enabled: bool = True
    backup_status_root: str = "/data/backups"
    backup_retention_sets: int = Field(
        default=30,
        ge=1,
        le=365,
        validation_alias=AliasChoices("BACKUP_RETENTION_SETS", "BACKUP_RETENTION_DAYS"),
    )
    backup_time: str = Field(default="02:00")

    app_version: str = "dev"
    log_level: str = "INFO"

    @field_validator("site_address")
    @classmethod
    def site_address_must_not_be_blank(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("SITE_ADDRESS must not be blank")
        return cleaned

    @field_validator("site_ip")
    @classmethod
    def site_ip_must_be_ipv4_or_empty(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        if not cleaned:
            return None
        IPv4Address(cleaned)
        return cleaned

    @field_validator("backup_status_root")
    @classmethod
    def backup_status_root_must_not_be_blank(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("BACKUP_STATUS_ROOT must not be blank")
        return cleaned

    @field_validator("backup_time")
    @classmethod
    def backup_time_must_be_hh_mm(cls, value: str) -> str:
        import re

        if not re.fullmatch(r"([01]\d|2[0-3]):[0-5]\d", value):
            raise ValueError("BACKUP_TIME must use HH:MM in 24-hour time")
        return value

    @field_validator("public_base_url")
    @classmethod
    def public_base_url_must_be_http(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip().rstrip("/")
        if not cleaned:
            return None
        if not cleaned.startswith(("http://", "https://")):
            raise ValueError("PUBLIC_BASE_URL must start with http:// or https://")
        return cleaned

    @field_validator("import_staging_root")
    @classmethod
    def import_staging_root_must_not_be_blank(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("IMPORT_STAGING_ROOT must not be blank")
        return cleaned

    @field_validator("legacy_path_map", mode="before")
    @classmethod
    def empty_legacy_path_map_uses_default(cls, value):
        if value is None or (isinstance(value, str) and not value.strip()):
            return {"C:\\LegacyDocs\\": ""}
        return value

    @field_validator("legacy_path_map")
    @classmethod
    def legacy_path_map_must_be_relative(cls, value: dict[str, str]) -> dict[str, str]:
        cleaned: dict[str, str] = {}
        for prefix, subpath in value.items():
            old_prefix = str(prefix).strip()
            if not old_prefix:
                raise ValueError("LEGACY_PATH_MAP prefixes must not be blank")
            target = str(subpath).strip().strip("/")
            if ".." in target.split("/"):
                raise ValueError("LEGACY_PATH_MAP targets must not contain '..'")
            cleaned[old_prefix] = target
        return cleaned

    @property
    def effective_public_base_url(self) -> str:
        if self.public_base_url:
            return self.public_base_url
        host = self.site_ip or self.site_address
        return f"https://{host}"


@lru_cache
def get_settings() -> Settings:
    return Settings()
