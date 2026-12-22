#!/usr/bin/env bash
# Sourced by the scripts that need AWS, the CDK CLI fork or terraform. Settings: scripts/env.sh.
. "$(dirname "${BASH_SOURCE[0]}")/env.sh"
# Option: AWS_VAULT_PROFILE re-runs the script under aws-vault; otherwise the usual AWS credentials apply
if [ -n "${AWS_VAULT_PROFILE:-}" ] && [ -z "${AWS_VAULT:-}" ]; then exec aws-vault exec "$AWS_VAULT_PROFILE" --no-session -- "$0" "$@"; fi
need_cloudflare_token
export NODE_OPTIONS=--max-old-space-size=4096       # @cdktn/awscc is large
export CDK_DISABLE_CLI_TELEMETRY=true CDK_DISABLE_VERSION_CHECK=1 CHECKPOINT_DISABLE=1
export AWS_REGION=us-east-1 AWS_DEFAULT_REGION=us-east-1 AWS_PAGER=
export TF_PLUGIN_CACHE_DIR=$R/.plugin-cache TF_PLUGIN_CACHE_MAY_BREAK_DEPENDENCY_LOCK_FILE=1
mkdir -p "$TF_PLUGIN_CACHE_DIR"
unset TESTING_CDK
# With mise, use the versions this was run with; without it, node, pnpm and terraform come from PATH.
# NodejsFunction bundles with `pnpm exec esbuild` (pnpm-lock.yaml found), so pnpm must be on PATH too.
if command -v mise > /dev/null; then
  for _t in terraform@1.17.0 pnpm@11.17.0 node@22; do
    _d=$(mise where "$_t" 2> /dev/null) || continue
    [ -d "$_d/bin" ] && _d=$_d/bin
    PATH=$_d:$PATH
  done
  export PATH
fi
NODE=node
TF=${TERRAFORM_BINARY_NAME:-terraform}
CDK="$NODE cli/node_modules/aws-cdk/bin/cdk --no-notices" # relative: every script runs it from $R
LOGS=$R/logs; mkdir -p "$LOGS"
ACCOUNT=$(aws sts get-caller-identity --query Account --output text) || exit 1
WS=$R/.cdk-engine/terraform/$ACCOUNT/us-east-1/$STACK_PREFIX   # the engine's workspace (state lives here)
cd "$R" || exit 1
# The pages the app publishes
build_site() { (cd site && pnpm install --frozen-lockfile --silent && pnpm run build) > "$LOGS/site-build.log" 2>&1 || { tail -30 "$LOGS/site-build.log"; exit 1; }; }
