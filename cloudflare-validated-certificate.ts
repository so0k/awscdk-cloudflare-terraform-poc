/**
 * An ACM certificate validated through a DNS record in a Cloudflare zone, usable wherever aws-cdk takes an
 * acm.ICertificate. CloudFormation's AWS::CertificateManager::Certificate cannot expose its validation record and does
 * not return before ISSUED, so outside Route 53 it cannot validate in one deploy. hashicorp/aws splits the two steps:
 * aws_acm_certificate returns the record at once, Cloudflare creates it, aws_acm_certificate_validation waits for ISSUED.
 * Needs the hashicorp/aws and cloudflare providers in the stack (terraformStackFor(stack)).
 */
import * as cdk from 'aws-cdk-lib';
import * as acm from 'aws-cdk-lib/aws-certificatemanager';
import type * as cloudwatch from 'aws-cdk-lib/aws-cloudwatch';
import { Construct } from 'constructs';
import { Fn } from 'cdktn';
import { AcmCertificate } from '@cdktn/provider-aws/lib/acm-certificate';
import { AcmCertificateValidation } from '@cdktn/provider-aws/lib/acm-certificate-validation';
import { DnsRecord } from '@cdktn/provider-cloudflare/lib/dns-record';
import { toCdk } from '@cdktn/awscdk-backend';

export interface CloudflareValidatedCertificateProps {
  readonly domainName: string;
  /** The Cloudflare zone that holds domainName. */
  readonly zoneId: string;
}

export class CloudflareValidatedCertificate extends cdk.Resource implements acm.ICertificate {
  /** The ARN of the certificate once ISSUED: consumers wait for the validation. */
  public readonly certificateArn: string;
  private readonly validated: acm.ICertificate;

  constructor(scope: Construct, id: string, props: CloudflareValidatedCertificateProps) {
    super(scope, id);
    const cert = new AcmCertificate(this, 'Resource', {
      domainName: props.domainName,
      validationMethod: 'DNS',
      tags: { Name: this.node.path },
      lifecycle: { createBeforeDestroy: true },
    });
    const dvo = cert.domainValidationOptions.get(0);
    const record = new DnsRecord(this, 'ValidationRecord', {
      zoneId: props.zoneId,
      name: Fn.trimsuffix(dvo.resourceRecordName, '.'),
      type: 'CNAME',
      content: Fn.trimsuffix(dvo.resourceRecordValue, '.'),
      ttl: 300,
      proxied: false,
      comment: `ACM DNS validation for ${props.domainName}`,
    });
    const validation = new AcmCertificateValidation(this, 'Validation', {
      certificateArn: cert.arn,
      validationRecordFqdns: [record.name],
    });
    this.validated = acm.Certificate.fromCertificateArn(this, 'Validated', toCdk.string(validation.certificateArn));
    this.certificateArn = this.validated.certificateArn;
  }

  public get certificateRef() { return this.validated.certificateRef; }
  public metricDaysToExpiry(props?: cloudwatch.MetricOptions) { return this.validated.metricDaysToExpiry(props); }
}
