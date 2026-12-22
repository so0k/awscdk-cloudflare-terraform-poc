# awscdk-cloudflare-terraform-poc

A proof of concept, live at <https://bridge.sheesh.host/>:

- one aws-cdk app, one `Stack`, synthesized to one Terraform configuration with one state;
- `aws-cdk-lib` L2 constructs (`NodejsFunction`, `HttpApi`, `DomainName`) for the AWS side;
- Cloudflare's CDN, DNS records and rules declared next to them, in the same stack;
- an ACM certificate validated through Cloudflare DNS in the same deploy, without Route 53;
- deployed with `cdk deploy`; Terraform does the work underneath.

**You cannot install this from npm today**: it needs unreleased packages, see [Packages](#packages).

## Value flow

```
              aws-cdk-lib constructs                    Terraform provider bindings (cdktn)
                                                        +---------------------------------+
                                                        | aws_acm_certificate             |
                                                        |   -> validation record          |
                                                        | cloudflare_dns_record           |
  +------------------------------+   certificate ARN    |   -> ISSUED                     |
  | apigatewayv2.DomainName      | <------------------- | aws_acm_certificate_validation  |
  |   HttpApi -> NodejsFunction  |         IN           +---------------------------------+
  |                              |                      +---------------------------------+
  |   domain.regionalDomainName  | -------------------> | cloudflare_dns_record (proxied) |
  +------------------------------+ regional domain name | cloudflare_ruleset (SSL, cache) |
                                         OUT            +---------------------------------+

  request:  browser -> Cloudflare edge -> API Gateway custom domain (Full strict TLS) -> Lambda
```

- **In**: `CloudflareValidatedCertificate` implements `acm.ICertificate`. Its ARN is a Terraform value wrapped with
  `toCdk.string(...)`, so the L2 `DomainName` takes it like any certificate and waits for the validation.
- **Out**: `domain.regionalDomainName`, an aws-cdk token, is the `content` of the Cloudflare record. It becomes
  `${awscc_apigatewayv2_domain_name.<id>.regional_domain_name}`.

## One app, three providers

| Provider | Resources | Written as |
|---|---|---|
| `cdktn-io/awscc` | 10: function, role, log group, API, stage, route, integration, permission, domain, mapping | `aws-cdk-lib` L2s, translated by the bridge |
| `hashicorp/aws` | 2: certificate, certificate validation | `@cdktn/provider-aws` |
| `cloudflare/cloudflare` | 4: two DNS records, SSL rule, cache rule (optional) | `@cdktn/provider-cloudflare` |

`cdktn-io/cfncompat` adds one data source for the CloudFormation pseudo parameters. `terraformStackFor(stack)` returns
the Terraform stack behind the aws-cdk `Stack`; provider resources attach there.

Why `hashicorp/aws` for the certificate: `AWS::CertificateManager::Certificate` does not expose its validation record
and does not return before the certificate is issued. With DNS outside Route 53, the stack waits for a record that
nothing in it can create. `hashicorp/aws` splits this into two resources, and the Cloudflare record goes in between.

## Asset pipeline

1. Synth: `NodejsFunction` bundles `handler.ts` with a local esbuild into `cdk.out/asset.<hash>/`.
2. The bridge writes a standard CDK asset manifest and points `awscc_lambda_function.code` at the bucket and key.
3. `cdk deploy` zips and uploads the asset to the account's CDK bootstrap bucket, then runs Terraform. An asset already
   in the bucket is skipped. Destroy does not delete uploaded assets.

## Packages

| File under `pkgs/` | Package | Source |
|---|---|---|
| `aws-cdk-lib.tgz` | `aws-cdk-lib` fork with a synthesis-backend seam | [cdktn-io/aws-cdk](https://github.com/cdktn-io/aws-cdk) |
| `aws-cdk-cli.tgz` | `aws-cdk` CLI fork with deployment engines | [cdktn-io/aws-cdk-cli](https://github.com/cdktn-io/aws-cdk-cli) |
| `cdktn-awscdk-backend.tgz` | `@cdktn/awscdk-backend`, the bridge | [cdktn-io/cdktn-awscdk-backend](https://github.com/cdktn-io/cdktn-awscdk-backend) |
| `cdktn-awscdk-engine.tgz` | `@cdktn/awscdk-engine`, the CLI's Terraform engine | same repository, `engine/` |
| `cdktn-awscc.tgz` | `@cdktn/awscc`, typed awscc classes | [cdktn-io/cdktn-awscc](https://github.com/cdktn-io/cdktn-awscc) |
| `cdktn.tgz` | `cdktn` pre-release `0.26.0-awscdkbridge.6` | [open-constructs/cdk-terrain](https://github.com/open-constructs/cdk-terrain) plus unmerged changes |

None of these builds is published (npm has an early `@cdktn/awscc` 0.0.0, which is not this build), and the
tarballs are not in this repository. To run the app you have to build them
from the sources above. `pnpm-lock.yaml` holds the checksums of the builds used here: with your own builds, delete it
and let `pnpm install` write a new one.

## Prerequisites

- The tarballs above in `pkgs/`; Node.js 22, pnpm 11 and Terraform 1.16.3 or later. With [mise](https://mise.jdx.dev),
  the scripts pick the versions used here if they are installed (Node.js 22, pnpm 11.17.0, Terraform 1.17.0).
- `bash`, `jq`, `curl`, `dig`, `openssl`, `python3` and the AWS CLI for the scripts.
- An AWS account with a CDK bootstrap bucket in `us-east-1`, and credentials that can write to it.
- A zone on Cloudflare, and an API token for that zone that can edit DNS, configuration rules and, for
  `cacheRule=true`, cache rules.

## Run it

```sh
export NODE_OPTIONS=--max-old-space-size=4096
pnpm install
mkdir -p cli && (cd cli && npm install --no-save ../pkgs/aws-cdk-cli.tgz ../pkgs/cdktn-awscdk-engine.tgz)

cp .env.example .env                  # hostname, Cloudflare zone id, stack prefix
export CLOUDFLARE_API_TOKEN=...       # environment only, never in a file

scripts/plan.sh   -c cacheRule=true   # synth, validate, read-only plan
scripts/deploy.sh -c cacheRule=true   # publishes the asset, then plan and apply
scripts/verify.sh                     # HTTP, DNS and TLS checks
scripts/replan.sh                     # expects "No changes"
./destroy.sh                          # destroys the stack, then lists what is left
```

- Pass `-c cacheRule=true` on every deploy or on none: a deploy without it deletes the cache rule.
- `.env.example` also documents two options, off by default: the token from the macOS keychain, and `aws-vault`.
- State is local, in `.cdk-engine/`, and is not committed. Losing it means cleaning up by hand.

## Measured (19 December 2026, `us-east-1`, Cloudflare Free plan)

| What | Result |
|---|---|
| First deploy (19 resources, inline handler, no cache rule) | 76 s wall, of which 27 s ACM validation |
| Deploy that switched to the bundled asset and a renamed function | 73 s wall |
| Deploy with nothing changed | 10 to 13 s, "(no changes)" |
| Plan right after a deploy | no changes, 16 resources in the current version |
| `/cached/time` twice, cache rule on | second response `HIT`, same body; without the rule `DYNAMIC` |
| 60 parallel requests to `/time` (limit 10/s, burst 20) | 38 answered 200, 22 answered 429 |
| `execute-api` endpoint | 404, disabled |
| Origin certificate, reached directly | issued by Amazon for the hostname, verified by curl |

## Limitations

- Proof of concept: no support, no stability promise. Run with Terraform only; OpenTofu was not tried here.
- **No rollback.** When an apply fails, what was already changed stays changed.
- Switching a function from inline code to an asset fails in place: Lambda refuses the update ("do not provide other
  FunctionCode parameters when providing a ZipFile"). The routes had already been deleted, so the site was down for about two minutes.
  Renaming the function, which replaces it, was the way out.
- **One ruleset per phase per zone** on Cloudflare: this stack owns the zone's `http_config_settings` ruleset and, with
  `cacheRule=true`, `http_request_cache_settings`. The first deploy stops if the former exists. It does not check the
  latter: run `scripts/cf-check.sh` first, and do not use this in a zone whose rules are managed elsewhere.
- Cloudflare's zone-wide Browser Cache TTL rewrote `max-age=60` to `max-age=14400` for browsers. Not changed here.
- `HttpApi` has no throttle property, so the stage limit is one escape-hatch line on the L1.
- `destroy.sh` has not been run yet: the live example is still up.

## Licence

Apache-2.0, see [LICENSE](LICENSE).
