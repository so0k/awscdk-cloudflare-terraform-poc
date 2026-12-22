#!/usr/bin/env bash
# Sourced by every script: the settings of .env. A variable already set in the environment wins over .env.
R="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
if [ -f "$R/.env" ]; then
  _env=$(export -p); set -a; . "$R/.env"; set +a; eval "$_env"; unset _env
fi
for _v in POC_HOSTNAME CLOUDFLARE_ZONE_ID STACK_PREFIX; do
  [ -n "${!_v:-}" ] || { echo "$_v is not set: copy .env.example to .env and fill it in" >&2; exit 1; }
done
# The token comes from the environment. Option (macOS): CLOUDFLARE_TOKEN_KEYCHAIN_SERVICE names a keychain item to read.
need_cloudflare_token() {
  if [ -z "${CLOUDFLARE_API_TOKEN:-}" ] && [ -n "${CLOUDFLARE_TOKEN_KEYCHAIN_SERVICE:-}" ]; then
    CLOUDFLARE_API_TOKEN="$(security find-generic-password -a "$USER" -s "$CLOUDFLARE_TOKEN_KEYCHAIN_SERVICE" -w)" || exit 1
  fi
  [ -n "${CLOUDFLARE_API_TOKEN:-}" ] || { echo "CLOUDFLARE_API_TOKEN is not set: export it" >&2; exit 1; }
  export CLOUDFLARE_API_TOKEN
}
