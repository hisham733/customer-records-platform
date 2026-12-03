from __future__ import annotations

import json

from ..database import get_session_factory
from ..services import backup_settings as backup_settings_service


def main() -> int:
    with get_session_factory()() as db:
        settings = backup_settings_service.get_or_create_default(db)
        print(json.dumps(backup_settings_service.config_payload(settings)))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
