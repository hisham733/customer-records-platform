from __future__ import annotations

from fastapi import APIRouter, Depends, File, Form, Request, Response, UploadFile
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session

from ..auth.dependencies import require_admin
from ..database import get_session
from ..models.user import User
from ..schemas.errors import ValidationFailure
from ..services import app_settings as app_settings_service
from ..services import audit
from ..services import branding as branding_service
from ..services.branding import MAX_ICON_BYTES, MAX_LOGO_BYTES

router = APIRouter(prefix="/api/branding", tags=["branding"])

ICON_FIELDS = ("icon_180", "icon_192", "icon_512", "icon_maskable_512")


def _public_response(branding, status_code: int = 200) -> JSONResponse:
    payload = branding_service.public_payload(branding)
    return JSONResponse(
        content=payload.model_dump(mode="json"),
        status_code=status_code,
        headers={
            "ETag": f'"{branding.version}"',
            "Cache-Control": "no-cache",
        },
    )


@router.get("")
def read_branding(
    request: Request,
    db: Session = Depends(get_session),
):
    branding = branding_service.get_or_create_default(db)
    etag = f'"{branding.version}"'
    if request.headers.get("if-none-match") == etag:
        return Response(
            status_code=304,
            headers={"ETag": etag, "Cache-Control": "no-cache"},
        )
    return _public_response(branding)


def _image(
    request: Request,
    db: Session,
    field: str,
    *,
    versioned: bool = True,
) -> Response:
    branding = branding_service.get_or_create_default(db)
    data = branding_service.icon_bytes(branding, field)
    requested = request.query_params.get("v")
    if versioned and requested == str(branding.version):
        cache = "public, max-age=31536000, immutable"
    else:
        cache = "no-cache"
    return Response(content=data, media_type="image/png", headers={"Cache-Control": cache})


@router.get("/logo.png")
def logo(request: Request, db: Session = Depends(get_session)):
    return _image(request, db, "logo_png")


@router.get("/icon-180.png")
def icon_180(request: Request, db: Session = Depends(get_session)):
    return _image(request, db, "icon_180")


@router.get("/icon-192.png")
def icon_192(request: Request, db: Session = Depends(get_session)):
    return _image(request, db, "icon_192")


@router.get("/icon-512.png")
def icon_512(request: Request, db: Session = Depends(get_session)):
    return _image(request, db, "icon_512")


@router.get("/icon-maskable-512.png")
def icon_maskable(request: Request, db: Session = Depends(get_session)):
    return _image(request, db, "icon_maskable_512")


@router.get("/apple-touch-icon.png")
def apple_touch_icon(request: Request, db: Session = Depends(get_session)):
    return _image(request, db, "icon_180", versioned=False)


@router.get("/manifest.webmanifest")
def manifest(request: Request, db: Session = Depends(get_session)):
    branding = branding_service.get_or_create_default(db)
    app_settings = app_settings_service.get_or_create_default(db)
    return JSONResponse(
        content=branding_service.manifest_payload(branding, app_settings),
        media_type="application/manifest+json",
        headers={"Cache-Control": "no-store"},
    )


async def _read(file: UploadFile | None, max_bytes: int, field: str) -> bytes | None:
    if file is None:
        return None
    chunks: list[bytes] = []
    total = 0
    while True:
        chunk = await file.read(64 * 1024)
        if not chunk:
            break
        total += len(chunk)
        if total > max_bytes:
            raise ValidationFailure(
                "Branding validation failed",
                [{"code": "logo_too_large", "field": field}],
            )
        chunks.append(chunk)
    return b"".join(chunks)


@router.put("")
async def update_branding(
    request: Request,
    accent_color: str | None = Form(default=None),
    logo: UploadFile | None = File(default=None),
    icon_180: UploadFile | None = File(default=None),
    icon_192: UploadFile | None = File(default=None),
    icon_512: UploadFile | None = File(default=None),
    icon_maskable_512: UploadFile | None = File(default=None),
    db: Session = Depends(get_session),
    actor: User = Depends(require_admin),
):
    icons: dict[str, bytes] | None = None
    if logo is not None:
        uploads = {
            "icon_180": icon_180,
            "icon_192": icon_192,
            "icon_512": icon_512,
            "icon_maskable_512": icon_maskable_512,
        }
        icons = {}
        for field, file in uploads.items():
            data = await _read(file, MAX_ICON_BYTES, field)
            if data is None:
                raise ValidationFailure(
                    "Branding validation failed",
                    [{"code": "logo_missing_icons", "field": field}],
                )
            icons[field] = data

    logo_bytes = await _read(logo, MAX_LOGO_BYTES, "logo")
    if accent_color is None and logo_bytes is None:
        raise ValidationFailure(
            "Branding validation failed",
            [{"code": "no_changes", "message": "Supply an accent color or a logo"}],
        )

    branding = branding_service.save_branding(
        db,
        actor=actor,
        accent_color=accent_color,
        logo=logo_bytes,
        icons=icons,
        audit_source=audit.source_from_request(request),
    )
    return _public_response(branding)


@router.delete("", status_code=204)
def reset_branding(
    request: Request,
    db: Session = Depends(get_session),
    actor: User = Depends(require_admin),
):
    branding_service.reset_branding(
        db, actor=actor, audit_source=audit.source_from_request(request)
    )
    return Response(status_code=204)
