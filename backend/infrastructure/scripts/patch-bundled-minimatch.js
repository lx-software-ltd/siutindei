/**
 * aws-cdk-lib 2.278.0 bundles minimatch 11.0.9 inside its tarball.
 * GHSA-3924-r96c-gp9w covers >=11.0.6 <=11.0.9, and npm overrides do not
 * replace that inBundle copy. Copy the direct minimatch dependency over
 * the bundled tree only when the bundled copy is still below 11.0.10.
 * A CDK release that already bundles a safe minimatch is left as npm
 * installed it, so the lockfile entry Dependabot writes stays accurate.
 *
 * Do not rewrite package-lock.json here. Dependabot commits the lockfile
 * with scripts ignored, and CI `npm ci` runs this hook. A lockfile write
 * fails node-lockfiles. The committed inBundle version is the version
 * this hook leaves installed, so npm audit reads that version.
 */

const fs = require('fs');
const path = require('path');

const MIN_PATCHED_VERSION = '11.0.10';

const source = path.join(__dirname, '..', 'node_modules', 'minimatch');
const target = path.join(
  __dirname,
  '..',
  'node_modules',
  'aws-cdk-lib',
  'node_modules',
  'minimatch',
);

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
  return JSON.parse(fs.readFileSync(path.join(directory, 'package.json'), 'utf8')).version;
}

function patchBundledMinimatch() {
  if (!fs.existsSync(target)) {
    throw new Error(`[patch-bundled-minimatch] target not found at ${target}`);
  }
  const installedVersion = readPackageVersion(target);
  if (versionAtLeast(installedVersion, MIN_PATCHED_VERSION)) {
    console.log(
      `[patch-bundled-minimatch] bundled minimatch ${installedVersion} is already at least ${MIN_PATCHED_VERSION}`,
    );
    return installedVersion;
  }
  if (!fs.existsSync(source)) {
    throw new Error(`[patch-bundled-minimatch] source not found at ${source}`);
  }
  const sourceVersion = readPackageVersion(source);
  if (!versionAtLeast(sourceVersion, MIN_PATCHED_VERSION)) {
    throw new Error(
      `[patch-bundled-minimatch] direct minimatch ${sourceVersion} is below ${MIN_PATCHED_VERSION}`,
    );
  }
  fs.cpSync(source, target, { recursive: true });
  const patchedVersion = readPackageVersion(target);
  console.log(
    `[patch-bundled-minimatch] replaced bundled minimatch ${installedVersion} with ${patchedVersion}`,
  );
  return patchedVersion;
}

module.exports = {
  MIN_PATCHED_VERSION,
  versionAtLeast,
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
