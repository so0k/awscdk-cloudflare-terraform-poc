#!/usr/bin/env bash
# plan.sh: CDK CLI synth, then terraform init/validate/plan of the synthesized stack in a scratch copy (read-only:
# the copy has an empty local state, nothing is applied). Output: logs/plan.txt, logs/plan.json.
set -uo pipefail
. "$(dirname "$0")/lib.sh"
$CDK synth -q "$@" > "$LOGS/synth.log" 2>&1 || { tail -40 "$LOGS/synth.log"; exit 1; }
P=$R/.plan-copy; rm -rf "$P"; cp -R "$R/cdk.out/terraform/stacks/CfPoc" "$P"; cd "$P" || exit 1
"$TF" init -input=false -no-color > "$LOGS/plan-init.log" 2>&1 || { tail -30 "$LOGS/plan-init.log"; exit 1; }
"$TF" validate -no-color | tee "$LOGS/validate.txt" || exit 1
"$TF" plan -input=false -no-color -out=plan.tfplan > "$LOGS/plan.txt" 2>&1; rc=$?
"$TF" show -json plan.tfplan > "$LOGS/plan.json" 2>/dev/null
grep -E "^(Plan:|Error)" "$LOGS/plan.txt"; exit $rc
