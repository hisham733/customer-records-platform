from __future__ import annotations

PDF_BYTES = b"%PDF-1.4\n%test document\n"
JPEG_BYTES = b"\xff\xd8\xff\xe0" + b"0" * 64
PNG_BYTES = b"\x89PNG\r\n\x1a\n" + b"0" * 64
WEBP_BYTES = b"RIFF" + b"\x00\x00\x00\x00" + b"WEBP" + b"0" * 32
TIFF_BYTES = b"II*\x00" + b"0" * 32
DOC_BYTES = b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1" + b"0" * 64
DOCX_BYTES = b"PK\x03\x04" + b"0" * 64


def sized_pdf(size: int) -> bytes:
    header = b"%PDF-1.4\n"
    return header + b"0" * max(0, size - len(header))


def upload_files(*items):
    return [
        ("files", (filename, content, content_type))
        for filename, content, content_type in items
    ]
