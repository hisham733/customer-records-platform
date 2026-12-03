from __future__ import annotations

from fastapi import APIRouter, Depends
from fastapi.responses import FileResponse, PlainTextResponse
from sqlalchemy.orm import Session

from ..config import get_settings
from ..database import get_session
from ..services import attachments as attachment_service
from ..services.attachment_paths import resolve_stored_path

router = APIRouter(tags=["public-files"])


def _not_found() -> PlainTextResponse:
    return PlainTextResponse("Not found", status_code=404)


@router.get("/f/{token}")
def public_file(token: str, db: Session = Depends(get_session)):
    if not token or len(token) > 64:
        return _not_found()
    attachment = attachment_service.get_by_token(db, token)
    if attachment is None:
        return _not_found()

    path = resolve_stored_path(get_settings().attachment_root, attachment.stored_path)
    if not path.exists():
        return _not_found()

    inline = attachment.mime_type.startswith("image/") or attachment.mime_type == "application/pdf"
    return FileResponse(
        path,
        media_type=attachment.mime_type,
        filename=attachment.original_filename,
        content_disposition_type="inline" if inline else "attachment",
        headers={
            "X-Content-Type-Options": "nosniff",
            "Cache-Control": "private, no-store",
            "Referrer-Policy": "no-referrer",
        },
    )
