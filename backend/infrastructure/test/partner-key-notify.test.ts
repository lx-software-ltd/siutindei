import * as cdk from "aws-cdk-lib";
import { Template } from "aws-cdk-lib/assertions";

import { ApiStack } from "../lib/api-stack";

/**
 * The API stack synth needs the local Lambda bundle
 * (`python3 backend/scripts/build_lambda_bundle.py --profile admin`).
 * test:infra does not synth this stack, so run this file directly.
 */
function main(): void {
  const app = new cdk.App();
  const stack = new ApiStack(app, "TestApi", {
    env: { account: "111111111111", region: "ap-southeast-1" },
  });
  const template = Template.fromStack(stack);
  const parameters = template.toJSON().Parameters as Record<
    string,
    { Type?: string; Default?: string }
  >;
  const notify = Object.entries(parameters).find(
    ([, parameter]) =>
      parameter.Default === "/lxsoftware/partner-key-notify-function-arn",
  );
  if (!notify || notify[1].Type !== "AWS::SSM::Parameter::Value<String>") {
    throw new Error(
      `partner-key notify parameter is missing: ${JSON.stringify(notify)}`,
    );
  }
  const logicalId = notify[0];
  const functions = template.findResources("AWS::Lambda::Function");
  const matches = Object.values(functions).filter((resource) => {
    const variables = (
      resource.Properties as {
        Environment?: { Variables?: Record<string, unknown> };
      }
    ).Environment?.Variables;
    return variables?.PARTNER_KEY_NOTIFY_FUNCTION !== undefined;
  });
  if (matches.length !== 1) {
    throw new Error(
      `expected one partner-key notify env, found ${matches.length}`,
    );
  }
  const variables = (
    matches[0].Properties as {
      Environment: { Variables: Record<string, unknown> };
    }
  ).Environment.Variables;
  if (
    JSON.stringify(variables.PARTNER_KEY_NOTIFY_FUNCTION) !==
    JSON.stringify({ Ref: logicalId })
  ) {
    throw new Error(
      `notify function env is ${JSON.stringify(variables.PARTNER_KEY_NOTIFY_FUNCTION)}`,
    );
  }
  const policies = JSON.stringify(template.findResources("AWS::IAM::Policy"));
  if (!policies.includes(logicalId)) {
    throw new Error("admin role is missing the partner-key invoke");
  }
  const bytes = JSON.stringify(variables).length;
  if (bytes >= 4096) {
    throw new Error(`admin env json is ${bytes} bytes, over the 4096 limit`);
  }
  console.log(
    `siutindei partner-key notify wired (${bytes} bytes of admin env json).`,
  );
}

try {
  main();
} catch (err) {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
}
