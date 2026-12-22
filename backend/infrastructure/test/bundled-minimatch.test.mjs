import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { assertBundledMinimatch, bundledLockfileVersion } = require(
  '../scripts/assert-bundled-minimatch.js',
);
const { MIN_PATCHED_VERSION, patchBundledMinimatch, versionAtLeast } = require(
  '../scripts/patch-bundled-minimatch.js',
);

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const lockfilePath = path.join(root, 'package-lock.json');

test('postinstall leaves package-lock.json unchanged and keeps both copies patched', () => {
  const before = fs.readFileSync(lockfilePath, 'utf8');
  const patched = patchBundledMinimatch();
  const after = fs.readFileSync(lockfilePath, 'utf8');
  assert.equal(after, before);
  assert.equal(versionAtLeast(patched, MIN_PATCHED_VERSION), true);
  assert.equal(versionAtLeast(bundledLockfileVersion(after), MIN_PATCHED_VERSION), true);
  const checked = assertBundledMinimatch();
  assert.equal(checked.installed, patched);
});
