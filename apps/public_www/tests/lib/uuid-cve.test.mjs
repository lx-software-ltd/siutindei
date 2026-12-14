import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import {
  MIN_UUID_VERSION,
  assertUuidPatched,
  collectUuidLockEntries,
  semverGte,
  uuidPatchFailures,
} from '../../scripts/assert-uuid-patched.mjs';

const packageRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../..',
);

describe('uuid CVE-2026-41907 / GHSA-w5hq-g745-h8pq (Dependabot #56)', () => {
  it('pins uuid override to ^14.x in package.json', () => {
    const pkg = JSON.parse(
      readFileSync(path.join(packageRoot, 'package.json'), 'utf8'),
    );
    expect(pkg.overrides?.uuid).toBe('^14.0.3');
    expect(pkg.overrides?.['@lhci/cli']?.uuid).toBe('^14.0.0');
  });

  it('locks every uuid install to >= 11.1.1', () => {
    assertUuidPatched(path.join(packageRoot, 'package-lock.json'));
  });

  it('reports every resolved uuid entry in the lockfile', () => {
    const lock = JSON.parse(
      readFileSync(path.join(packageRoot, 'package-lock.json'), 'utf8'),
    );
    const entries = collectUuidLockEntries(lock);
    expect(entries.length).toBeGreaterThan(0);
    for (const { version } of entries) {
      expect(semverGte(version, MIN_UUID_VERSION)).toBe(true);
    }
    expect([...new Set(entries.map((entry) => entry.version))]).toEqual([
      '14.0.3',
    ]);
  });

  it('fails when a lock entry drops below the patched floor', () => {
    const failures = uuidPatchFailures({
      packages: {
        'node_modules/uuid': { version: '11.1.0' },
        'node_modules/foo/node_modules/uuid': { version: '14.0.3' },
      },
    });
    expect(failures).toEqual([
      'node_modules/uuid: uuid@11.1.0 is below patched minimum 11.1.1',
    ]);
  });
});
