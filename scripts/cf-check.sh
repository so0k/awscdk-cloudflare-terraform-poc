#!/usr/bin/env bash
# cf-check.sh: read-only Cloudflare checks (entrypoint rulesets, DNS records) and a token-leak scan of logs/ and state.
# The token is never echoed and never on a command line.
set -uo pipefail
. "$(dirname "$0")/env.sh"
need_cloudflare_token
T=$CLOUDFLARE_API_TOKEN; Z=$CLOUDFLARE_ZONE_ID
cf() { curl -sS -K <(printf 'header = "Authorization: Bearer %s"\n' "$T") "https://api.cloudflare.com/client/v4$1"; }
for ph in http_config_settings http_request_cache_settings; do
  echo "entrypoint $ph: $(cf "/zones/$Z/rulesets/phases/$ph/entrypoint" | jq -c '{success, errors: [.errors[]?.message], id: .result.id, name: .result.name, rules: [.result.rules[]? | {ref, expression, action}]}')"
done
echo "dns records:"; cf "/zones/$Z/dns_records?per_page=100" | jq -r '.result[] | "  \(.type) \(.name) proxied=\(.proxied) ttl=\(.ttl)"' | sort
n=0; for f in $(find "$R/logs" "$R/.cdk-engine" "$R/.plan-copy" "$R/cdk.out" -type f \( -name '*.log' -o -name '*.txt' -o -name '*.json' -o -name '*.tfstate*' -o -name '*.tfplan' \) 2>/dev/null); do
  grep -qF -f <(printf '%s\n' "$T") "$f" && { echo "TOKEN FOUND IN $f"; n=$((n+1)); }
done; echo "token-leak scan: $n files contain the token"
