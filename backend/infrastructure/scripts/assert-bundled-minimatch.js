/**
 * After npm ci, the minimatch copy inside aws-cdk-lib and the lockfile
 * entry npm audit reads must both be outside GHSA-3924-r96c-gp9w
 * (>=11.0.6 <=11.0.9). Dependabot's lockfile update can move the direct
 * minimatch pin without rewriting the inBundle entry, so the two versions
 * are not required to match. Each one must still be at least 11.0.10.
 */

const fs = require('fs');
const path = require('path');
const { MIN_PATCHED_VERSION, versionAtLeast } = require('./patch-bundled-minimatch');

const root = path.join(__dirname, '..');
const installedPath = path.join(
  root,
  'node_modules',
  'aws-cdk-lib',
  'node_modules',
  'minimatch',
  'package.json',
);
const lockfilePath = path.join(root, 'package-lock.json');
const BUNDLED_LOCK_KEY = '"node_modules/aws-cdk-lib/node_modules/minimatch"';

function bundledLockfileVersion(lockText) {
  const start = lockText.indexOf(BUNDLED_LOCK_KEY);
  if (start < 0) {
    throw new Error(
      '[assert-bundled-minimatch] package-lock.json has no aws-cdk-lib bundled minimatch entry',
    );
  }
  const boundary = lockText.indexOf(
    '\n    "node_modules/',
    start + BUNDLED_LOCK_KEY.length,
  );
  const block = lockText.slice(start, boundary === -1 ? lockText.length : boundary);
  const match = block.match(/"version":\s*"([^"]+)"/);
  if (!match) {
    throw new Error(
      '[assert-bundled-minimatch] bundled minimatch lock entry has no version',
    );
  }
  return match[1];
}

function assertBundledMinimatch() {
  if (!fs.existsSync(installedPath)) {
    throw new Error(`[assert-bundled-minimatch] missing ${installedPath}`);
  }
  const installed = JSON.parse(fs.readFileSync(installedPath, 'utf8')).version;
  const locked = bundledLockfileVersion(fs.readFileSync(lockfilePath, 'utf8'));
  if (!versionAtLeast(installed, MIN_PATCHED_VERSION)) {
    throw new Error(
      `[assert-bundled-minimatch] installed minimatch ${installed} is below ${MIN_PATCHED_VERSION}`,
    );
  }
  if (!versionAtLeast(locked, MIN_PATCHED_VERSION)) {
    throw new Error(
      `[assert-bundled-minimatch] lockfile minimatch ${locked} is below ${MIN_PATCHED_VERSION}`,
    );
  }
  return { installed, locked };
}

module.exports = {
  bundledLockfileVersion,
  assertBundledMinimatch,
};

if (require.main === module) {
  try {
    const { installed, locked } = assertBundledMinimatch();
    console.log(
      `[assert-bundled-minimatch] installed ${installed}, lockfile ${locked} (>= ${MIN_PATCHED_VERSION})`,
    );
  } catch (err) {
    console.error(err.message);
    process.exit(1);
  }
}
