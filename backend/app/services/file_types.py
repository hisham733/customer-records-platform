from __future__ import annotations

from dataclasses import dataclass
from pathlib import PurePath

MAX_FILE_SIZE = 31_457_280
MIN_FILE_SIZE = 1_048_576
MAX_FILES_PER_REQUEST = 20
DEFAULT_MAX_FILE_SIZE_BYTES = MAX_FILE_SIZE


@dataclass(frozen=True)
class FileType:
    extension: str
    mime_type: str
    inline: bool


@dataclass(frozen=True)
class FilePolicy:
    allowed_extensions: frozenset[str]
    max_file_size_bytes: int

    @property
    def max_file_size_mb(self) -> int:
        return self.max_file_size_bytes // MIN_FILE_SIZE


@dataclass(frozen=True)
class RejectedFile(Exception):
    code: str
    detail: str

    def __str__(self) -> str:  # pragma: no cover - convenience
        return self.detail


_SIGNATURES = {
    "pdf": b"%PDF",
    "jpeg": b"\xff\xd8\xff",
    "png": b"\x89PNG\r\n\x1a\n",
    "tiff_le": b"II*\x00",
    "tiff_be": b"MM\x00*",
    "ole": b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1",
    "zip": b"PK\x03\x04",
}

_ALLOWED: dict[str, FileType] = {
    ".pdf": FileType(".pdf", "application/pdf", True),
    ".jpg": FileType(".jpg", "image/jpeg", True),
    ".jpeg": FileType(".jpeg", "image/jpeg", True),
    ".png": FileType(".png", "image/png", True),
    ".webp": FileType(".webp", "image/webp", True),
    ".tif": FileType(".tif", "image/tiff", True),
    ".tiff": FileType(".tiff", "image/tiff", True),
    ".doc": FileType(".doc", "application/msword", False),
    ".docx": FileType(
        ".docx",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        False,
    ),
    ".xls": FileType(".xls", "application/vnd.ms-excel", False),
    ".xlsx": FileType(
        ".xlsx",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        False,
    ),
}

BASE_EXTENSIONS: tuple[str, ...] = tuple(_ALLOWED)
_ALLOWED_EXTENSIONS = BASE_EXTENSIONS

_SIGNATURE_FOR_EXTENSION = {
    ".pdf": "pdf",
    ".jpg": "jpeg",
    ".jpeg": "jpeg",
    ".png": "png",
    ".webp": "webp",
    ".tif": "tiff",
    ".tiff": "tiff",
    ".doc": "ole",
    ".xls": "ole",
    ".docx": "zip",
    ".xlsx": "zip",
}


def default_policy() -> FilePolicy:
    return FilePolicy(frozenset(BASE_EXTENSIONS), MAX_FILE_SIZE)


def allowed_extensions() -> tuple[str, ...]:
    return BASE_EXTENSIONS


def _normalised(filename: str) -> str:
    return (filename or "").replace("\\", "/")


def _allowed_detail(policy: FilePolicy | None) -> str:
    extensions = sorted(policy.allowed_extensions) if policy else list(BASE_EXTENSIONS)
    return "نوع الملف غير مسموح. الأنواع المسموحة: " + ", ".join(extensions)


def extension_for(filename: str, policy: FilePolicy | None = None) -> str:
    suffix = PurePath(_normalised(filename)).suffix.lower()
    if suffix not in _ALLOWED:
        raise RejectedFile("file_type_not_allowed", _allowed_detail(policy))
    if policy is not None and suffix not in policy.allowed_extensions:
        raise RejectedFile("file_type_not_allowed", _allowed_detail(policy))
    return suffix


def clean_original_filename(filename: str, extension: str) -> str:
    name = PurePath(_normalised(filename)).name.strip()
    if not name:
        name = f"document{extension}"
    return name[:255]


def _signature_matches(expected: str, head: bytes) -> bool:
    if expected == "pdf":
        return head.startswith(_SIGNATURES["pdf"])
    if expected == "jpeg":
        return head.startswith(_SIGNATURES["jpeg"])
    if expected == "png":
        return head.startswith(_SIGNATURES["png"])
    if expected == "tiff":
        return head.startswith(_SIGNATURES["tiff_le"]) or head.startswith(_SIGNATURES["tiff_be"])
    if expected == "webp":
        return len(head) >= 12 and head[0:4] == b"RIFF" and head[8:12] == b"WEBP"
    if expected == "ole":
        return head.startswith(_SIGNATURES["ole"])
    if expected == "zip":
        return head.startswith(_SIGNATURES["zip"])
    return False


def validate_upload(
    filename: str,
    head: bytes,
    policy: FilePolicy | None = None,
) -> FileType:
    if not head:
        raise RejectedFile("empty_file", "الملف فارغ.")
    extension = extension_for(filename, policy)
    expected = _SIGNATURE_FOR_EXTENSION[extension]
    if not _signature_matches(expected, head):
        raise RejectedFile(
            "file_type_not_allowed",
            "محتوى الملف لا يطابق امتداده.",
        )
    return _ALLOWED[extension]
