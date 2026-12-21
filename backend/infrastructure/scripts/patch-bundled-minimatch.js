/**
 * Replaces aws-cdk-lib's bundled minimatch when that copy is still below
 * 11.0.1 (GHSA-g3hv-75wg-m249). aws-cdk-lib shipped the vulnerable 10.2.6
 * file inside its tarball, where npm overrides do not reach.
 *
 * Do not rewrite package-lock.json from this script. Dependabot commits
 * the lockfile with scripts ignored, then CI runs `npm ci`, which runs
 * this hook. A lockfile write shows up as a dirty tree and fails
 * node-lockfiles. Copy the direct dependency over the bundled tree only
 * when that direct dependency is newer. A CDK release that already
 * bundles a newer patched minimatch is left as npm installed it. Drop
 * the hook when every supported aws-cdk-lib
 * tarball bundles minimatch 11 (aws/aws-cdk#39595).
 */

const fs = require('fs');
const path = require('path');

const MIN_PATCHED_VERSION = '11.0.1';

const source = path.join(__dirname, '..', 'node_modules', 'minimatch');
const target = path.join(
  __dirname,
  '..',
  'node_modules',
  'aws-cdk-lib',
  'node_modules',
  'minimatch',
);
const lockfilePath = path.join(__dirname, '..', 'package-lock.json');
const BUNDLED_LOCK_KEY = '"node_modules/aws-cdk-lib/node_modules/minimatch"';

function versionAtLeast(version, min) {
  const a = String(version)
    .split('.')
    .map((part) => Number.parseInt(part, 10) || 0);
  const b = String(min)
    .split('.')
    .map((part) => Number.parseInt(part, 10) || 0);
  const len = Math.max(a.length, b.length);
  for (let i = 0; i < len; i += 1) {
    const av = a[i] || 0;
    const bv = b[i] || 0;
    if (av > bv) {
      return true;
    }
    if (av < bv) {
      return false;
    }
  }
  return true;
}

function readPackageVersion(directory) {
  const pkgPath = path.join(directory, 'package.json');
  return JSON.parse(fs.readFileSync(pkgPath, 'utf8')).version;
}

function bundledLockBlock(lockText) {
  const start = lockText.indexOf(BUNDLED_LOCK_KEY);
  if (start < 0) {
    throw new Error(
      '[patch-bundled-minimatch] package-lock.json has no aws-cdk-lib bundled minimatch entry',
    );
  }
  const boundary = lockText.indexOf(
    '\n    "node_modules/',
    start + BUNDLED_LOCK_KEY.length,
  );
  const end = boundary === -1 ? lockText.length : boundary;
  return { start, end, block: lockText.slice(start, end) };
}

function bundledLockfileVersion(lockText) {
  const { block } = bundledLockBlock(lockText);
  const match = block.match(/"version":\s*"([^"]+)"/);
  if (!match) {
    throw new Error(
      '[patch-bundled-minimatch] bundled minimatch lock entry has no version',
    );
  }
  return match[1];
}

function patchBundledMinimatch() {
  if (!fs.existsSync(target)) {
    throw new Error(`[patch-bundled-minimatch] target not found at ${target}`);
  }

  const installedVersion = readPackageVersion(target);
  if (!fs.existsSync(source)) {
    if (versionAtLeast(installedVersion, MIN_PATCHED_VERSION)) {
      console.log(
        `[patch-bundled-minimatch] bundled minimatch ${installedVersion} is already patched`,
      );
      return installedVersion;
    }
    throw new Error(`[patch-bundled-minimatch] source not found at ${source}`);
  }

  const sourceVersion = readPackageVersion(source);
  if (!versionAtLeast(sourceVersion, MIN_PATCHED_VERSION)) {
    throw new Error(
      `[patch-bundled-minimatch] direct minimatch ${sourceVersion} is below ${MIN_PATCHED_VERSION} (GHSA-g3hv-75wg-m249)`,
    );
  }
  // A newer bundled copy (a CDK bump) stays. Copying the older direct pin
  // over it and recording that pin is what dirtied package-lock.json.
  if (versionAtLeast(installedVersion, sourceVersion)) {
    console.log(
      `[patch-bundled-minimatch] bundled minimatch ${installedVersion} is at least ${sourceVersion}`,
    );
    return installedVersion;
  }

  fs.cpSync(source, target, { recursive: true });
  const patchedVersion = readPackageVersion(target);
  if (!versionAtLeast(patchedVersion, MIN_PATCHED_VERSION)) {
    throw new Error(
      `[patch-bundled-minimatch] patched minimatch ${patchedVersion} is below ${MIN_PATCHED_VERSION} (GHSA-g3hv-75wg-m249)`,
    );
  }

  console.log(
    `[patch-bundled-minimatch] replaced bundled minimatch ${installedVersion} with ${patchedVersion}`,
  );
  return patchedVersion;
}

module.exports = {
  MIN_PATCHED_VERSION,
  BUNDLED_LOCK_KEY,
  source,
  target,
  lockfilePath,
  versionAtLeast,
  bundledLockfileVersion,
  patchBundledMinimatch,
};

if (require.main === module) {
  try {
    patchBundledMinimatch();
  } catch (err) {
    console.error(err.message);
    process.exit(1);
  }
}
