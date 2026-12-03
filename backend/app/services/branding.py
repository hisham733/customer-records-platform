from __future__ import annotations

import re
from datetime import UTC, datetime
from pathlib import Path

from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ..models.branding import DEFAULT_ACCENT, Branding
from ..models.user import User
from ..schemas.branding import BrandingPublic
from ..schemas.errors import ValidationFailure
from . import audit

LIGHT_SURFACE = "#f7f1e6"
DARK_SURFACE = "#27211c"
LIGHT_TEXT = "#fff9f0"
DARK_TEXT = "#1e1915"

MAX_LOGO_BYTES = 2 * 1024 * 1024
MAX_ICON_BYTES = 512 * 1024

ICON_RULES: dict[str, tuple[int, int]] = {
    "icon_180": (180, 180),
    "icon_192": (192, 192),
    "icon_512": (512, 512),
    "icon_maskable_512": (512, 512),
}

DEFAULT_ICON_FILES: dict[str, str] = {
    "logo_png": "logo.png",
    "icon_180": "icon-180.png",
    "icon_192": "icon-192.png",
    "icon_512": "icon-512.png",
    "icon_maskable_512": "icon-maskable-512.png",
}

PNG_SIGNATURE = b"\x89PNG\r\n\x1a\n"
HEX_PATTERN = re.compile(r"^#[0-9a-f]{6}$")
ASSET_ROOT = Path(__file__).resolve().parents[1] / "assets" / "branding"


def _failure(code: str, message: str, field: str | None = None) -> ValidationFailure:
    error: dict[str, str] = {"code": code, "message": message}
    if field:
        error["field"] = field
    return ValidationFailure("Branding validation failed", [error])


def _rgb(value: str) -> tuple[int, int, int]:
    cleaned = value.lstrip("#")
    return tuple(int(cleaned[index : index + 2], 16) for index in (0, 2, 4))


def _linear(channel: int) -> float:
    normalized = channel / 255
    if normalized <= 0.04045:
        return normalized / 12.92
    return ((normalized + 0.055) / 1.055) ** 2.4


def relative_luminance(value: str) -> float:
    red, green, blue = _rgb(value)
    return 0.2126 * _linear(red) + 0.7152 * _linear(green) + 0.0722 * _linear(blue)


def contrast_ratio(first: str, second: str) -> float:
    brighter, darker = sorted((relative_luminance(first), relative_luminance(second)), reverse=True)
    return (brighter + 0.05) / (darker + 0.05)


def readable_contrast(accent: str) -> str:
    light = contrast_ratio(accent, LIGHT_TEXT)
    dark = contrast_ratio(accent, DARK_TEXT)
    return LIGHT_TEXT if light >= dark else DARK_TEXT


def derive_dark_accent(accent: str) -> str:
    if contrast_ratio(accent, DARK_SURFACE) >= 4.5:
        return accent
    red, green, blue = _rgb(accent)
    for percent in range(1, 101):
        candidate = (
            round(red + (255 - red) * percent / 100),
            round(green + (255 - green) * percent / 100),
            round(blue + (255 - blue) * percent / 100),
        )
        value = f"#{candidate[0]:02x}{candidate[1]:02x}{candidate[2]:02x}"
        if contrast_ratio(value, DARK_SURFACE) >= 4.5:
            return value
    return "#ffffff"


def normalize_hex(value: str) -> str:
    cleaned = value.strip().lower()
    if not HEX_PATTERN.match(cleaned):
        raise _failure("invalid_accent_color", "Use a six-digit hex color", "accent_color")
    return cleaned


def accent_parts(accent: str) -> tuple[str, str, str, str]:
    normalized = normalize_hex(accent)
    dark = derive_dark_accent(normalized)
    return normalized, dark, readable_contrast(normalized), readable_contrast(dark)


def validate_accent(accent: str) -> tuple[str, str, str, str]:
    normalized, dark, light_contrast, dark_contrast = accent_parts(accent)
    if contrast_ratio(normalized, LIGHT_SURFACE) < 4.5:
        raise _failure(
            "low_contrast_accent",
            "The accent does not meet 4.5:1 against the light surface",
            "accent_color",
        )
    if contrast_ratio(dark, DARK_SURFACE) < 4.5:
        raise _failure(
            "low_contrast_accent",
            "The accent does not meet 4.5:1 against the dark surface",
            "accent_color",
        )
    if contrast_ratio(normalized, light_contrast) < 4.5:
        raise _failure(
            "low_contrast_accent", "The accent text contrast is too low", "accent_color"
        )
    if contrast_ratio(dark, dark_contrast) < 4.5:
        raise _failure(
            "low_contrast_accent", "The dark accent text contrast is too low", "accent_color"
        )
    return normalized, dark, light_contrast, dark_contrast


def png_dimensions(data: bytes) -> tuple[int, int]:
    if len(data) < 24 or not data.startswith(PNG_SIGNATURE) or data[12:16] != b"IHDR":
        raise ValueError("not a PNG")
    return int.from_bytes(data[16:20], "big"), int.from_bytes(data[20:24], "big")


def validate_png(
    data: bytes | None, width: int, height: int, max_bytes: int, field: str
) -> None:
    if not data:
        raise _failure("unsafe_logo", "The image is empty", field)
    if len(data) > max_bytes:
        raise _failure("logo_too_large", "The image is too large", field)
    try:
        actual = png_dimensions(data)
    except ValueError as exc:
        raise _failure("invalid_logo_type", "Only PNG images are accepted", field) from exc
    if actual != (width, height):
        raise _failure(
            "invalid_logo_dimensions",
            f"Expected {width}x{height} pixels, received {actual[0]}x{actual[1]}",
            field,
        )


def get_or_create_default(db: Session) -> Branding:
    branding = db.get(Branding, 1)
    if branding is not None:
        return branding
    branding = Branding(id=1, accent_color=DEFAULT_ACCENT, version=1)
    db.add(branding)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        branding = db.get(Branding, 1)
        if branding is None:
            raise
        return branding
    db.refresh(branding)
    return branding


def public_payload(branding: Branding) -> BrandingPublic:
    accent, dark, light_contrast, dark_contrast = accent_parts(branding.accent_color)
    version = branding.version
    base = "/api/branding"
    return BrandingPublic(
        accent_color=accent,
        accent_color_dark=dark,
        accent_contrast=light_contrast,
        accent_contrast_dark=dark_contrast,
        logo_url=f"{base}/logo.png?v={version}",
        icons={
            "180": f"{base}/icon-180.png?v={version}",
            "192": f"{base}/icon-192.png?v={version}",
            "512": f"{base}/icon-512.png?v={version}",
            "maskable": f"{base}/icon-maskable-512.png?v={version}",
        },
        version=version,
        updated_at=branding.updated_at,
        is_default=branding.logo_png is None,
    )


def manifest_payload(branding: Branding, app_settings=None) -> dict:
    accent, _, _, _ = accent_parts(branding.accent_color)
    version = branding.version
    base = "/api/branding"
    return {
        "id": "/",
        "name": app_settings.app_name if app_settings is not None else "سجل العملاء",
        "short_name": app_settings.app_short_name if app_settings is not None else "السجل",
        "description": "سجل العملاء والمستندات للمكتب",
        "lang": "ar",
        "dir": "rtl",
        "start_url": "/",
        "scope": "/",
        "display": "standalone",
        "display_override": ["standalone", "minimal-ui"],
        "orientation": "any",
        "background_color": LIGHT_SURFACE,
        "theme_color": accent,
        "icons": [
            {
                "src": f"{base}/icon-192.png?v={version}",
                "sizes": "192x192",
                "type": "image/png",
                "purpose": "any",
            },
            {
                "src": f"{base}/icon-512.png?v={version}",
                "sizes": "512x512",
                "type": "image/png",
                "purpose": "any",
            },
            {
                "src": f"{base}/icon-maskable-512.png?v={version}",
                "sizes": "512x512",
                "type": "image/png",
                "purpose": "maskable",
            },
        ],
    }


def icon_bytes(branding: Branding, field: str) -> bytes:
    data = getattr(branding, field, None)
    if data:
        return data
    return (ASSET_ROOT / DEFAULT_ICON_FILES[field]).read_bytes()


def save_branding(
    db: Session,
    *,
    actor: User,
    accent_color: str | None = None,
    logo: bytes | None = None,
    icons: dict[str, bytes] | None = None,
    audit_source: audit.AuditSource | None = None,
) -> Branding:
    branding = get_or_create_default(db)
    changed = False

    if accent_color is not None:
        normalized, _, _, _ = validate_accent(accent_color)
        branding.accent_color = normalized
        changed = True

    if logo is not None:
        if not icons or set(icons) != set(ICON_RULES):
            raise _failure(
                "logo_missing_icons",
                "Upload all four icon sizes with the logo",
                "logo",
            )
        validate_png(logo, 512, 512, MAX_LOGO_BYTES, "logo")
        for field, (width, height) in ICON_RULES.items():
            validate_png(icons[field], width, height, MAX_ICON_BYTES, field)
        branding.logo_png = logo
        for field in ICON_RULES:
            setattr(branding, field, icons[field])
        changed = True

    if not changed:
        raise _failure("no_changes", "Supply an accent color or a logo")

    branding.version = branding.version + 1
    branding.updated_by = actor.id
    branding.updated_at = datetime.now(UTC)
    db.flush()
    changed = []
    if accent_color is not None:
        changed.append("accent_color")
    if logo is not None:
        changed.append("logo")
    audit.record(
        db,
        actor=actor,
        action="branding.updated",
        entity_type="branding",
        entity_id="1",
        metadata={"changed_fields": changed},
        source=audit_source,
    )
    db.commit()
    db.refresh(branding)
    return branding


def reset_branding(
    db: Session, *, actor: User, audit_source: audit.AuditSource | None = None
) -> Branding:
    branding = get_or_create_default(db)
    branding.accent_color = DEFAULT_ACCENT
    branding.logo_png = None
    for field in ICON_RULES:
        setattr(branding, field, None)
    branding.version = branding.version + 1
    branding.updated_by = actor.id
    branding.updated_at = datetime.now(UTC)
    db.flush()
    audit.record(
        db,
        actor=actor,
        action="branding.reset",
        entity_type="branding",
        entity_id="1",
        metadata={},
        source=audit_source,
    )
    db.commit()
    db.refresh(branding)
    return branding
