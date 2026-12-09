import * as fs from "node:fs";
import * as path from "node:path";
import * as cdk from "aws-cdk-lib";
import { Template } from "aws-cdk-lib/assertions";

import { ApiStack } from "../lib/api-stack";

function ensureBundleStubs(): void {
  for (const name of ["base", "admin", "search"]) {
    const dir = path.join(__dirname, "..", "..", ".lambda-build", name);
    fs.mkdirSync(dir, { recursive: true });
    // An empty directory bundles to nothing, and CDK rejects that asset.
    // Append creates the marker without checking whether it already exists.
    const marker = fs.openSync(path.join(dir, ".keep"), "a");
    fs.closeSync(marker);
  }
}

function main(): void {
  ensureBundleStubs();
  const app = new cdk.App();
  const stack = new ApiStack(app, "TestApi", {
    env: { account: "111111111111", region: "ap-southeast-1" },
  });
  const template = Template.fromStack(stack);
  const functionName = "lxsoftware-partner-key-notify";
  const parameters = template.toJSON().Parameters as Record<string, { Default?: string }>;
  const stale = Object.values(parameters).find(
    (parameter) => parameter.Default === "/lxsoftware/partner-key-notify-function-arn",
  );
  if (stale) {
    throw new Error("partner-key notify must not resolve an SSM parameter");
  }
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
    throw new Error(`expected one partner-key notify env, found ${matches.length}`);
  }
  const variables = (
    matches[0].Properties as {
      Environment: { Variables: Record<string, unknown> };
    }
  ).Environment.Variables;
  if (variables.PARTNER_KEY_NOTIFY_FUNCTION !== functionName) {
    throw new Error(
      `notify function env is ${JSON.stringify(variables.PARTNER_KEY_NOTIFY_FUNCTION)}`,
    );
  }
  const policies = JSON.stringify(template.findResources("AWS::IAM::Policy"));
  if (!policies.includes(functionName) || !policies.includes("lambda:InvokeFunction")) {
    throw new Error("admin role is missing the partner-key invoke");
  }
  const bytes = JSON.stringify(variables).length;
  if (bytes >= 4096) {
    throw new Error(`admin env json is ${bytes} bytes, over the 4096 limit`);
  }
  console.log(`siutindei partner-key notify wired (${bytes} bytes of admin env json).`);
}

try {
  main();
} catch (err) {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
}
