import { describe, expect, it } from 'vitest';

import {
  activityPathsFor,
  activityShortId,
  areaSlugForAreaId,
  englishSlug,
} from '@/lib/activities/activity-paths';
import { buildListing } from '../helpers/listing-fixture';

const STANLEY = '8e20eb5e-f30a-5b98-b60c-6c9b4b4a81e3';

function stanley(id: string, name: string, org: string) {
  return buildListing({
    activity: { id, name, kind: 'class' },
    organization: { name: org },
    location: { areaId: STANLEY },
  });
}

describe('activity paths', () => {
  it('slugs an English name and drops characters that are not letters', () => {
    expect(englishSlug('Slime it! @ Stanley Plaza')).toBe('slime-it-stanley-plaza');
    expect(englishSlug('赤柱公共圖書館')).toBe('');
    expect(
      englishSlug('Early years and schools in Central and Western (ages 1–3, per class)'),
    ).toBe('early-years-and-schools-in-central-and-western-ages-1-3-per-class');
    const long = englishSlug(`${'saturday sailing '.repeat(12)}extra words`);
    expect(long.length).toBeLessThanOrEqual(80);
    expect(long.endsWith('-')).toBe(false);
    expect(areaSlugForAreaId(STANLEY)).toBe('stanley');
  });

  it('keeps a unique name, then adds the organiser, then a short id', () => {
    const alone = activityPathsFor([
      stanley('aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee', 'Saturday sailing', 'Harbour Club'),
    ]);
    expect(alone.get('aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee')?.pathname).toBe(
      '/classes/stanley/saturday-sailing',
    );

    const shared = activityPathsFor([
      stanley('aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee', 'Swimming class', 'Harbour Club'),
      stanley('bbbbbbbb-bbbb-4ccc-8ddd-eeeeeeeeeeee', 'Swimming class', 'Beach School'),
    ]);
    expect(shared.get('aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee')?.activitySlug).toBe(
      'swimming-class-harbour-club',
    );
    expect(shared.get('bbbbbbbb-bbbb-4ccc-8ddd-eeeeeeeeeeee')?.activitySlug).toBe(
      'swimming-class-beach-school',
    );

    const sameOrg = activityPathsFor([
      stanley('aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee', 'Swimming class', 'Harbour Club'),
      stanley('bbbbbbbb-bbbb-4ccc-8ddd-eeeeeeeeeeee', 'Swimming class', 'Harbour Club'),
    ]);
    expect(sameOrg.get('aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee')?.activitySlug).toBe(
      `swimming-class-harbour-club-${activityShortId('aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee')}`,
    );
    expect(new Set([...sameOrg.values()].map((path) => path.pathname)).size).toBe(2);
  });

  it('uses the organiser, then the id, when the name has no English letters', () => {
    const named = activityPathsFor([
      stanley('aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee', '繪畫班', 'Harbour Club'),
    ]);
    expect(named.get('aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee')?.activitySlug).toBe('harbour-club');
  });
});
