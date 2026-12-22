---
title: Not the AWS Adapter
footnote: "This is not HashiCorp's AWS Adapter for CDKTF: the bridge plugs into AWS CDK synthesis, so your App and Stacks stay."
---

HashiCorp's AWS Adapter (`@cdktf/aws-cdk`) let CDKTF users place AWS CDK constructs inside a CDKTF app. It converted the CloudFormation form of each construct into Terraform resources. It stayed a technical preview, and its repository is now archived.

The bridge starts from the other side. You write an AWS CDK app. A synthesis backend inside `aws-cdk-lib` writes Terraform or OpenTofu output in place of a CloudFormation template. It builds on CDK Terrain, the community continuation of CDKTF.

The bridge is still a proof of concept. It needs forks of AWS CDK and the CDK CLI that are not released, and some features do not work yet.

| | AWS Adapter | The bridge |
|---|---|---|
| Where you start | A CDKTF app, with an adapter construct as the scope for AWS CDK constructs | An AWS CDK app, with a backend option set |
| App, Stack, nested Stack | Not supported | Supported; nested stacks are flattened into their root stack |
| Assets | Not supported | File and Docker image assets, published outside Terraform |
| Resource mapping | Generic `aws_cloudcontrolapi_resource` with JSON properties, plus manual mappings | Typed resources on the `cdktn-io/awscc` provider |
| Deploy command | `cdktf deploy` | `cdk deploy`, with the CLI fork and an engine plugin |

Sources:

- [AWS Adapter source](https://github.com/hashicorp/cdktf-aws-cdk)
- [AWS Adapter documentation and known limitations](https://cdktn.io/docs/create-and-deploy/aws-adapter)
- [CDKTF CLI commands](https://developer.hashicorp.com/terraform/cdktf/cli-reference/commands)
- [Bridge repository](https://github.com/cdktn-io/cdktn-awscdk-backend)
