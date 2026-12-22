#!/usr/bin/env bash
# inventory.sh <label>: read-only us-east-1 inventory of what this PoC could create -> logs/inventory-<label>.txt
# (the account id is masked as <acct>).
set -uo pipefail
. "$(dirname "$0")/lib.sh"
L=${1:-now}
{
  echo "== tagged cdktn-run=$STACK_PREFIX (tagging API)"
  aws resourcegroupstaggingapi get-resources --tag-filters Key=cdktn-run,Values=$STACK_PREFIX --query 'ResourceTagMappingList[].ResourceARN' --output text | tr '\t' '\n'
  echo "== lambda functions named $STACK_PREFIX*"; aws lambda list-functions --query "Functions[?starts_with(FunctionName,'$STACK_PREFIX')].FunctionName" --output text
  echo "== HTTP/WebSocket APIs (all)"; aws apigatewayv2 get-apis --query 'Items[].[Name,ApiId,DisableExecuteApiEndpoint]' --output text
  echo "== API Gateway v2 custom domains (all)"; aws apigatewayv2 get-domain-names --query 'Items[].[DomainName,DomainNameConfigurations[0].ApiGatewayDomainName]' --output text
  echo "== ACM certificates (all)"; aws acm list-certificates --query 'CertificateSummaryList[].[DomainName,Status,CertificateArn]' --output text
  echo "== log groups /aws/lambda/$STACK_PREFIX*"; aws logs describe-log-groups --log-group-name-prefix /aws/lambda/$STACK_PREFIX --query 'logGroups[].logGroupName' --output text
  echo "== IAM roles containing HandlerServiceRole or $STACK_PREFIX"; aws iam list-roles --query "Roles[?contains(RoleName,'HandlerServiceRole') || contains(RoleName,'$STACK_PREFIX')].RoleName" --output text
  # the Lambda role has no RoleName: Cloud Control generates an opaque one (recorded at deploy in logs/role-name.txt)
  for n in $(cat "$LOGS/role-name.txt" 2>/dev/null); do echo "== Lambda role $n: $(aws iam get-role --role-name "$n" --query 'Role.[RoleName,CreateDate]' --output text 2>&1 | tail -1)"; done
} 2>&1 | sed "s/$ACCOUNT/<acct>/g" > "$LOGS/inventory-$L.txt"
cat "$LOGS/inventory-$L.txt"
