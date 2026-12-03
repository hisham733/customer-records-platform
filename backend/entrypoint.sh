#!/bin/sh
set -eu

echo "Running storage preflight..."
python -m app.preflight

echo "Applying database migrations..."
alembic upgrade head

echo "Checking the initial administrator..."
python -m app.auth.bootstrap

exec uvicorn app.main:app --host 0.0.0.0 --port 8000
