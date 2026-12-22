#!/usr/bin/env bash
# plan.sh: CDK CLI synth, then terraform init/validate/plan of the synthesized stack in a scratch copy, against
# copies of the state (read-only, nothing is applied). Output: logs/plan.txt, logs/plan.json.
set -uo pipefail
. "$(dirname "$0")/lib.sh"
build_site
$CDK synth -q CfPoc "$@" > "$LOGS/synth.log" 2>&1 || { tail -40 "$LOGS/synth.log"; exit 1; }
P=$R/.plan-copy/$STACK_PREFIX; rm -rf "$P" "$P-conductor"; mkdir -p "$P" "$P-conductor"; cp -R "$R/cdk.out/terraform/stacks/CfPoc/." "$P"
for s in "" -conductor; do [ -f "$WS$s/terraform.tfstate" ] && cp "$WS$s/terraform.tfstate" "$P$s"; done; cd "$P" || exit 1
"$TF" init -input=false -no-color > "$LOGS/plan-init.log" 2>&1 || { tail -30 "$LOGS/plan-init.log"; exit 1; }
"$TF" validate -no-color | tee "$LOGS/validate.txt" || exit 1
"$TF" plan -input=false -no-color -out=plan.tfplan > "$LOGS/plan.txt" 2>&1; rc=$?
"$TF" show -json plan.tfplan > "$LOGS/plan.json" 2>/dev/null
grep -E "^  # |^(Plan:|Error|No changes)" "$LOGS/plan.txt"; exit $rc
