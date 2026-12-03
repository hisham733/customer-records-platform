from __future__ import annotations

import sys

from .config import get_settings
from .logging_config import configure_logging
from .services.storage import (
    StorageValidationError,
    check_import_staging_area,
    validate_storage,
)


def main() -> int:
    settings = get_settings()
    configure_logging(settings.log_level)
    try:
        checks = validate_storage(settings)
    except StorageValidationError as exc:
        for issue in exc.issues:
            print(f"PREFLIGHT FAILED: {issue}", file=sys.stderr)
        return 1

    staging = check_import_staging_area(settings)
    if not staging.ok:
        print(
            f"PREFLIGHT FAILED: {staging.name}: {staging.detail} ({staging.path})",
            file=sys.stderr,
        )
        return 1
    checks.append(staging)

    for check in checks:
        print(f"PREFLIGHT OK: {check.name} -> {check.path}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
