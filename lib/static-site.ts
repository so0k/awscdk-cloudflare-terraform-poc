import * as cdk from 'aws-cdk-lib';
import type * as acm from 'aws-cdk-lib/aws-certificatemanager';
import * as cloudfront from 'aws-cdk-lib/aws-cloudfront';
import * as origins from 'aws-cdk-lib/aws-cloudfront-origins';
import * as s3 from 'aws-cdk-lib/aws-s3';
import { BucketDeployment, CacheControl, Source } from 'aws-cdk-lib/aws-s3-deployment';
import { Construct } from 'constructs';
import type { LiveRoom } from './room';

export interface StaticSiteProps {
  readonly domainName: string;
  readonly certificate: acm.ICertificate;
  /** The built files. */
  readonly directory: string;
  /** Another origin that serves domainName itself, and the paths it answers. */
  readonly api: string;
  readonly apiPaths: string[];
  /** Answers /api/*. */
  readonly room: LiveRoom;
  /** Asks search engines to stay away. */
  readonly noIndex?: boolean;
}

/** A private bucket behind CloudFront. File names under assets/ carry a hash and are cached for good, pages never. */
export class StaticSite extends Construct {
  public readonly distribution: cloudfront.Distribution;
  constructor(scope: Construct, id: string, props: StaticSiteProps) {
    super(scope, id);
    const bucket = new s3.Bucket(this, 'Files', {
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL, encryption: s3.BucketEncryption.S3_MANAGED, enforceSSL: true,
      removalPolicy: cdk.RemovalPolicy.DESTROY, autoDeleteObjects: true,
    });
    const live = (hostname: string, originRequestPolicy: cloudfront.IOriginRequestPolicy = cloudfront.OriginRequestPolicy.ALL_VIEWER_EXCEPT_HOST_HEADER): cloudfront.BehaviorOptions => ({
      origin: new origins.HttpOrigin(hostname, { protocolPolicy: cloudfront.OriginProtocolPolicy.HTTPS_ONLY }),
      allowedMethods: cloudfront.AllowedMethods.ALLOW_ALL, cachePolicy: cloudfront.CachePolicy.CACHING_DISABLED, compress: false,
      originRequestPolicy, viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.HTTPS_ONLY,
    });
    const { room } = props, { region, urlSuffix } = cdk.Stack.of(this);
    this.distribution = new cloudfront.Distribution(this, 'Cdn', {
      domainNames: [props.domainName], certificate: props.certificate, defaultRootObject: 'index.html',
      priceClass: cloudfront.PriceClass.PRICE_CLASS_ALL, httpVersion: cloudfront.HttpVersion.HTTP2_AND_3,
      defaultBehavior: {
        origin: origins.S3BucketOrigin.withOriginAccessControl(bucket),
        viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
        responseHeadersPolicy: new cloudfront.ResponseHeadersPolicy(this, 'Headers', {
          securityHeadersBehavior: {
            contentTypeOptions: { override: true },
            frameOptions: { frameOption: cloudfront.HeadersFrameOption.DENY, override: true },
            referrerPolicy: { referrerPolicy: cloudfront.HeadersReferrerPolicy.STRICT_ORIGIN_WHEN_CROSS_ORIGIN, override: true },
            strictTransportSecurity: { accessControlMaxAge: cdk.Duration.days(30), override: true },
          },
          ...(props.noIndex && { customHeadersBehavior: { customHeaders: [{ header: 'X-Robots-Tag', value: 'noindex', override: true }] } }),
        }),
      },
      additionalBehaviors: {
        '/api/rooms/*/events': live(room.eventsHostname), '/api/*': live(`${room.api.apiId}.execute-api.${region}.${urlSuffix}`),
        ...Object.fromEntries(props.apiPaths.map((path) => [path, live(props.api, cloudfront.OriginRequestPolicy.ALL_VIEWER)])),
      },
    });
    const assets = new BucketDeployment(this, 'Assets', {
      destinationBucket: bucket, sources: [Source.asset(props.directory, { exclude: ['*.html'] })], prune: false,
      cacheControl: [CacheControl.maxAge(cdk.Duration.days(365)), CacheControl.immutable()],
    });
    const pages = new BucketDeployment(this, 'Pages', {
      destinationBucket: bucket, sources: [Source.asset(props.directory, { exclude: ['*', '!*.html'] })], prune: false,
      cacheControl: [CacheControl.noCache()], distribution: this.distribution, distributionPaths: ['/*'],
    });
    pages.node.addDependency(assets); // a page never points at a file that is not there yet
  }
}
