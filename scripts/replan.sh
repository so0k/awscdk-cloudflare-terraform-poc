#!/usr/bin/env bash
# replan.sh: read-only `plan -detailed-exitcode` in the engine workspace (the configuration and state the engine
# applied). 0 = no changes, 2 = changes (listed per address with the differing attributes in logs/replan.diff.txt).
set -uo pipefail
. "$(dirname "$0")/lib.sh"
cd "$WS" || exit 1
"$TF" plan -detailed-exitcode -no-color -input=false -lock-timeout=120s -out=replan.tfplan > "$LOGS/replan.txt" 2>&1; rc=$?
"$TF" show -json replan.tfplan > "$LOGS/replan.json" 2>/dev/null; rm -f replan.tfplan
echo "replan exit=$rc (0 none, 2 changes, 1 error): $(grep -E '^(No changes|Plan:)' "$LOGS/replan.txt")"
[ $rc = 2 ] && "$NODE" -e '
  const p=require(process.argv[1]);
  for (const c of p.resource_changes||[]) { const a=c.change.actions.join("+"); if (a==="no-op"||a==="read") continue;
    const b=c.change.before||{}, f=c.change.after||{}, u=c.change.after_unknown||{};
    const ks=[...new Set([...Object.keys(b),...Object.keys(f)])].filter(k=>JSON.stringify(b[k])!==JSON.stringify(f[k])||u[k]===true);
    console.log(a, c.address, "\n   " + ks.map(k=>`${k}: ${JSON.stringify(b[k])?.slice(0,200)} -> ${u[k]===true?"(known after apply)":JSON.stringify(f[k])?.slice(0,200)}`).join("\n   ")); }' "$LOGS/replan.json" | tee "$LOGS/replan.diff.txt"
exit $rc
