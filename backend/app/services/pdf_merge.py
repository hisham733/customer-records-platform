from __future__ import annotations

from collections.abc import Iterable
from dataclasses import dataclass
from io import BytesIO

from PIL import Image, ImageOps
from pypdf import PdfReader, PdfWriter

A4_PORTRAIT = (595.28, 841.89)
IMAGE_DPI = 150
IMAGE_MARGIN = 24


class MergeFailure(Exception):
    def __init__(self, code: str, message: str) -> None:
        self.code = code
        self.message = message
        super().__init__(message)


@dataclass(frozen=True)
class MergePart:
    data: bytes
    mime_type: str


@dataclass(frozen=True)
class MergeResult:
    data: bytes
    pages: int


def _as_pdf_page(source: PdfReader) -> list:
    if source.is_encrypted:
        raise MergeFailure("encrypted_pdf", "ملف PDF محمي بكلمة مرور ولا يمكن دمجه.")
    try:
        return [source.pages[index] for index in range(len(source.pages))]
    except Exception as exc:
        raise MergeFailure("invalid_pdf", "تعذر قراءة أحد ملفات PDF.") from exc


def _image_page(data: bytes) -> bytes:
    try:
        with Image.open(BytesIO(data)) as original:
            image = ImageOps.exif_transpose(original)
            if image.mode in ("RGBA", "LA", "P"):
                background = Image.new("RGB", image.size, "white")
                rgba = image.convert("RGBA")
                background.paste(rgba, mask=rgba.getchannel("A"))
                image = background
            elif image.mode != "RGB":
                image = image.convert("RGB")

            landscape = image.width > image.height
            page_width, page_height = (
                (A4_PORTRAIT[1], A4_PORTRAIT[0]) if landscape else A4_PORTRAIT
            )
            pixel_width = int(round(page_width / 72 * IMAGE_DPI))
            pixel_height = int(round(page_height / 72 * IMAGE_DPI))
            margin_x = int(round(IMAGE_MARGIN / 72 * IMAGE_DPI))
            margin_y = margin_x
            max_width = max(1, pixel_width - margin_x * 2)
            max_height = max(1, pixel_height - margin_y * 2)
            scale = min(max_width / image.width, max_height / image.height)
            draw_width = max(1, int(round(image.width * scale)))
            draw_height = max(1, int(round(image.height * scale)))
            resized = image.resize((draw_width, draw_height), Image.Resampling.LANCZOS)
            canvas = Image.new("RGB", (pixel_width, pixel_height), "white")
            canvas.paste(
                resized,
                ((pixel_width - draw_width) // 2, (pixel_height - draw_height) // 2),
            )
            buffer = BytesIO()
            canvas.save(buffer, format="PDF", resolution=IMAGE_DPI)
            return buffer.getvalue()
    except MergeFailure:
        raise
    except Exception as exc:
        raise MergeFailure("image_unreadable", "تعذر قراءة إحدى الصور.") from exc


def merge_pdf_parts(parts: Iterable[MergePart], max_bytes: int) -> MergeResult:
    writer = PdfWriter()
    pages = 0
    for part in parts:
        mime = (part.mime_type or "").lower()
        if mime == "application/pdf":
            try:
                reader = PdfReader(BytesIO(part.data))
            except Exception as exc:
                raise MergeFailure("invalid_pdf", "تعذر قراءة أحد ملفات PDF.") from exc
            for page in _as_pdf_page(reader):
                writer.add_page(page)
                pages += 1
            continue
        if mime in {"image/jpeg", "image/jpg", "image/png"}:
            page_pdf = _image_page(part.data)
            try:
                reader = PdfReader(BytesIO(page_pdf))
            except Exception as exc:
                raise MergeFailure("image_unreadable", "تعذر تجهيز إحدى الصور كصفحة PDF.") from exc
            for page in _as_pdf_page(reader):
                writer.add_page(page)
                pages += 1
            continue
        raise MergeFailure("unsupported_type", "دمج المستندات يدعم PDF وJPG وPNG فقط.")

    if pages == 0:
        raise MergeFailure("no_pages", "لا توجد صفحات صالحة للدمج.")
    output = BytesIO()
    writer.write(output)
    data = output.getvalue()
    if len(data) > max_bytes:
        raise MergeFailure(
            "output_too_large",
            "حجم ملف PDF الناتج يتجاوز الحد النشط لحجم الملف.",
        )
    return MergeResult(data=data, pages=pages)
