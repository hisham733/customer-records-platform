#!/usr/bin/env python3
"""Generate synthetic data for the 8,000-customer performance and backup checks.

Inserts synthetic customer rows marked in ``extra_fields`` and writes placeholder attachment
files. It never writes real customer data. Use ``--cleanup`` to remove everything it created.
"""

from __future__ import annotations

import argparse
import os
import subprocess
import sys
import time
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
FILE_PREFIX = "scale-"
MARKER = "synthetic_scale"


def compose(*args: str, timeout: int = 1800) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        ["docker", "compose", *args],
        cwd=REPO_ROOT,
        check=True,
        text=True,
        capture_output=True,
        timeout=timeout,
    )


def env(name: str, default: str) -> str:
    return os.getenv(name, default)


def run_sql(statement: str) -> None:
    compose(
        "exec",
        "-T",
        "db",
        "psql",
        "-v",
        "ON_ERROR_STOP=1",
        "-U",
        env("POSTGRES_USER", "records"),
        "-d",
        env("POSTGRES_DB", "records"),
        "-c",
        statement,
    )


def clear_customers() -> None:
    run_sql(f"DELETE FROM customers WHERE extra_fields->>'{MARKER}' = 'true';")
    print("Removed synthetic customers")


def load_customers(count: int) -> None:
    clear_customers()
    statement = f"""
INSERT INTO customers (
    canonical_house_number,
    raw_house_number,
    house_number_sort_key,
    full_name,
    block,
    block_sort_key,
    notes,
    extra_fields
)
SELECT
    CASE WHEN g % 10 = 0
        THEN (900000 + g)::text || '-1'
        ELSE (900000 + g)::text
    END,
    CASE WHEN g % 10 = 0
        THEN (900000 + g)::text || ' -- 1'
        ELSE (900000 + g)::text
    END,
    CASE WHEN g % 10 = 0
        THEN 'A' || lpad((900000 + g)::text, 12, '0') || '-000001|' || (900000 + g)::text || '-1'
        ELSE 'A' || lpad((900000 + g)::text, 12, '0') || '-000000|' || (900000 + g)::text
    END,
    'Scale Owner ' || lpad(g::text, 5, '0'),
    '1',
    'A000000000001|1',
    'Synthetic scale record ' || lpad(g::text, 5, '0'),
    '{{"{MARKER}": true}}'::jsonb
FROM generate_series(1, {count}) AS g;
"""
    run_sql(statement)
    print(f"Inserted {count} synthetic customers")


def data_root() -> Path:
    return Path(env("DATA_ROOT", str(REPO_ROOT / "data")))


def place_files(count: int, size_kb: int) -> None:
    target = data_root() / "attachments" / "scale"
    target.mkdir(parents=True, exist_ok=True)
    payload = b"x" * (size_kb * 1024)
    for index in range(count):
        (target / f"{FILE_PREFIX}{index:06d}.bin").write_bytes(payload)
    print(f"Wrote {count} placeholder files ({size_kb} KB each) to {target}")


def clear_files() -> None:
    target = data_root() / "attachments" / "scale"
    if not target.exists():
        return
    for path in target.glob(f"{FILE_PREFIX}*"):
        path.unlink()
    try:
        target.rmdir()
    except OSError:
        pass
    print(f"Removed placeholder files from {target}")


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--count", type=int, default=8000)
    parser.add_argument("--files", type=int, default=200)
    parser.add_argument("--file-size-kb", type=int, default=16)
    parser.add_argument("--cleanup", action="store_true")
    args = parser.parse_args(argv)

    started = time.monotonic()
    try:
        if args.cleanup:
            clear_customers()
            clear_files()
        else:
            load_customers(args.count)
            place_files(args.files, args.file_size_kb)
    except subprocess.CalledProcessError as exc:
        print(exc.stderr or exc.stdout, file=sys.stderr)
        return 1

    print(f"Done in {time.monotonic() - started:.1f}s")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
