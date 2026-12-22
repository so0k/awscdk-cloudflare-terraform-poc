#!/usr/bin/env bash
# room.sh <plan|deploy|test> [cloudflare|vercel|bedrock|static]: the live room and its conductor, a stack of its own
# (Conductor in app.ts, lib/room, lib/conductor). Default: cloudflare. Deploying another conductor removes the last one.
#   plan     synth, then terraform validate and plan in a scratch copy, against a copy of the state: applies nothing.
#            Without the credentials of Vercel or Anthropic the plan stops at the provider, after a successful validate.
#   deploy   cdk deploy; the dev server reads address and key from logs/conductor.local.json (not in git)
#   test     asks the deployed conductor for one remark per choice
set -uo pipefail
. "$(dirname "$0")/lib.sh"
what=${1:-plan}; kind=${2:-cloudflare}; OUT=$LOGS/conductor-outputs.json; LOCAL=$LOGS/conductor.local.json; STATE=$WS-conductor/terraform.tfstate
CDK="$CDK -c conductor=$kind"
[ -d site/dist ] || build_site # the app has both stacks
case $what in
  plan)
    $CDK synth -q Conductor > "$LOGS/conductor-synth.log" 2>&1 || { tail -40 "$LOGS/conductor-synth.log"; exit 1; }
    P=$R/.plan-copy/conductor-$kind; rm -rf "$P"; mkdir -p "$P"; cp -R cdk.out/terraform/stacks/Conductor/. "$P"
    [ -f "$STATE" ] && cp "$STATE" "$P"
    cd "$P" || exit 1
    "$TF" init -input=false -no-color > "$LOGS/conductor-init-$kind.log" 2>&1 || { tail -30 "$LOGS/conductor-init-$kind.log"; exit 1; }
    "$TF" validate -no-color || exit 1
    "$TF" plan -input=false -no-color -lock=false > "$LOGS/conductor-plan-$kind.txt" 2>&1; rc=$?
    grep -E "^  # |^(Plan:|Error|No changes)" "$LOGS/conductor-plan-$kind.txt"; exit $rc ;;
  deploy)
    s=$(date +%s)
    $CDK deploy Conductor --exclusively --require-approval never --outputs-file "$OUT" 2>&1 | tee "$LOGS/conductor-deploy-$(date -u +%Y%m%dT%H%M%SZ).log"; rc=${PIPESTATUS[0]}
    if [ "$rc" = 0 ]; then
      key=$(jq -r '.resources[] | select(.type=="random_password" and (.name|contains("ConductorKey"))).instances[0].attributes.result' "$STATE")
      (umask 077; KEY=$key jq -n --arg url "$(jq -r '.[].Url' "$OUT")" '{url: $url, key: env.KEY}' > "$LOCAL")
    fi
    echo "$(date -u +%FT%TZ) conductor $kind deploy exit=$rc wall=$(( $(date +%s) - s ))s" | tee -a "$LOGS/steps.txt"; exit $rc ;;
  test)
    url=$(jq -r .url "$LOCAL"); echo "$(jq -r '.[].Kind' "$OUT"): $url"; [ "$url" != static ] || exit 0
    for c in Cloudflare GitHub Datadog Anthropic Neon Snowflake Stripe 'Something else'; do
      printf '%-15s ' "$c"; curl -sS --max-time 20 -K <(jq -r '"header = \"Authorization: Bearer \(.key)\""' "$LOCAL") -w '  %{http_code} %{time_total}s\n' -d "$c" "$url"
    done ;;
  *) sed -n 2,8p "$0"; exit 1 ;;
esac
