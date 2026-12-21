import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { bundledLockfileVersion, versionAtLeast, MIN_PATCHED_VERSION } = require(
  '../scripts/patch-bundled-minimatch.js',
);

const LOCK = `{
  "packages": {
    "node_modules/aws-cdk-lib/node_modules/minimatch": {
      "version": "11.0.10",
      "inBundle": true
    },
    "node_modules/minimatch": {
      "version": "11.0.13"
    }
  }
}
`;

test('bundled lockfile version is read without requiring it to match the top-level pin', () => {
  assert.equal(bundledLockfileVersion(LOCK), '11.0.10');
  assert.equal(versionAtLeast('11.0.10', MIN_PATCHED_VERSION), true);
  assert.equal(versionAtLeast('11.0.13', MIN_PATCHED_VERSION), true);
  assert.equal(versionAtLeast('10.2.6', MIN_PATCHED_VERSION), false);
});

test('lockfile read rejects a lockfile without the bundled entry', () => {
  assert.throws(
    () => bundledLockfileVersion('{"packages":{}}'),
    /no aws-cdk-lib bundled minimatch entry/,
  );
});

test('postinstall does not rewrite package-lock.json', () => {
  const script = fs.readFileSync(
    path.join(path.dirname(fileURLToPath(import.meta.url)), '../scripts/patch-bundled-minimatch.js'),
    'utf8',
  );
  assert.equal(script.includes('writeFileSync'), false);
  assert.equal(script.includes('fs.cpSync'), true);
});
