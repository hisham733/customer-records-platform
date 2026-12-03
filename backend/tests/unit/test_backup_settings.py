from __future__ import annotations

import pytest

from app.schemas.backup import BackupSettingsUpdate
from app.services import backup_settings as service
from tests.conftest import requires_db

pytestmark = requires_db


def test_defaults_and_validation(db, admin):
    settings = service.get_or_create_default(db)
    assert settings.enabled is True
    assert settings.schedule_time == "02:00"
    assert settings.retention_sets == 30
    assert service.config_payload(settings) == {
        "enabled": True,
        "schedule_time": "02:00",
        "retention_sets": 30,
        "version": 1,
    }

    updated = service.update_settings(
        db,
        actor=admin,
        payload=BackupSettingsUpdate(enabled=False, schedule_time="03:15", retention_sets=14),
    )
    assert updated.version == 2
    assert updated.enabled is False
    assert updated.schedule_time == "03:15"
    assert updated.retention_sets == 14

    noop = service.update_settings(
        db,
        actor=admin,
        payload=BackupSettingsUpdate(enabled=False, schedule_time="03:15", retention_sets=14),
    )
    assert noop.version == 2


@pytest.mark.parametrize(
    ("schedule", "retention", "code"),
    [
        ("24:00", 30, "invalid_schedule_time"),
        ("2:00", 30, "invalid_schedule_time"),
        ("02:00", 0, "invalid_retention_sets"),
        ("02:00", 366, "invalid_retention_sets"),
    ],
)
def test_invalid_values_are_rejected(db, admin, schedule, retention, code):
    with pytest.raises(Exception) as excinfo:
        service.update_settings(
            db,
            actor=admin,
            payload=BackupSettingsUpdate(
                enabled=True,
                schedule_time=schedule,
                retention_sets=retention,
            ),
        )
    assert excinfo.value.code == "validation_error"
    assert excinfo.value.context["errors"][0]["code"] == code
