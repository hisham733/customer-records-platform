from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel


class BrandingPublic(BaseModel):
    accent_color: str
    accent_color_dark: str
    accent_contrast: str
    accent_contrast_dark: str
    logo_url: str
    icons: dict[str, str]
    version: int
    updated_at: datetime
    is_default: bool


__all__ = ["BrandingPublic"]
