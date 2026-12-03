from __future__ import annotations

from typing import Any


class AppError(Exception):
    status_code: int = 400
    code: str = "error"

    def __init__(self, detail: str | None = None, context: dict[str, Any] | None = None) -> None:
        self.detail = detail or self.code.replace("_", " ")
        self.context = context or {}
        super().__init__(self.detail)

    def as_dict(self) -> dict[str, Any]:
        return {"detail": self.detail, "code": self.code, "context": self.context}


class InvalidCurrentPassword(AppError):
    status_code = 400
    code = "invalid_current_password"


class NotAuthenticated(AppError):
    status_code = 401
    code = "not_authenticated"


class InvalidCredentials(AppError):
    status_code = 401
    code = "invalid_credentials"


class InvalidPhone(AppError):
    status_code = 422
    code = "invalid_phone"


class Forbidden(AppError):
    status_code = 403
    code = "forbidden"

    def __init__(self, missing_permission: str) -> None:
        super().__init__(
            f"Missing permission: {missing_permission}",
            {"missing_permission": missing_permission},
        )


class PasswordChangeRequired(AppError):
    status_code = 403
    code = "password_change_required"

    def __init__(self) -> None:
        super().__init__(
            "Set a new password before using the system",
            {
                "allowed": [
                    "GET /api/auth/me",
                    "POST /api/auth/logout",
                    "POST /api/auth/change-password",
                ]
            },
        )


class OriginMismatch(AppError):
    status_code = 403
    code = "origin_mismatch"


class NotFound(AppError):
    status_code = 404
    code = "not_found"


class DuplicateHouseNumber(AppError):
    status_code = 409
    code = "duplicate_house_number"

    def __init__(
        self,
        existing_id: str,
        existing_name: str,
        existing_block: str | None = None,
    ) -> None:
        super().__init__(
            f"House number already belongs to {existing_name}",
            {
                "existing_customer_id": existing_id,
                "existing_customer_name": existing_name,
                "existing_block": existing_block,
            },
        )


class MergeConflict(AppError):
    status_code = 409
    code = "merge_conflict"


class UsernameTaken(AppError):
    status_code = 409
    code = "username_taken"


class LastAdmin(AppError):
    status_code = 409
    code = "last_admin"


class ValidationFailure(AppError):
    status_code = 422
    code = "validation_error"

    def __init__(self, message: str, errors: list[dict[str, Any]] | None = None) -> None:
        super().__init__(message, {"errors": errors or []})


class ExcelInputError(AppError):
    status_code = 422

    def __init__(self, code: str, detail: str, context=None) -> None:
        super().__init__(detail, context)
        self.code = code


class ImportAlreadyRunning(AppError):
    status_code = 409
    code = "import_already_running"

    def __init__(self, job_id: str | None) -> None:
        super().__init__("An import is already running", {"job_id": job_id})


class AccountLocked(AppError):
    status_code = 423
    code = "account_locked"

    def __init__(self, locked_until) -> None:
        super().__init__(
            "Account is locked after too many failed sign-ins",
            {"locked_until": locked_until.isoformat()},
        )
