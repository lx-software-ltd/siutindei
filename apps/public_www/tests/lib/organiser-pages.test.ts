import { describe, expect, it } from 'vitest';

import { activityPathsFor } from '@/lib/activities/activity-paths';
import {
  activityIsIndexable,
  organiserAreaCanonicalPath,
  organiserAreaIsIndexable,
  organiserCanonicalPath,
  organiserIsIndexable,
  organiserPages,
} from '@/lib/activities/organiser-pages';
import { buildListing } from '../helpers/listing-fixture';

const STANLEY = '8e20eb5e-f30a-5b98-b60c-6c9b4b4a81e3';
const KENNEDY = '4800fff7-4d9b-54df-b2a6-144788bd4a33';

function listing(id: string, name: string, orgId: string, areaId: string) {
  return buildListing({
    activity: { id, name, kind: 'class' },
    organization: { id: orgId, name: 'Harbour Club' },
    location: { areaId },
  });
}

function pagesFor(listings: ReturnType<typeof listing>[]) {
  const paths = activityPathsFor(listings);
  return { paths, pages: organiserPages(listings, paths) };
}

describe('organiser pages', () => {
  it('points a single activity at its own page', () => {
    const one = listing('aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee', 'Saturday sailing', 'org-harbour', STANLEY);
    const { paths, pages } = pagesFor([one]);
    const [page] = pages;
    const pathname = paths.get(one.activity.id)?.pathname ?? '';

    expect(activityIsIndexable(one)).toBe(true);
    expect(organiserIsIndexable(page)).toBe(false);
    expect(organiserCanonicalPath(page, () => pathname)).toBe(pathname);
    expect(organiserAreaIsIndexable(page, page.areas[0])).toBe(false);
    expect(organiserAreaCanonicalPath(page, page.areas[0], () => pathname)).toBe(pathname);
  });

  it('indexes the organiser when it has two activities in an open area', () => {
    const listings = [
      listing('aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee', 'Saturday sailing', 'org-harbour', STANLEY),
      listing('bbbbbbbb-bbbb-4ccc-8ddd-eeeeeeeeeeee', 'Sunday sailing', 'org-harbour', STANLEY),
    ];
    const { pages } = pagesFor(listings);
    const [page] = pages;

    expect(organiserIsIndexable(page)).toBe(true);
    expect(organiserCanonicalPath(page, () => '/activity')).toBe('/harbour-club');
    expect(organiserAreaIsIndexable(page, page.areas[0])).toBe(false);
    expect(organiserAreaCanonicalPath(page, page.areas[0], () => '/activity')).toBe('/harbour-club');
  });

  it('indexes each open area once the organiser is in two areas', () => {
    const listings = [
      listing('aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee', 'Stanley sailing', 'org-harbour', STANLEY),
      listing('bbbbbbbb-bbbb-4ccc-8ddd-eeeeeeeeeeee', 'Kennedy sailing', 'org-harbour', KENNEDY),
    ];
    const { pages } = pagesFor(listings);
    const [page] = pages;
    const stanley = page.areas.find((area) => area.areaSlug === 'stanley');
    const kennedy = page.areas.find((area) => area.areaSlug === 'kennedy-town');

    expect(organiserIsIndexable(page)).toBe(true);
    expect(stanley && organiserAreaIsIndexable(page, stanley)).toBe(true);
    expect(kennedy && organiserAreaIsIndexable(page, kennedy)).toBe(false);
    expect(kennedy && organiserAreaCanonicalPath(page, kennedy, () => '/activity')).toBe(
      '/harbour-club/kennedy-town',
    );
    expect(activityIsIndexable(listings[1])).toBe(false);
  });

  it('keeps a closed organiser noindex even with two activities', () => {
    const listings = [
      listing('aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee', 'One', 'org-harbour', KENNEDY),
      listing('bbbbbbbb-bbbb-4ccc-8ddd-eeeeeeeeeeee', 'Two', 'org-harbour', KENNEDY),
    ];
    const { pages } = pagesFor(listings);

    expect(organiserIsIndexable(pages[0])).toBe(false);
    expect(organiserCanonicalPath(pages[0], () => '/activity')).toBe('/harbour-club');
  });
});
