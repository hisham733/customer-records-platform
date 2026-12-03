from __future__ import annotations

from pathlib import Path

import pytest

from app.schemas.errors import ValidationFailure
from app.services import branding

ASSETS = Path(__file__).resolve().parents[2] / "app" / "assets" / "branding"


def test_default_accent_passes_and_derives_dark_variant():
    accent, dark, light_contrast, dark_contrast = branding.validate_accent("#a84a26")
    assert accent == "#a84a26"
    assert dark == "#be775c"
    assert light_contrast == "#fff9f0"
    assert dark_contrast == "#1e1915"
    assert branding.contrast_ratio(accent, branding.LIGHT_SURFACE) >= 4.5
    assert branding.contrast_ratio(dark, branding.DARK_SURFACE) >= 4.5


def test_invalid_hex_is_rejected():
    with pytest.raises(ValidationFailure) as caught:
        branding.validate_accent("#12345")
    assert caught.value.context["errors"][0]["code"] == "invalid_accent_color"


def test_low_contrast_accent_is_rejected():
    with pytest.raises(ValidationFailure) as caught:
        branding.validate_accent("#ffff00")
    assert caught.value.context["errors"][0]["code"] == "low_contrast_accent"


def test_png_dimensions_are_read():
    data = (ASSETS / "icon-192.png").read_bytes()
    assert branding.png_dimensions(data) == (192, 192)


def test_wrong_dimensions_are_rejected():
    data = (ASSETS / "icon-192.png").read_bytes()
    with pytest.raises(ValidationFailure) as caught:
        branding.validate_png(data, 512, 512, branding.MAX_ICON_BYTES, "icon_512")
    assert caught.value.context["errors"][0]["code"] == "invalid_logo_dimensions"


def test_non_png_is_rejected():
    with pytest.raises(ValidationFailure) as caught:
        branding.validate_png(b"not-a-png", 192, 192, branding.MAX_ICON_BYTES, "icon_192")
    assert caught.value.context["errors"][0]["code"] == "invalid_logo_type"
