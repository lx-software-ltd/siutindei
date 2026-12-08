import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, describe, expect, it, vi } from 'vitest';

import { activityPathFor, clearCatalogueCacheForTests } from '@/lib/activities/catalogue-snapshot';
import { SNAPSHOT_FIXTURE } from '../helpers/catalogue-fixture';

/** Same activity `scripts/lighthouse-runtime-config.mjs` pins. */
const ACTIVITY_ID = '81622378-60bf-506b-b132-9b71f0fa4913';

describe('previous activity paths', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    clearCatalogueCacheForTests();
  });

  it('keeps the published slug when the snapshot renames the activity', () => {
    vi.stubEnv('PUBLIC_WWW_CATALOGUE_SNAPSHOT_PATH', SNAPSHOT_FIXTURE);
    vi.stubEnv('PUBLIC_WWW_PREVIOUS_ACTIVITY_PATHS', '');
    clearCatalogueCacheForTests();
    const published = activityPathFor(ACTIVITY_ID)?.pathname ?? '';

    const snapshot = JSON.parse(readFileSync(SNAPSHOT_FIXTURE, 'utf8')) as {
      items: Array<{ activity: { id: string; name: string } }>;
    };
    const activity = snapshot.items.find((item) => item.activity.id === ACTIVITY_ID);
    expect(activity).toBeTruthy();
    if (activity) {
      activity.activity.name = 'Renamed class';
    }
    const directory = mkdtempSync(join(tmpdir(), 'catalogue-'));
    const renamed = join(directory, 'catalogue-snapshot.json');
    writeFileSync(renamed, JSON.stringify(snapshot));
    vi.stubEnv('PUBLIC_WWW_CATALOGUE_SNAPSHOT_PATH', renamed);
    vi.stubEnv('PUBLIC_WWW_PREVIOUS_ACTIVITY_PATHS', `${SNAPSHOT_FIXTURE}.activity-pages.json`);
    clearCatalogueCacheForTests();

    expect(published).toContain('/kennedy-town/');
    expect(activityPathFor(ACTIVITY_ID)?.pathname).toBe(published);
  });
});
