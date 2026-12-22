#!/usr/bin/env bash
# deploy.sh [cdk args]: refuse if another http_config_settings entrypoint ruleset exists (one per zone and phase:
# we would take it over), then `cdk deploy` through the CLI fork + terraform engine. Timed into logs/steps.txt. Deploy the live room first (scripts/room.sh).
set -uo pipefail
. "$(dirname "$0")/lib.sh"
if [ ! -f "$WS/terraform.tfstate" ] || ! grep -q cloudflare_ruleset "$WS/terraform.tfstate"; then
  chk=$("$R/scripts/cf-check.sh"); echo "$chk" > "$LOGS/cf-check-predeploy.txt"
  grep -q '"could not find entrypoint ruleset in the http_config_settings phase"' <<< "$chk" ||
    { echo "http_config_settings already has an entrypoint ruleset that is not ours: stop"; exit 1; }
fi
build_site
s=$(date +%s)
$CDK deploy CfPoc --exclusively --require-approval never --outputs-file "$LOGS/outputs.json" "$@" 2>&1 | tee "$LOGS/deploy-$(date -u +%Y%m%dT%H%M%SZ).log"; rc=${PIPESTATUS[0]}
[ -f "$WS/terraform.tfstate" ] && jq -r '.resources[] | select(.type=="awscc_iam_role") | .instances[0].attributes.role_name' "$WS/terraform.tfstate" > "$LOGS/role-name.txt"
echo "$(date -u +%FT%TZ) deploy exit=$rc wall=$(( $(date +%s) - s ))s" | tee -a "$LOGS/steps.txt"; exit $rc
