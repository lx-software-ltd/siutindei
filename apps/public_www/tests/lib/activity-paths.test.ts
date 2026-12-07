import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import {
  activityPathsFromPayload,
  organiserSlugsFromPayload,
  stickyActivityPaths,
} from '@/lib/activities/activity-path-table';
import {
  activityPathsFor,
  activityShortId,
  areaSlugForAreaId,
  clipOrgSlug,
  clipSlug,
  englishSlug,
  retainedActivityPathnames,
  RESERVED_ORG_SLUGS,
} from '@/lib/activities/activity-paths';
import { homeWizardChoices } from '@/lib/home-wizard/choices';
import { KIND_PAGES } from '@/lib/activities/kind-pages';
import { buildListing } from '../helpers/listing-fixture';
import type { ListingKind } from '@/lib/activities/types';

const STANLEY = '8e20eb5e-f30a-5b98-b60c-6c9b4b4a81e3';
const KENNEDY = '4800fff7-4d9b-54df-b2a6-144788bd4a33';

function listing(
  id: string,
  name: string,
  org: string,
  options: { kind?: ListingKind; orgId?: string; areaId?: string } = {},
) {
  return buildListing({
    activity: { id, name, kind: options.kind ?? 'class' },
    organization: { id: options.orgId ?? `org-${org}`, name: org },
    location: { areaId: options.areaId ?? STANLEY },
  });
}

describe('activity paths', () => {
  it('slugs an English name and cuts an organiser on a word boundary', () => {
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
    expect(areaSlugForAreaId(KENNEDY)).toBe('kennedy-town');
    expect(
      clipOrgSlug(englishSlug('The Hong Kong Federation of Youth Groups Stanley Outdoor Training Camp')),
    ).toBe('the-hong-kong-federation-of-youth-groups');
  });

  it('puts the organiser before the area and the activity', () => {
    const alone = activityPathsFor([
      listing('aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee', 'Saturday sailing', 'Harbour Club'),
    ]);
    expect(alone.get('aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee')?.pathname).toBe(
      '/harbour-club/stanley/saturday-sailing',
    );

    const shared = activityPathsFor([
      listing('aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee', 'Swimming class', 'Harbour Club', { orgId: 'org-harbour' }),
      listing('bbbbbbbb-bbbb-4ccc-8ddd-eeeeeeeeeeee', 'Swimming class', 'Beach School', { orgId: 'org-beach' }),
    ]);
    expect(shared.get('aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee')?.pathname).toBe(
      '/harbour-club/stanley/swimming-class',
    );
    expect(shared.get('bbbbbbbb-bbbb-4ccc-8ddd-eeeeeeeeeeee')?.pathname).toBe(
      '/beach-school/stanley/swimming-class',
    );
  });

  it('drops the organiser words, then adds the kind, then a short id', () => {
    const stripped = activityPathsFor([
      listing('aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee', 'Harbour Club Swimming', 'Harbour Club', { orgId: 'org-harbour' }),
      listing('bbbbbbbb-bbbb-4ccc-8ddd-eeeeeeeeeeee', 'Kayak', 'Harbour Club', { orgId: 'org-harbour' }),
    ]);
    expect(stripped.get('aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee')?.activitySlug).toBe('swimming');
    expect(stripped.get('bbbbbbbb-bbbb-4ccc-8ddd-eeeeeeeeeeee')?.activitySlug).toBe('kayak');

    const kinds = activityPathsFor([
      listing('aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee', 'Sailing', 'Harbour Club', { orgId: 'org-harbour', kind: 'class' }),
      listing('bbbbbbbb-bbbb-4ccc-8ddd-eeeeeeeeeeee', 'Sailing', 'Harbour Club', { orgId: 'org-harbour', kind: 'camp' }),
    ]);
    expect(kinds.get('aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee')?.activitySlug).toBe('sailing');
    expect(kinds.get('bbbbbbbb-bbbb-4ccc-8ddd-eeeeeeeeeeee')?.activitySlug).toBe('sailing-camp');

    const same = activityPathsFor([
      listing('aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee', 'Swimming class', 'Harbour Club', { orgId: 'org-harbour' }),
      listing('bbbbbbbb-bbbb-4ccc-8ddd-eeeeeeeeeeee', 'Swimming class', 'Harbour Club', { orgId: 'org-harbour' }),
    ]);
    expect(same.get('aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee')?.activitySlug).toBe('swimming-class');
    expect(same.get('bbbbbbbb-bbbb-4ccc-8ddd-eeeeeeeeeeee')?.activitySlug).toBe(
      `swimming-class-${activityShortId('bbbbbbbb-bbbb-4ccc-8ddd-eeeeeeeeeeee')}`,
    );
  });

  it('uses the area url when one activity is named for its organiser', () => {
    const beach = activityPathsFor([
      listing('aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee', 'Stanley Main Beach', 'Stanley Main Beach', {
        orgId: 'org-beach',
        kind: 'place',
      }),
    ]);
    expect(beach.get('aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee')).toMatchObject({
      activitySlug: '',
      pathname: '/stanley-main-beach/stanley',
    });

    const park = activityPathsFor([
      listing('aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee', 'Stanley Ma Hang Park (LCSD)', 'Stanley Ma Hang Park', {
        orgId: 'org-park',
        kind: 'place',
      }),
    ]);
    expect(park.get('aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee')?.pathname).toBe(
      '/stanley-ma-hang-park/stanley',
    );

    const opened = activityPathsFor([
      listing('aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee', 'Stanley Main Beach', 'Stanley Main Beach', {
        orgId: 'org-beach',
        kind: 'place',
      }),
      listing('bbbbbbbb-bbbb-4ccc-8ddd-eeeeeeeeeeee', 'Stanley Main Beach Cafe', 'Stanley Main Beach', {
        orgId: 'org-beach',
        kind: 'eat',
      }),
    ]);
    expect(opened.get('aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee')?.pathname).toBe(
      '/stanley-main-beach/stanley/stanley-main-beach',
    );
    expect(opened.get('bbbbbbbb-bbbb-4ccc-8ddd-eeeeeeeeeeee')?.activitySlug).toBe('cafe');

    const kept = activityPathsFor(
      [
        listing('aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee', 'Stanley Main Beach', 'Stanley Main Beach', {
          orgId: 'org-beach',
          kind: 'place',
        }),
        listing('bbbbbbbb-bbbb-4ccc-8ddd-eeeeeeeeeeee', 'Stanley Main Beach Cafe', 'Stanley Main Beach', {
          orgId: 'org-beach',
          kind: 'eat',
        }),
      ],
      beach,
    );
    expect(kept.get('aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee')?.pathname).toBe(
      '/stanley-main-beach/stanley',
    );
    expect(kept.get('bbbbbbbb-bbbb-4ccc-8ddd-eeeeeeeeeeee')?.activitySlug).toBe('cafe');

    const withSibling = activityPathsFor([
      listing('aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee', 'Harbour Club Swimming', 'Harbour Club', { orgId: 'org-harbour' }),
      listing('bbbbbbbb-bbbb-4ccc-8ddd-eeeeeeeeeeee', 'Kayak', 'Harbour Club', { orgId: 'org-harbour' }),
    ]);
    const stayed = activityPathsFor(
      [listing('aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee', 'Harbour Club Swimming', 'Harbour Club', { orgId: 'org-harbour' })],
      withSibling,
    );
    expect(stayed.get('aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee')?.pathname).toBe(
      '/harbour-club/stanley/swimming',
    );
  });

  it('keeps a slug from the previous build and suffixes a new organiser with the same name', () => {
    const first = activityPathsFor([
      listing('aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee', 'Saturday sailing', 'Harbour Club', { orgId: 'org-harbour' }),
    ]);
    const renamed = activityPathsFor(
      [listing('aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee', 'Sunday sailing', 'Harbour Sailing Club', { orgId: 'org-harbour' })],
      first,
      new Map([['org-harbour', 'harbour-club']]),
    );
    expect(renamed.get('aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee')?.pathname).toBe(
      '/harbour-club/stanley/saturday-sailing',
    );

    const clash = activityPathsFor([
      listing('aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee', 'One', 'Harbour Club', {
        orgId: 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee',
      }),
      listing('bbbbbbbb-bbbb-4ccc-8ddd-eeeeeeeeeeee', 'Two', 'Harbour Club', {
        orgId: 'bbbbbbbb-bbbb-4ccc-8ddd-eeeeeeeeeeee',
      }),
    ]);
    expect(clash.get('aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee')?.orgSlug).toBe('harbour-club');
    expect(clash.get('bbbbbbbb-bbbb-4ccc-8ddd-eeeeeeeeeeee')?.orgSlug).toBe(
      `harbour-club-${activityShortId('bbbbbbbb-bbbb-4ccc-8ddd-eeeeeeeeeeee')}`,
    );

    const reserved = activityPathsFor([
      listing('aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee', 'One', 'Classes', {
        orgId: 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee',
      }),
    ]);
    expect(reserved.get('aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee')?.orgSlug).toBe(
      `classes-${activityShortId('aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee')}`,
    );
  });

  it('does not give a departed activity or organiser slug to someone else', () => {
    const sailing = listing(
      'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee',
      'Saturday sailing',
      'Harbour Club',
      { orgId: 'org-harbour' },
    );
    const kayak = listing('bbbbbbbb-bbbb-4ccc-8ddd-eeeeeeeeeeee', 'Kayak', 'Harbour Club', {
      orgId: 'org-harbour',
    });
    const first = activityPathsFor([sailing, kayak]);
    const kayakPath = first.get(kayak.activity.id);
    const replacement = listing('cccccccc-bbbb-4ccc-8ddd-eeeeeeeeeeee', 'Kayak', 'Harbour Club', {
      orgId: 'org-harbour',
    });
    const next = activityPathsFor(
      [sailing, replacement],
      new Map([
        [sailing.activity.id, first.get(sailing.activity.id)!],
        [kayak.activity.id, kayakPath!],
      ]),
      new Map([['org-harbour', 'harbour-club']]),
      new Set([kayak.activity.id]),
    );
    expect(next.get(sailing.activity.id)?.activitySlug).toBe(first.get(sailing.activity.id)?.activitySlug);
    expect(next.get(replacement.activity.id)?.activitySlug).not.toBe('kayak');

    const beachId = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
    const beach = activityPathsFor([
      listing(beachId, 'Stanley Main Beach', 'Stanley Main Beach', {
        orgId: 'org-beach',
        kind: 'place',
      }),
    ]);
    const cafeId = 'bbbbbbbb-bbbb-4ccc-8ddd-eeeeeeeeeeee';
    const cafe = activityPathsFor(
      [listing(cafeId, 'Stanley Main Beach Cafe', 'Stanley Main Beach', { orgId: 'org-beach', kind: 'eat' })],
      beach,
      new Map([['org-beach', 'stanley-main-beach']]),
      new Set([beachId]),
    );
    expect(cafe.get(cafeId)?.pathname).not.toBe('/stanley-main-beach/stanley');

    const returned = activityPathsFor(
      [
        listing(beachId, 'Stanley Main Beach', 'Stanley Main Beach', { orgId: 'org-beach', kind: 'place' }),
        listing(cafeId, 'Stanley Main Beach Cafe', 'Stanley Main Beach', { orgId: 'org-beach', kind: 'eat' }),
      ],
      new Map([
        [beachId, beach.get(beachId)!],
        [cafeId, { ...cafe.get(cafeId)!, activitySlug: '', pathname: '/stanley-main-beach/stanley' }],
      ]),
      new Map([['org-beach', 'stanley-main-beach']]),
      new Set([beachId]),
    );
    expect(returned.get(cafeId)?.pathname).toBe('/stanley-main-beach/stanley');
    expect(returned.get(beachId)?.activitySlug).not.toBe('');

    const taken = activityPathsFor(
      [listing('dddddddd-bbbb-4ccc-8ddd-eeeeeeeeeeee', 'One', 'Harbour Club', { orgId: 'org-new' })],
      undefined,
      new Map([['org-gone', 'harbour-club']]),
    );
    expect(taken.get('dddddddd-bbbb-4ccc-8ddd-eeeeeeeeeeee')?.orgSlug).not.toBe('harbour-club');
  });

  it('does not reuse a three-part path from the previous build', () => {
    const fresh = activityPathsFor(
      [listing('aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee', 'Saturday sailing', 'Harbour Club')],
      new Map([
        ['aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee', {
          kindSlug: 'classes' as const,
          orgSlug: '',
          areaSlug: 'stanley',
          activitySlug: 'old-slug',
          pathname: '/classes/stanley/old-slug',
        }],
      ]),
    );
    expect(fresh.get('aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee')?.pathname).toBe(
      '/harbour-club/stanley/saturday-sailing',
    );
  });

  it('uses a short id when the name has no English letters', () => {
    const named = activityPathsFor([
      listing('aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee', '繪畫班', 'Harbour Club', { orgId: 'org-harbour' }),
    ]);
    expect(named.get('aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee')?.activitySlug).toBe(
      activityShortId('aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee'),
    );
    const org = activityPathsFor([
      listing('aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee', 'Painting', '繪畫社', {
        orgId: 'cccccccc-bbbb-4ccc-8ddd-eeeeeeeeeeee',
      }),
    ]);
    expect(org.get('aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee')?.orgSlug).toBe(
      activityShortId('cccccccc-bbbb-4ccc-8ddd-eeeeeeeeeeee'),
    );
  });

  it('keeps area slugs and organiser slugs away from pages', () => {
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

    const folders = readdirSync(join(process.cwd(), 'src/app/[locale]'), { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && !entry.name.startsWith('['))
      .map((entry) => entry.name);
    expect(folders.filter((folder) => !RESERVED_ORG_SLUGS.has(folder))).toEqual([]);
    for (const slug of KIND_PAGES.map((page) => page.slug)) {
      expect(RESERVED_ORG_SLUGS.has(slug)).toBe(true);
    }
    expect(RESERVED_ORG_SLUGS.has('areas')).toBe(true);
    expect(RESERVED_ORG_SLUGS.has('404')).toBe(true);
    expect(RESERVED_ORG_SLUGS.has('index')).toBe(true);
  });

  it('reads the organiser table and the previous kind table', () => {
    const current = activityPathsFromPayload({
      aaaaaaaa: 'hash',
      activityPages: {
        orgs: ['harbour-club'],
        areas: ['stanley'],
        orgIds: { 'org-harbour': 0 },
        paths: {
          'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee': [0, 0, 'swimming'],
          'bbbbbbbb-bbbb-4ccc-8ddd-eeeeeeeeeeee': [0, 0],
        },
      },
    });
    expect(current.get('aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee')?.pathname).toBe(
      '/harbour-club/stanley/swimming',
    );
    expect(current.get('bbbbbbbb-bbbb-4ccc-8ddd-eeeeeeeeeeee')?.pathname).toBe(
      '/harbour-club/stanley',
    );
    expect(organiserSlugsFromPayload({
      activityPages: {
        orgs: ['harbour-club'],
        orgIds: { 'org-harbour': 0 },
        retainedOrgIds: { 'org-gone': 'gone-club' },
      },
    }).get('org-harbour')).toBe('harbour-club');
    expect(organiserSlugsFromPayload({
      activityPages: { retainedOrgIds: { 'org-gone': 'gone-club' } },
    }).get('org-gone')).toBe('gone-club');
    expect(stickyActivityPaths({
      orgs: ['harbour-club'],
      areas: ['stanley'],
      paths: {},
      retained: { 'cccccccc-bbbb-4ccc-8ddd-eeeeeeeeeeee': '/harbour-club/stanley/kayak' },
    }).get('cccccccc-bbbb-4ccc-8ddd-eeeeeeeeeeee')?.pathname).toBe('/harbour-club/stanley/kayak');
    const previousPaths = activityPathsFor([
      listing('aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee', 'Saturday sailing', 'Harbour Club', { orgId: 'org-harbour' }),
      listing('bbbbbbbb-bbbb-4ccc-8ddd-eeeeeeeeeeee', 'Kayak', 'Harbour Club', { orgId: 'org-harbour' }),
    ]);
    expect(retainedActivityPathnames(
      previousPaths,
      new Set(['aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee']),
    )['bbbbbbbb-bbbb-4ccc-8ddd-eeeeeeeeeeee']).toBe('/harbour-club/stanley/kayak');

    const previous = activityPathsFromPayload({
      kinds: ['classes'],
      areas: ['stanley'],
      paths: { 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee': [0, 0, 'swimming-class'] },
    });
    expect(previous.get('aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee')).toMatchObject({
      orgSlug: '',
      pathname: '/classes/stanley/swimming-class',
    });
  });
});
