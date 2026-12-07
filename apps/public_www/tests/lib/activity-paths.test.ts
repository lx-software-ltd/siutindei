import { describe, expect, it } from 'vitest';

import {
  activityPathsFor,
  activityPathsFromPayload,
  areaSlugForAreaId,
  clipSlug,
  englishSlug,
} from '@/lib/activities/activity-paths';
import { homeWizardChoices } from '@/lib/home-wizard/choices';
import { KIND_PAGES } from '@/lib/activities/kind-pages';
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
    expect(englishSlug("Kid's Club")).toBe('kids-club');
    expect(englishSlug('赤柱公共圖書館')).toBe('');
    expect(
      englishSlug('Early years and schools in Central and Western (ages 1–3, per class)'),
    ).toBe('early-years-and-schools-in-central-and-western-ages-1-3-per-class');
    const long = englishSlug(`${'saturday sailing '.repeat(12)}extra words`);
    expect(long.length).toBeLessThanOrEqual(80);
    expect(long.endsWith('-')).toBe(false);
    expect(clipSlug(`${'word-'.repeat(30)}aaaaaaaa`).length).toBeLessThanOrEqual(80);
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
      'swimming-class',
    );
    expect(shared.get('bbbbbbbb-bbbb-4ccc-8ddd-eeeeeeeeeeee')?.activitySlug).toBe(
      'swimming-class-beach-school',
    );

    const kept = activityPathsFor(
      [stanley('bbbbbbbb-bbbb-4ccc-8ddd-eeeeeeeeeeee', 'Swimming class', 'Beach School')],
      shared,
    );
    expect(kept.get('bbbbbbbb-bbbb-4ccc-8ddd-eeeeeeeeeeee')?.activitySlug).toBe(
      'swimming-class-beach-school',
    );

    const added = activityPathsFor(
      [
        stanley('aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee', 'Swimming class', 'Harbour Club'),
        stanley('bbbbbbbb-bbbb-4ccc-8ddd-eeeeeeeeeeee', 'Swimming class', 'Beach School'),
        stanley('cccccccc-bbbb-4ccc-8ddd-eeeeeeeeeeee', 'Swimming class', 'New School'),
      ],
      shared,
    );
    expect(added.get('aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee')?.activitySlug).toBe('swimming-class');
    expect(added.get('cccccccc-bbbb-4ccc-8ddd-eeeeeeeeeeee')?.activitySlug).toBe(
      'swimming-class-new-school',
    );

    const held = activityPathsFor(
      [
        stanley('bbbbbbbb-bbbb-4ccc-8ddd-eeeeeeeeeeee', 'Swimming class', 'Beach School'),
        stanley('00000000-bbbb-4ccc-8ddd-eeeeeeeeeeee', 'Swimming class', 'New School'),
      ],
      new Map([
        [
          'bbbbbbbb-bbbb-4ccc-8ddd-eeeeeeeeeeee',
          {
            kindSlug: 'classes',
            areaSlug: 'stanley',
            activitySlug: 'swimming-class',
            pathname: '/classes/stanley/swimming-class',
          } as const,
        ],
      ]),
    );
    expect(held.get('bbbbbbbb-bbbb-4ccc-8ddd-eeeeeeeeeeee')?.activitySlug).toBe('swimming-class');
    expect(held.get('00000000-bbbb-4ccc-8ddd-eeeeeeeeeeee')?.activitySlug).toBe(
      'swimming-class-new-school',
    );

    const sameOrg = activityPathsFor([
      stanley('aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee', 'Swimming class', 'Harbour Club'),
      stanley('bbbbbbbb-bbbb-4ccc-8ddd-eeeeeeeeeeee', 'Swimming class', 'Harbour Club'),
    ]);
    expect(sameOrg.get('aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee')?.activitySlug).toBe('swimming-class');
    expect(sameOrg.get('bbbbbbbb-bbbb-4ccc-8ddd-eeeeeeeeeeee')?.activitySlug).toContain(
      'swimming-class-harbour-club',
    );
    expect(new Set([...sameOrg.values()].map((path) => path.pathname)).size).toBe(2);
  });

  it('keeps area slugs away from kind, topic, and reserved words', () => {
    const reserved = new Set([
      'other',
      'free',
      ...KIND_PAGES.map((page) => page.slug),
      ...homeWizardChoices.activityTypes.map((topic) => topic.id),
    ]);
    const slugs = homeWizardChoices.neighbourhoods.map(
      (neighbourhood) => areaSlugForAreaId(neighbourhood.areaId) ?? '',
    );
    expect(slugs.filter((slug) => reserved.has(slug))).toEqual([]);
    expect(new Set(slugs).size).toBe(slugs.length);
  });

  it('reads a path table stored inside the catalogue digest', () => {
    const paths = activityPathsFromPayload({
      aaaaaaaa: 'hash',
      activityPages: {
        kinds: ['classes'],
        areas: ['stanley'],
        paths: { 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee': [0, 0, 'swimming-class'] },
      },
    });
    expect(paths.get('aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee')?.pathname).toBe(
      '/classes/stanley/swimming-class',
    );
  });

  it('uses the organiser, then the id, when the name has no English letters', () => {
    const named = activityPathsFor([
      stanley('aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee', '繪畫班', 'Harbour Club'),
    ]);
    expect(named.get('aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee')?.activitySlug).toBe('harbour-club');
  });
});
