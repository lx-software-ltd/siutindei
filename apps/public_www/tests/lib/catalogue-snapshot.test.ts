import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  CATALOGUE_SNAPSHOT_PATH_ENV,
  CATALOGUE_SNAPSHOT_REQUIRED_ENV,
  EXPORT_PLACEHOLDER_ID,
  LANDING_PAGE_MIN_ACTIVITIES,
  cardListing,
  catalogueActivityIds,
  catalogueActivityParams,
  catalogueCategories,
  catalogueTopicParams,
  catalogueListing,
  catalogueKindPages,
  catalogueListings,
  listingsForKindPage,
  catalogueTopicPages,
  clearCatalogueCacheForTests,
  landingTypeIdForListing,
  latestUpdate,
  offeredPilotKindIds,
  offeredTopicIds,
} from '@/lib/activities/catalogue-snapshot';
import { homeWizardChoices, topicsToShow } from '@/lib/home-wizard/choices';
import { buildListing, buildSchedule } from '../helpers/listing-fixture';

interface FixtureRow {
  activity: { id: string; category_id: string; category_root_id?: string; kind?: string };
  organization: { status?: string; updated_at?: string; parent_verified?: boolean };
  [key: string]: unknown;
}

const fixtureRows = (
  JSON.parse(
    readFileSync(join(process.cwd(), 'tests/fixtures/catalogue-snapshot.json'), 'utf8'),
  ) as { items: FixtureRow[] }
).items;
const stagingFixtureSynced = existsSync(
  join(process.cwd(), 'public/fixtures/activity_search_staging.json'),
);

function categoryRows(categoryId: string, count: number): FixtureRow[] {
  const seen = new Set<string>();
  const rows: FixtureRow[] = [];
  for (const row of fixtureRows) {
    if (row.activity.category_id !== categoryId || seen.has(row.activity.id)) {
      continue;
    }
    seen.add(row.activity.id);
    rows.push(structuredClone(row));
    if (rows.length === count) {
      break;
    }
  }
  return rows;
}

function writeSnapshot(items: readonly unknown[], schemaVersion = 1): string {
  const dir = mkdtempSync(join(tmpdir(), 'catalogue-snapshot-'));
  const filePath = join(dir, 'snapshot.json');
  writeFileSync(
    filePath,
    JSON.stringify({ schema_version: schemaVersion, generated_at: '2026-11-13T00:00:00Z', items }),
  );
  return filePath;
}

const [firstCategory, secondCategory] = [
  ...new Set(fixtureRows.map((row) => row.activity.category_id)),
];

describe('catalogue snapshot', () => {
  beforeEach(() => {
    vi.stubEnv('NEXT_PUBLIC_SEARCH_AREA_SCOPE', '');
    vi.stubEnv('NEXT_PUBLIC_STAGING_SEARCH_DATA_ENABLED', 'false');
    vi.stubEnv(CATALOGUE_SNAPSHOT_REQUIRED_ENV, '');
    clearCatalogueCacheForTests();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    clearCatalogueCacheForTests();
  });

  it('orders a camps page by the next session', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-01T00:00:00Z'));
    const later = buildListing({
      activity: { id: 'later', kind: 'camp', name: 'Later camp' },
      schedule: buildSchedule({ scheduleType: 'dated', startsOn: '2026-12-20', endsOn: '2026-12-22' }),
    });
    const sooner = buildListing({
      activity: { id: 'sooner', kind: 'camp', name: 'Sooner camp' },
      schedule: buildSchedule({ scheduleType: 'dated', startsOn: '2026-12-10', endsOn: '2026-12-12' }),
    });

    expect(listingsForKindPage([later, sooner], 'camp').map((listing) => listing.activity.id)).toEqual([
      'sooner',
      'later',
    ]);
  });

  it('reads activities from the snapshot file and exports one page per locale', () => {
    const rows = [
      ...categoryRows(firstCategory, LANDING_PAGE_MIN_ACTIVITIES),
      ...categoryRows(secondCategory, LANDING_PAGE_MIN_ACTIVITIES - 1),
    ];
    vi.stubEnv(CATALOGUE_SNAPSHOT_PATH_ENV, writeSnapshot(rows));

    const ids = catalogueActivityIds();
    expect(new Set(ids)).toEqual(new Set(rows.map((row) => row.activity.id)));
    expect(catalogueActivityParams()).toHaveLength(ids.length * 2);
    expect(catalogueListing(rows[0].activity.id)?.activity.id).toBe(rows[0].activity.id);
    expect(catalogueListing('missing')).toBeNull();
  });

  it('gives a landing page only to activity types with enough activities', () => {
    const rows = [
      ...categoryRows(firstCategory, LANDING_PAGE_MIN_ACTIVITIES),
      ...categoryRows(secondCategory, LANDING_PAGE_MIN_ACTIVITIES - 1),
    ];
    vi.stubEnv(CATALOGUE_SNAPSHOT_PATH_ENV, writeSnapshot(rows));

    const topics = catalogueTopicPages();
    expect(topics.map((category) => category.categoryId)).toEqual([firstCategory]);
    expect(catalogueKindPages().map((category) => category.typeId)).toEqual(['classes']);
    expect(catalogueCategories().map((category) => category.typeId)).toEqual([
      'classes',
      topics[0].typeId,
    ]);
    expect(catalogueTopicParams()).toEqual([
      { locale: 'en', segment: topics[0].typeId },
      { locale: 'zh-HK', segment: topics[0].typeId },
    ]);
  });

  it('gives eat a page and offers it only from three verified places', () => {
    const eatRows = (count: number, verified = true) =>
      categoryRows(firstCategory, count).map((row) => {
        row.activity.kind = 'eat';
        row.organization = { ...row.organization, parent_verified: verified };
        return row;
      });
    vi.stubEnv(CATALOGUE_SNAPSHOT_PATH_ENV, writeSnapshot(eatRows(LANDING_PAGE_MIN_ACTIVITIES - 1)));
    expect(offeredPilotKindIds()).toEqual([]);
    expect(catalogueKindPages().map((page) => page.typeId)).not.toContain('eat');

    clearCatalogueCacheForTests();
    vi.stubEnv(CATALOGUE_SNAPSHOT_PATH_ENV, writeSnapshot(eatRows(LANDING_PAGE_MIN_ACTIVITIES, false)));
    expect(catalogueListings()).toEqual([]);
    expect(offeredPilotKindIds()).toEqual([]);
    expect(catalogueKindPages().map((page) => page.typeId)).not.toContain('eat');

    clearCatalogueCacheForTests();
    vi.stubEnv(CATALOGUE_SNAPSHOT_PATH_ENV, writeSnapshot(eatRows(LANDING_PAGE_MIN_ACTIVITIES)));
    expect(offeredPilotKindIds()).toEqual(['eat']);
    expect(catalogueKindPages().map((page) => page.typeId)).toEqual(['eat']);
  });

  it('drops ended sessions and lists camps by their next start', () => {
    const camps = categoryRows(firstCategory, LANDING_PAGE_MIN_ACTIVITIES + 1);
    const sessions: ReadonlyArray<[string, string]> = [
      ['2099-08-03', '2099-08-07'],
      ['2099-07-06', '2099-07-10'],
      ['2099-07-20', '2099-07-24'],
      ['2020-07-20', '2020-07-24'],
    ];
    camps.forEach((row, index) => {
      row.activity.kind = 'camp';
      const [startsOn, endsOn] = sessions[index];
      row.schedule = { ...(row.schedule as object), starts_on: startsOn, ends_on: endsOn };
    });
    vi.stubEnv(CATALOGUE_SNAPSHOT_PATH_ENV, writeSnapshot(camps));

    expect(catalogueListing(camps[3].activity.id)).toBeNull();
    const [page] = catalogueKindPages();
    expect(page.typeId).toBe('camps');
    expect(page.listings.map((listing) => listing.activity.id)).toEqual([
      camps[1].activity.id,
      camps[2].activity.id,
      camps[0].activity.id,
    ]);
  });

  it('files a leaf under its root topic and keeps places off topic pages', () => {
    const classes = categoryRows(firstCategory, LANDING_PAGE_MIN_ACTIVITIES);
    const places = categoryRows(secondCategory, LANDING_PAGE_MIN_ACTIVITIES);
    for (const row of classes) {
      row.activity.category_root_id = firstCategory;
      row.activity.category_id = 'c1111111-1111-1111-1111-111111119999';
    }
    for (const row of places) {
      row.activity.kind = 'place';
    }
    const rows = [...classes, ...places];
    vi.stubEnv(CATALOGUE_SNAPSHOT_PATH_ENV, writeSnapshot(rows));

    const [topic] = catalogueTopicPages();
    expect(topic.categoryId).toBe(firstCategory);
    expect(topic.listings.map((listing) => listing.activity.kind)).toEqual(
      classes.map(() => 'class'),
    );
    expect(catalogueKindPages().map((page) => [page.typeId, page.listings.length])).toEqual([
      ['classes', LANDING_PAGE_MIN_ACTIVITIES],
      ['places', LANDING_PAGE_MIN_ACTIVITIES],
    ]);

    const place = catalogueListings().find((listing) => listing.activity.kind === 'place');
    const leafClass = catalogueListings().find((listing) => listing.activity.kind === 'class');
    expect(place && landingTypeIdForListing(place)).toBe('places');
    expect(leafClass && landingTypeIdForListing(leafClass)).toBe(topic.typeId);
  });

  it('offers a topic from one class or camp, and every topic without a catalogue', () => {
    const allTopicIds = homeWizardChoices.activityTypes.map((type) => type.id);
    vi.stubEnv(CATALOGUE_SNAPSHOT_PATH_ENV, '');
    expect(offeredTopicIds()).toEqual(allTopicIds);

    clearCatalogueCacheForTests();
    const [sports, water] = ['sports', 'water'].map(
      (id) => homeWizardChoices.activityTypes.find((type) => type.id === id)!,
    );
    const [sportsClass] = categoryRows(firstCategory, 1);
    sportsClass.activity.category_id = sports.categoryId;
    sportsClass.activity.category_root_id = sports.categoryId;
    const [waterPlace] = categoryRows(secondCategory, 1);
    waterPlace.activity.kind = 'place';
    waterPlace.activity.category_id = water.categoryId;
    waterPlace.activity.category_root_id = water.categoryId;
    vi.stubEnv(CATALOGUE_SNAPSHOT_PATH_ENV, writeSnapshot([sportsClass, waterPlace]));

    expect(offeredTopicIds()).toEqual(['sports']);
    expect(catalogueTopicPages()).toEqual([]);
    expect(topicsToShow(offeredTopicIds(), []).map((type) => type.id)).toEqual(['sports']);
    expect(topicsToShow(offeredTopicIds(), ['languages']).map((type) => type.id)).toEqual([
      'sports',
      'languages',
    ]);
  });

  it('drops hidden and permanently closed organisations', () => {
    const rows = categoryRows(firstCategory, 2);
    rows[0].organization.status = 'hidden';
    vi.stubEnv(CATALOGUE_SNAPSHOT_PATH_ENV, writeSnapshot(rows));

    expect(catalogueActivityIds()).toEqual([rows[1].activity.id]);
  });

  it('exports only the placeholder when there is no catalogue', () => {
    vi.stubEnv(CATALOGUE_SNAPSHOT_PATH_ENV, '');

    expect(catalogueListings()).toEqual([]);
    expect(catalogueActivityParams()).toEqual([
      {
        locale: 'en',
        segment: EXPORT_PLACEHOLDER_ID,
        area: EXPORT_PLACEHOLDER_ID,
        activity: EXPORT_PLACEHOLDER_ID,
      },
      {
        locale: 'zh-HK',
        segment: EXPORT_PLACEHOLDER_ID,
        area: EXPORT_PLACEHOLDER_ID,
        activity: EXPORT_PLACEHOLDER_ID,
      },
    ]);
    expect(catalogueTopicParams().map((param) => param.segment)).toEqual([
      EXPORT_PLACEHOLDER_ID,
      EXPORT_PLACEHOLDER_ID,
    ]);
  });

  it('fails the build when the snapshot is required but empty', () => {
    vi.stubEnv(CATALOGUE_SNAPSHOT_PATH_ENV, writeSnapshot([]));
    vi.stubEnv(CATALOGUE_SNAPSHOT_REQUIRED_ENV, 'true');

    expect(() => catalogueListings()).toThrow(/catalogue is empty/);
  });

  it('rejects a snapshot with an unknown schema version', () => {
    vi.stubEnv(CATALOGUE_SNAPSHOT_PATH_ENV, writeSnapshot(categoryRows(firstCategory, 1), 2));

    expect(() => catalogueListings()).toThrow(/Unsupported catalogue snapshot schema 2/);
  });

  it.skipIf(!stagingFixtureSynced)('caps the staging fixture sample when no snapshot is set', () => {
    vi.stubEnv(CATALOGUE_SNAPSHOT_PATH_ENV, '');
    vi.stubEnv('NEXT_PUBLIC_STAGING_SEARCH_DATA_ENABLED', 'true');

    expect(catalogueListings()).toHaveLength(60);
  });

  it('strips descriptions and contacts from card listings', () => {
    vi.stubEnv(CATALOGUE_SNAPSHOT_PATH_ENV, writeSnapshot(categoryRows(firstCategory, 1)));

    const card = cardListing(catalogueListings()[0]);
    expect(card.activity.description).toBeNull();
    expect(card.organization.description).toBeNull();
    expect(card.organization.contact).toBeNull();
    expect(card.organization.mediaUrls.length).toBeLessThanOrEqual(1);
  });

  it('uses the pinned photo when a full listing becomes a card', () => {
    const card = cardListing(
      buildListing({
        activity: { tileMediaUrl: 'https://images.example.com/pool.jpg' },
        organization: {
          mediaUrls: [
            'https://images.example.com/logo.png',
            'https://images.example.com/other.jpg',
            'https://images.example.com/pool.jpg',
          ],
          logoMediaUrl: 'https://images.example.com/logo.png',
        },
      }),
    );
    expect(card.organization.mediaUrls).toEqual(['https://images.example.com/pool.jpg']);
  });

  it('reports the newest organisation update', () => {
    const rows = categoryRows(firstCategory, 2);
    rows[0].organization.updated_at = '2026-10-01T00:00:00Z';
    rows[1].organization.updated_at = '2026-11-02T00:00:00Z';
    vi.stubEnv(CATALOGUE_SNAPSHOT_PATH_ENV, writeSnapshot(rows));

    expect(latestUpdate(catalogueListings())?.toISOString()).toBe('2026-11-02T00:00:00.000Z');
    expect(latestUpdate([])).toBeNull();
  });
});
