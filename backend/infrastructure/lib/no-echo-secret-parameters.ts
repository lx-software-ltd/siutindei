import * as cdk from "aws-cdk-lib";
import { IConstruct } from "constructs";

const SECRET_PARAMETER = /secret|password|passphrase|apikey/i;
const WRAPPED = Symbol.for("siutindei.noEchoSecretReferenceParameters");

/**
 * CDK builds nested-stack reference parameters during synthesis, after
 * aspects have walked the tree. W2509 flags a String parameter whose
 * logical id contains secret, password, or passphrase when NoEcho is
 * unset. Those ids are generated (`referenceto…Secret…`) and are not the
 * parameters this stack declares. Wrap setParameter so NoEcho is set when
 * CDK creates the parameter.
 */
export class NoEchoSecretReferenceParameters implements cdk.IAspect {
  public visit(node: IConstruct): void {
    if (!(node instanceof cdk.NestedStack)) {
      return;
    }
    const nested = node as cdk.NestedStack & {
      [WRAPPED]?: boolean;
      setParameter(name: string, value: string): void;
    };
    if (nested[WRAPPED]) {
      return;
    }
    nested[WRAPPED] = true;
    const original = nested.setParameter.bind(nested);
    nested.setParameter = (name: string, value: string): void => {
      original(name, value);
      if (!SECRET_PARAMETER.test(name)) {
        return;
      }
      for (const child of nested.node.children) {
        if (child instanceof cdk.CfnParameter && child.logicalId === name) {
          child.noEcho = true;
        }
      }
    };
  }
}
