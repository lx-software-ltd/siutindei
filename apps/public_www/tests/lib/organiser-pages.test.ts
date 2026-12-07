import { describe, expect, it } from 'vitest';

import { getContent } from '@/content';
import { activityPathsFor, pathFor } from '@/lib/activities/activity-paths';
import { organiserBrowseGroups } from '@/lib/activities/landing-page-data';
import {
  activityIsIndexable,
  organiserAreaCanonicalPath,
  organiserAreaIsIndexable,
  organiserCanonicalPath,
  organiserIsIndexable,
  organiserPages,
  type OrganiserPage,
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
    expect(activityIsIndexable(listings[1])).toBe(true);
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

  it('indexes a collapsed area from the collapsed activity, not the first sibling', () => {
    const closed = buildListing({
      activity: { id: 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee', name: 'Indoor', kind: 'class' },
      organization: { id: 'org-harbour', name: 'Harbour Club' },
      location: { areaId: 'a1111111-1111-1111-1111-111111111102' },
    });
    const open = listing('bbbbbbbb-bbbb-4ccc-8ddd-eeeeeeeeeeee', 'Harbour Club Swimming', 'org-harbour', STANLEY);
    const page: OrganiserPage = {
      orgId: 'org-harbour',
      orgSlug: 'harbour-club',
      listings: [closed, open],
      areas: [{
        areaSlug: 'stanley',
        listings: [closed, open],
        collapsedActivityId: open.activity.id,
      }],
    };

    expect(activityIsIndexable(closed)).toBe(false);
    expect(organiserAreaIsIndexable(page, page.areas[0])).toBe(true);
  });

  it('sends a collapsed area with several listings to search', () => {
    const sailing = listing('aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee', 'Harbour Club Sailing', 'org-harbour', STANLEY);
    const sunday = listing('bbbbbbbb-bbbb-4ccc-8ddd-eeeeeeeeeeee', 'Sunday sailing', 'org-harbour', STANLEY);
    const kennedy = listing('cccccccc-bbbb-4ccc-8ddd-eeeeeeeeeeee', 'Kennedy sailing', 'org-harbour', KENNEDY);
    const path = (id: string, area: string, activity: string) =>
      pathFor('classes', 'harbour-club', area, activity);
    const groups = organiserBrowseGroups(
      'en',
      getContent('en').activitiesPage,
      [sailing, sunday, kennedy],
      'org-harbour',
      'harbour-club',
      (id) => {
        if (id === sailing.activity.id) return path(id, 'stanley', '');
        if (id === sunday.activity.id) return path(id, 'stanley', 'sunday');
        return path(id, 'kennedy-town', 'kennedy');
      },
    );
    const areas = groups.find((group) => group.id === 'areas');
    const stanley = areas?.links.find((link) => link.typeId === 'stanley');

    expect(stanley?.count).toBe(2);
    expect(stanley?.href).toContain('/en/search/');
    expect(stanley?.href).toContain('org=org-harbour');
    expect(stanley?.href).not.toContain('/harbour-club/stanley');
  });
});
