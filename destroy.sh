#!/usr/bin/env bash
# destroy.sh: destroys everything this PoC created, through the same path as the deploy (CDK CLI fork + terraform
# engine: plan -destroy, then apply of that plan) in one state: the awscc resources, the ACM certificate, both
# Cloudflare records and the http_config_settings ruleset. Nothing is retained (no lifecycle.destroy = false in the
# configuration). Afterwards: AWS inventory (logs/inventory-after-destroy.txt) and a Cloudflare read-only check.
# Needs: AWS credentials, CLOUDFLARE_API_TOKEN and the settings of .env (see .env.example).
set -uo pipefail
. "$(dirname "$0")/scripts/lib.sh"
s=$(date +%s)
$CDK destroy CfPoc --force 2>&1 | tee "$LOGS/destroy.log"; rc=${PIPESTATUS[0]}
echo "$(date -u +%FT%TZ) destroy exit=$rc wall=$(( $(date +%s) - s ))s" | tee -a "$LOGS/steps.txt"
[ $rc = 0 ] || { echo "destroy failed: fix and re-run (a failed awscc delete can leave a tainted resource; see README.md)"; exit $rc; }
"$R/scripts/inventory.sh" after-destroy
"$R/scripts/cf-check.sh"
