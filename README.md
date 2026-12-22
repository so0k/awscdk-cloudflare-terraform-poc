# awscdk-cloudflare-terraform-poc

A proof of concept, live at <https://bridge.sheesh.host/>:

- one aws-cdk app; its main `Stack` is synthesized to one Terraform configuration with one state;
- `aws-cdk-lib` L2 constructs (`NodejsFunction`, `HttpApi`, `DomainName`, `Distribution`, `BucketDeployment`) for the AWS side;
- Cloudflare's CDN, DNS records and rules declared next to them, in the same stack;
- an ACM certificate validated through Cloudflare DNS in the same deploy, without Route 53;
- deployed with `cdk deploy`; Terraform does the work underneath.

**You cannot install this from npm today**: it needs unreleased packages, see [Packages](#packages).

## Architecture

![bridge.sheesh.host: browsers reach Cloudflare, then CloudFront, which serves the pages from S3, the proof-of-concept API, and the live room on API Gateway, EventBridge and a Cloudflare Durable Object](docs/architecture.svg)

| Component | What it does | Written with | Where | Stack |
|---|---|---|---|---|
| Cloudflare edge | DNS record, Full (strict) TLS for this name, cache rule for `/cached/*` | `@cdktn/provider-cloudflare` | `app.ts` | `CfPoc` |
| Certificate | issued by ACM, validated through Cloudflare DNS | `acm.ICertificate` over two providers | `cloudflare-validated-certificate.ts` | `CfPoc` |
| CloudFront and S3 | the pages of `site/`; one address for everything else | `Distribution`, `Bucket`, `BucketDeployment` | `lib/static-site.ts` | `CfPoc` |
| Proof-of-concept API | `/time` and `/cached/time` | `HttpApi`, `NodejsFunction` | `app.ts`, `handler.ts` | `CfPoc` |
| Room API | gives every phone an id, checks every send | `HttpApi`, `NodejsFunction`, `Table` | `lib/room/` | `Conductor` |
| EventBridge | carries a send from AWS to Cloudflare, with a key | `EventBus`, `Rule`, `ApiDestination` | `lib/room/` | `Conductor` |
| Durable Object | one per room: streams sends and remarks to every screen | `@cdktn/provider-cloudflare` | `lib/room/runtime/` | `Conductor` |
| Conductor | writes the remarks; a Worker with Workers AI by default | `IConductor`, four implementations | `lib/conductor/` | `Conductor` |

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
  | Distribution, S3             | -------------------> | cloudflare_dns_record (proxied) |
  +------------------------------+ CloudFront name      | cloudflare_ruleset (SSL, cache) |
                                         OUT            +---------------------------------+

  request:  browser -> Cloudflare edge -> CloudFront (Full strict TLS) -> S3                      the pages of site/
                                                                       -> API Gateway -> Lambda   /time, /cached/*
                                                                       -> the live room           /api/*
```

- **In**: `CloudflareValidatedCertificate` implements `acm.ICertificate`. Its ARN is a Terraform value wrapped with
  `toCdk.string(...)`, so the L2 `DomainName` takes it like any certificate and waits for the validation.
- **Out**: `distribution.distributionDomainName`, an aws-cdk token, is the `content` of the Cloudflare record. It becomes
  a reference to the `awscc_cloudfront_distribution`.

## One app, three providers

| Provider | Resources | Written as |
|---|---|---|
| `cdktn-io/awscc` | the API: function, role, log group, API, stage, route, integration, permission, domain, mapping; the site: buckets, distribution, and the functions of `BucketDeployment` | `aws-cdk-lib` L2s, translated by the bridge |
| `hashicorp/aws` | 2: certificate, certificate validation | `@cdktn/provider-aws` |
| `cloudflare/cloudflare` | 4: two DNS records, SSL rule, cache rule (optional) | `@cdktn/provider-cloudflare` |

`cdktn-io/cfncompat` adds the CloudFormation pseudo parameters and runs the custom resources of `BucketDeployment`. `terraformStackFor(stack)` returns
the Terraform stack behind the aws-cdk `Stack`; provider resources attach there.

Why `hashicorp/aws` for the certificate: `AWS::CertificateManager::Certificate` does not expose its validation record
and does not return before the certificate is issued. With DNS outside Route 53, the stack waits for a record that
nothing in it can create. `hashicorp/aws` splits this into two resources, and the Cloudflare record goes in between.

## Asset pipeline

1. Synth: `NodejsFunction` bundles `handler.ts` with a local esbuild into `cdk.out/asset.<hash>/`.
2. The bridge writes a standard CDK asset manifest and points `awscc_lambda_function.code` at the bucket and key.
3. `cdk deploy` zips and uploads the asset to the account's CDK bootstrap bucket, then runs Terraform. An asset already
   in the bucket is skipped. Destroy does not delete uploaded assets.

## The live room, a second stack

`Conductor` in `app.ts` is the backend of the page's last chapter, with a state of its own.

- `lib/room/`: the room. `runtime/live-room.ts` also runs in the dev server, so `pnpm dev` in `site/` needs no cloud.
- `lib/conductor/`: who writes the remarks. One interface, four implementations: a Cloudflare Worker (default), a Vercel
  Function, a Claude agent on Bedrock, or none (`static`). `scripts/room.sh plan|deploy|test [kind]` picks one; deploying
  another replaces the one before it. Only `cloudflare` and `static` have been deployed.

Cloudflare has published provider classes. Those of `anthropic`, `vercel` and `random` are generated: `pnpm run get` reads
`cdktf.json` and writes `.gen/`, which is not committed. `app.ts` needs it, whichever stack you deploy.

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
  `cacheRule=true`, cache rules. The live room also needs `Workers: Admin`.

## Run it

```sh
export NODE_OPTIONS=--max-old-space-size=4096
pnpm install
pnpm run get                          # generates .gen/: provider classes that are not published
mkdir -p cli && (cd cli && npm install --no-save ../pkgs/aws-cdk-cli.tgz ../pkgs/cdktn-awscdk-engine.tgz)

cp .env.example .env                  # hostname, Cloudflare zone id, stack prefix
export CLOUDFLARE_API_TOKEN=...       # environment only, never in a file

scripts/room.sh deploy                # the live room and its conductor; the main stack reads its address
scripts/plan.sh   -c cacheRule=true   # synth, validate, read-only plan
scripts/deploy.sh -c cacheRule=true   # publishes the asset, then plan and apply
scripts/verify.sh                     # HTTP, DNS and TLS checks
scripts/replan.sh                     # expects "No changes"
./destroy.sh                          # destroys the stack, then lists what is left
```

- Pass `-c cacheRule=true` on every deploy or on none: a deploy without it deletes the cache rule.
- `.env.example` also documents two options, off by default: the token from the macOS keychain, and `aws-vault`.
- State is local, in `.cdk-engine/`, and is not committed. Losing it means cleaning up by hand.

## Measured (19 December 2026, `us-east-1`, Cloudflare Free plan, before the site was added)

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
- **Every plan shows a change on the CloudFront distribution**, and every deploy updates it: `cdktn-io/awscc` compares
  unordered lists (`Origins`, `AllowedMethods`) in order, and fills in old TTL defaults that CloudFront does not return.
- **Cross-stack references need a line of help.** The bridge looks for the other stack's local state in a folder named
  after its id, the CLI engine keeps it under the stack name: see `terraform_remote_state` in `app.ts`.
- A construct cannot have the same id as its stack (`new X(stack, 'Site')` in a stack `Site`).
- `destroy.sh` has not been run on this stack. `cdk destroy` did remove a separate preview stack, files included.

## Licence

Apache-2.0, see [LICENSE](LICENSE).
