/**
 * Dependabot #56 / GHSA-w5hq-g745-h8pq (CVE-2026-41907): uuid < 11.1.1 is vulnerable.
 * Fails when apps/public_www/package-lock.json resolves any uuid below 11.1.1.
 */

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** First patched release for GHSA-w5hq-g745-h8pq. */
export const MIN_UUID_VERSION = '11.1.1';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const defaultLockPath = path.resolve(scriptDir, '../package-lock.json');

/**
 * @param {string} version
 * @returns {[number, number, number]}
 */
function parseSemverTriple(version) {
  const match = /^(\d+)\.(\d+)\.(\d+)/.exec(version.trim());
  if (!match) {
    throw new Error(`Invalid semver: ${version}`);
  }
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

/**
 * @param {string} left
 * @param {string} right
 * @returns {boolean}
 */
export function semverGte(left, right) {
  const a = parseSemverTriple(left);
  const b = parseSemverTriple(right);
  for (let i = 0; i < 3; i += 1) {
    if (a[i] > b[i]) {
      return true;
    }
    if (a[i] < b[i]) {
      return false;
    }
  }
  return true;
}

/**
 * @param {unknown} lock
 * @returns {Array<{ pkgPath: string; version: string }>}
 */
export function collectUuidLockEntries(lock) {
  const packages =
    lock && typeof lock === 'object' && 'packages' in lock
      ? /** @type {Record<string, { version?: string }>} */ (
          lock.packages ?? {}
        )
      : {};

  const entries = [];
  for (const [pkgPath, meta] of Object.entries(packages)) {
    const isUuid =
      pkgPath === 'node_modules/uuid' || pkgPath.endsWith('/node_modules/uuid');
    if (!isUuid) {
      continue;
    }
    const version = meta.version?.trim() ?? '';
    if (!version) {
      continue;
    }
    entries.push({ pkgPath, version });
  }
  return entries.sort((a, b) => a.pkgPath.localeCompare(b.pkgPath));
}

/**
 * @param {unknown} lock
 * @returns {string[]}
 */
export function uuidPatchFailures(lock) {
  const failures = [];
  for (const { pkgPath, version } of collectUuidLockEntries(lock)) {
    if (!semverGte(version, MIN_UUID_VERSION)) {
      failures.push(
        `${pkgPath}: uuid@${version} is below patched minimum ${MIN_UUID_VERSION}`,
      );
    }
  }
  return failures;
}

/**
 * @param {string} [lockPath]
 */
export function assertUuidPatched(lockPath = defaultLockPath) {
  const raw = readFileSync(lockPath, 'utf8');
  const lock = JSON.parse(raw);
  const failures = uuidPatchFailures(lock);
  if (failures.length > 0) {
    const message = failures.map((line) => `- ${line}`).join('\n');
    throw new Error(
      `assert:uuid-patched — vulnerable uuid in package-lock.json:\n${message}`,
    );
  }
  const entries = collectUuidLockEntries(lock);
  return {
    lockPath,
    entries,
    minVersion: MIN_UUID_VERSION,
  };
}

function main() {
  try {
    const result = assertUuidPatched();
    const versions = [
      ...new Set(result.entries.map((entry) => entry.version)),
    ].sort();
    const summary = versions.length > 0 ? versions.join(', ') : '(none)';
    console.log(
      `assert:uuid-patched — ${result.entries.length} lock entry(ies), ` +
        `resolved uuid version(s): ${summary} (>= ${MIN_UUID_VERSION}).`,
    );
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}

const isDirectRun =
  process.argv[1] &&
  path.resolve(fileURLToPath(import.meta.url)) ===
    path.resolve(process.argv[1]);

if (isDirectRun) {
  main();
}
