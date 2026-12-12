import * as fs from "node:fs";
import * as path from "node:path";
import * as cdk from "aws-cdk-lib";
import { Template } from "aws-cdk-lib/assertions";

import { ApiStack } from "../lib/api-stack";

const SUBJECT =
  "repo:lx-software-ltd@321652495/siutindei@1139707866:environment:mail-preview";

function ensureBundleStubs(): void {
  for (const name of ["base", "admin", "search"]) {
    const dir = path.join(__dirname, "..", "..", ".lambda-build", name);
    fs.mkdirSync(dir, { recursive: true });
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
  const policies = template.findResources("AWS::IAM::Policy");
  const preview = Object.values(policies).filter((resource) => {
    const text = JSON.stringify(resource);
    return text.includes("SiutindeiMailPreviewRole");
  });
  if (preview.length !== 1) {
    throw new Error(`expected one preview policy, found ${preview.length}`);
  }
  const statements = (
    preview[0].Properties as {
      PolicyDocument: { Statement: Array<Record<string, unknown>> };
    }
  ).PolicyDocument.Statement;
  const sends = statements.filter((statement) => {
    const actions = statement.Action;
    const list = Array.isArray(actions) ? actions : [actions];
    return list.includes("ses:SendRawEmail");
  });
  if (sends.length !== 1) {
    throw new Error(`expected one send statement, found ${sends.length}`);
  }
  const send = sends[0];
  const resource = send.Resource;
  const resources = Array.isArray(resource) ? resource : [resource];
  if (JSON.stringify(resources) !== JSON.stringify(["*"])) {
    throw new Error(`preview resource is ${JSON.stringify(send.Resource)}`);
  }
  const condition = send.Condition as {
    StringEquals: { "ses:FromAddress": unknown };
    "ForAllValues:StringEquals": { "ses:Recipients": unknown };
    Null: { "ses:Recipients": string };
  };
  const from = JSON.stringify(condition.StringEquals["ses:FromAddress"]);
  if (!from.includes("SesSenderEmail") || !from.includes("AuthEmailFromAddress")) {
    throw new Error(`preview From is ${from}`);
  }
  const recipients = condition["ForAllValues:StringEquals"]["ses:Recipients"];
  if (JSON.stringify(recipients) !== JSON.stringify([{ Ref: "MailPreviewTo" }])) {
    throw new Error(`preview recipients are ${JSON.stringify(recipients)}`);
  }
  if (condition.Null["ses:Recipients"] !== "false") {
    throw new Error(`preview Null is ${JSON.stringify(condition.Null)}`);
  }
  const roles = template.findResources("AWS::IAM::Role");
  const role = Object.values(roles).find(
    (resource) =>
      (resource.Properties as { RoleName?: string }).RoleName === "SiutindeiMailPreviewRole",
  );
  if (!role) {
    throw new Error("preview role is missing");
  }
  const trust = JSON.stringify(
    (role.Properties as { AssumeRolePolicyDocument: unknown }).AssumeRolePolicyDocument,
  );
  if (!trust.includes(SUBJECT) || trust.includes("StringLike")) {
    throw new Error(`preview trust is ${trust}`);
  }
  const parameters = template.toJSON().Parameters as Record<
    string,
    { NoEcho?: boolean; Default?: string }
  >;
  if (parameters.MailPreviewTo?.NoEcho !== true || parameters.MailPreviewTo?.Default !== "") {
    throw new Error(`MailPreviewTo is ${JSON.stringify(parameters.MailPreviewTo)}`);
  }
  const params = fs.readFileSync(
    path.join(__dirname, "..", "params", "production.json"),
    "utf8",
  );
  if (!params.includes("<FROM_GITHUB_SECRET: CDK_PARAM_MAIL_PREVIEW_TO>")) {
    throw new Error("production.json is missing the preview inbox placeholder");
  }
  console.log("siutindei mail preview role sends only to MailPreviewTo.");
}

try {
  main();
} catch (err) {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
}
