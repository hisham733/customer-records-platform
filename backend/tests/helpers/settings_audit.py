from __future__ import annotations

ALL_EXTENSIONS = [
    ".pdf",
    ".jpg",
    ".jpeg",
    ".png",
    ".webp",
    ".tif",
    ".tiff",
    ".doc",
    ".docx",
    ".xls",
    ".xlsx",
]


def settings_payload(**overrides):
    body = {
        "app_name": "سجل العملاء",
        "app_short_name": "السجل",
        "allowed_extensions": list(ALL_EXTENSIONS),
        "max_file_size_mb": 30,
    }
    body.update(overrides)
    return body
