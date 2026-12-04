// The public website CSP meta tag cannot deliver frame-ancestors. These
// CloudFront response headers are what stop the site from being framed.

import * as assert from "node:assert/strict";

import * as cdk from "aws-cdk-lib";
import { Template } from "aws-cdk-lib/assertions";

import { PublicWwwStack } from "../lib/public-www-stack";

const HEADER_CSP =
  "base-uri 'self'; object-src 'none'; frame-ancestors 'none'";

interface SecurityHeaders {
  ContentSecurityPolicy?: {
    ContentSecurityPolicy?: string;
    Override?: boolean;
  };
  FrameOptions?: {
    FrameOption?: string;
    Override?: boolean;
  };
}

function securityHeaders(template: Template): SecurityHeaders[] {
  const policies = template.findResources(
    "AWS::CloudFront::ResponseHeadersPolicy",
  );
  return Object.values(policies).map((resource) => {
    const config = resource.Properties?.ResponseHeadersPolicyConfig;
    assert.ok(config, "response headers policy is missing its config");
    return config.SecurityHeadersConfig as SecurityHeaders;
  });
}

function assertClickjackingHeaders(template: Template): void {
  const headers = securityHeaders(template);
  assert.equal(
    headers.length,
    2,
    "production and staging each need a response headers policy",
  );
  for (const security of headers) {
    assert.deepEqual(security.ContentSecurityPolicy, {
      ContentSecurityPolicy: HEADER_CSP,
      Override: true,
    });
    assert.deepEqual(security.FrameOptions, {
      FrameOption: "DENY",
      Override: true,
    });
  }

  const distributions = Object.values(
    template.findResources("AWS::CloudFront::Distribution"),
  );
  assert.equal(distributions.length, 2);
  for (const distribution of distributions) {
    const behavior =
      distribution.Properties?.DistributionConfig?.DefaultCacheBehavior;
    assert.ok(
      behavior?.ResponseHeadersPolicyId,
      "the default behavior must attach the response headers policy",
    );
  }
}

const app = new cdk.App();
const stack = new PublicWwwStack(app, "PublicWwwHeaderTest", {
  env: { account: "111111111111", region: "us-east-1" },
});
assertClickjackingHeaders(Template.fromStack(stack));
