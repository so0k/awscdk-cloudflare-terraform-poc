#!/usr/bin/env bash
# verify.sh: curl checks through Cloudflare, against the regional origin, and the disabled execute-api endpoint.
# No credentials needed: reads the outputs of the last deploy. Output: logs/verify-<UTC time>.txt
set -uo pipefail
. "$(dirname "$0")/env.sh"
H=$POC_HOSTNAME
out() { jq -er --arg s "$STACK_PREFIX" --arg k "$1" '.[$s][$k]' "$R/logs/outputs.json" || { echo "no output $1: deploy first" >&2; exit 1; }; }
O=$(out RegionalDomainName) || exit 1; A=$(out ApiId) || exit 1
OUT=$R/logs/verify-$(date -u +%Y%m%dT%H%M%SZ).txt
hdrs() { grep -iE '^(HTTP/|server:|cf-ray:|cf-cache-status:|cache-control:|content-type:|age:|apigw-requestid:)' | tr -d '\r'; }
get() { echo "== GET $1"; curl -sS -o /tmp/cfpoc.body -D - --max-time 20 "$1" 2>&1 | hdrs; echo "body: $(head -c 300 /tmp/cfpoc.body | tr '\n' ' ')"; echo; }
{
  echo "date: $(date -u +%FT%TZ)"
  echo "== DNS: dig +short $H A / AAAA (expect Cloudflare anycast), CNAME (proxied: none visible)"
  dig +short "$H" A; dig +short "$H" AAAA; echo "cname: $(dig +short "$H" CNAME)"
  echo "== whois-style check: is the A answer in Cloudflare's published ranges?"
  ips=$(curl -s https://www.cloudflare.com/ips-v4)
  for ip in $(dig +short "$H" A); do python3 -c 'import ipaddress,sys; ip=ipaddress.ip_address(sys.argv[1]); print(sys.argv[1], "in Cloudflare range:", any(ip in ipaddress.ip_network(n) for n in sys.argv[2].split()))' "$ip" "$ips"; done
  echo
  get "https://$H/"; get "https://$H/join.html"
  echo "== live room: a phone gets an id, sends twice (expect 202, then 429)"
  id=$(curl -sS --max-time 20 -X POST "https://$H/api/rooms/VRFY/phones" | jq -r .phone)
  for i in 1 2; do curl -sS --max-time 20 -o /dev/null -w "send $i: %{http_code}\n" -X POST -H "x-phone: $id" -d Cloudflare "https://$H/api/rooms/VRFY/crossings"; done; echo
  get "https://$H/time"; get "https://$H/time"
  get "https://$H/cached/time"; get "https://$H/cached/time"
  echo "== default execute-api endpoint (disableExecuteApiEndpoint: true, expect refusal)"
  curl -sS -o /tmp/cfpoc.body -D - --max-time 20 "https://$A.execute-api.us-east-1.amazonaws.com/time" 2>&1 | hdrs; echo "body: $(head -c 200 /tmp/cfpoc.body)"; echo
  echo "== origin direct: $O with SNI/Host $H (--resolve), certificate presented"
  ip=$(dig +short "$O" A | tail -1)
  curl -sS -v -o /tmp/cfpoc.body --max-time 20 --resolve "$H:443:$ip" "https://$H/time" 2>&1 \
    | grep -E '^\* (SSL connection|Server certificate|  subject|  issuer|  expire|  subjectAltName|.*SSL certificate verify)|^< (HTTP|cache-control|apigw-requestid)' | tr -d '\r'
  echo "body: $(cat /tmp/cfpoc.body)"
  echo | openssl s_client -connect "$ip:443" -servername "$H" 2>/dev/null | openssl x509 -noout -subject -issuer -enddate -text 2>/dev/null | grep -E "subject=|issuer=|notAfter|DNS:"
  echo "== edge certificate (Cloudflare universal SSL)"
  echo | openssl s_client -connect "$H:443" -servername "$H" 2>/dev/null | openssl x509 -noout -subject -issuer -enddate -text 2>/dev/null | grep -E "subject=|issuer=|notAfter|DNS:"
} > "$OUT" 2>&1
rm -f /tmp/cfpoc.body; cat "$OUT"
