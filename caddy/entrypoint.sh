#!/bin/sh
set -eu

if [ -z "${SITE_ADDRESS:-}" ]; then
    echo "SITE_ADDRESS must be set" >&2
    exit 1
fi

SITE_IP="${SITE_IP:-}"
BLOCK=/tmp/site-ip-block
TARGET=/tmp/Caddyfile

if [ -n "$SITE_IP" ]; then
    printf '%s {\n\timport SITE\n}\n' "$SITE_IP" > "$BLOCK"
else
    : > "$BLOCK"
fi

awk -v blockfile="$BLOCK" '
    /# __SITE_IP__/ {
        while ((getline line < blockfile) > 0) print line
        next
    }
    { print }
' /etc/caddy/Caddyfile.template > "$TARGET"

exec caddy run --config "$TARGET" --adapter caddyfile
