from __future__ import annotations

import re
from dataclasses import dataclass
from pathlib import Path
from urllib.parse import unquote, urlparse

from ..config import Settings, get_settings

_DRIVE = re.compile(r"^[A-Za-z]:/")


@dataclass(frozen=True)
class LegacyResolution:
    path: Path | None
    issue_type: str | None
    message: str | None
    normalised: str


def _normalise(value: str) -> str:
    cleaned = str(value or "").strip().strip('"').replace("\\", "/")
    cleaned = re.sub(r"/+", "/", cleaned)
    return cleaned


def _decode_file_uri(value: str) -> str:
    parsed = urlparse(value)
    path = unquote(parsed.path or "")
    if parsed.netloc:
        path = f"{parsed.netloc}/{path}"
    if path.startswith("/") and _DRIVE.match(path[1:]):
        path = path[1:]
    return path


def _prepare(value: str) -> str:
    cleaned = str(value or "").strip()
    if cleaned.lower().startswith("file://"):
        cleaned = _decode_file_uri(cleaned)
    return _normalise(cleaned)


def _has_traversal(normalised: str) -> bool:
    return any(segment == ".." for segment in normalised.split("/"))


def _within(path: Path, root: Path) -> bool:
    try:
        path.resolve().relative_to(root.resolve())
    except ValueError:
        return False
    return True


def is_system_link(value: str, settings: Settings | None = None) -> bool:
    settings = settings or get_settings()
    cleaned = str(value or "").strip()
    if not cleaned:
        return False
    if cleaned.startswith("/f/"):
        return True
    parsed = urlparse(cleaned)
    if not parsed.scheme or not parsed.netloc:
        return False
    if not parsed.path.startswith("/f/"):
        return False
    hosts = {
        settings.site_address.lower(),
        settings.effective_public_base_url.lower().split("://")[-1].split("/")[0],
    }
    if settings.site_ip:
        hosts.add(settings.site_ip.lower())
    hostname = (parsed.hostname or "").lower()
    return hostname in hosts


def resolve_legacy_path(value: str, settings: Settings | None = None) -> LegacyResolution:
    settings = settings or get_settings()
    normalised = _prepare(value)
    if not normalised:
        return LegacyResolution(None, "missing_file", "The reference is empty.", normalised)
    if _has_traversal(normalised):
        return LegacyResolution(
            None, "unsafe_path", "The path contains a traversal segment.", normalised
        )

    root = Path(settings.legacy_import_root)
    target: Path | None = None

    if _DRIVE.match(normalised) or normalised.startswith("/"):
        lowered = normalised.lower()
        matches = sorted(
            settings.legacy_path_map.items(), key=lambda item: len(item[0]), reverse=True
        )
        for prefix, subpath in matches:
            prefix_normalised = _normalise(prefix).rstrip("/")
            if not prefix_normalised:
                continue
            prefix_lower = prefix_normalised.lower()
            if lowered == prefix_lower or lowered.startswith(prefix_lower + "/"):
                remainder = normalised[len(prefix_normalised) :].lstrip("/")
                base = root / subpath if subpath else root
                target = base / remainder
                break
        if target is None:
            return LegacyResolution(
                None,
                "unmapped_path",
                "The path does not match any configured legacy prefix.",
                normalised,
            )
    else:
        target = root / normalised

    if not _within(target, root):
        return LegacyResolution(
            None, "unsafe_path", "The path resolves outside the legacy folder.", normalised
        )
    return LegacyResolution(target, None, None, normalised)
