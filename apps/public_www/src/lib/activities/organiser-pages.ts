import {
  areaSlugForAreaId,
  neighbourhoodForAreaSlug,
  type ActivityPath,
} from './activity-paths';
import { isOpenNeighbourhood } from './open-areas';
import type { ActivityListing } from './types';

export interface OrganiserAreaPage {
  readonly areaSlug: string;
  readonly listings: readonly ActivityListing[];
  /** Set when `/{org}/{area}/` is the activity page, not a list. */
  readonly collapsedActivityId: string | null;
}

export interface OrganiserPage {
  readonly orgId: string;
  readonly orgSlug: string;
  readonly listings: readonly ActivityListing[];
  readonly areas: readonly OrganiserAreaPage[];
}

function neighbourhoodOf(listing: ActivityListing) {
  const slug = areaSlugForAreaId(listing.location.areaId);
  return slug ? neighbourhoodForAreaSlug(slug) : null;
}

/** An activity page is indexed in every known neighbourhood, not only the open ones. */
export function activityIsIndexable(listing: ActivityListing): boolean {
  return neighbourhoodOf(listing) !== null;
}

function listingInOpenArea(listing: ActivityListing): boolean {
  const neighbourhood = neighbourhoodOf(listing);
  return neighbourhood !== null && isOpenNeighbourhood(neighbourhood.id);
}

/**
 * The organiser page is indexed when it lists two or more activities and
 * at least one is in an open area. One activity points its canonical at
 * that activity. Closed areas stay noindex.
 */
export function organiserIsIndexable(page: OrganiserPage): boolean {
  return page.listings.length >= 2 && page.listings.some(listingInOpenArea);
}

export function organiserCanonicalPath(
  page: OrganiserPage,
  pathnameOf: (activityId: string) => string,
): string {
  if (page.listings.length === 1) {
    return pathnameOf(page.listings[0].activity.id);
  }
  return `/${page.orgSlug}`;
}

/**
 * An organiser-in-area list is indexed when the organiser is in two or
 * more areas and this area is open. One area repeats the organiser page.
 */
export function organiserAreaIsIndexable(page: OrganiserPage, area: OrganiserAreaPage): boolean {
  if (area.collapsedActivityId) {
    const collapsed = area.listings.find((listing) => listing.activity.id === area.collapsedActivityId);
    return collapsed ? activityIsIndexable(collapsed) : false;
  }
  if (page.areas.length < 2) {
    return false;
  }
  const neighbourhood = neighbourhoodForAreaSlug(area.areaSlug);
  return neighbourhood !== null && isOpenNeighbourhood(neighbourhood.id);
}

export function organiserAreaCanonicalPath(
  page: OrganiserPage,
  area: OrganiserAreaPage,
  pathnameOf: (activityId: string) => string,
): string {
  const self = `/${page.orgSlug}/${area.areaSlug}`;
  if (area.collapsedActivityId || organiserAreaIsIndexable(page, area) || page.areas.length >= 2) {
    return self;
  }
  if (page.listings.length === 1) {
    return pathnameOf(page.listings[0].activity.id);
  }
  return `/${page.orgSlug}`;
}

/** One page per organiser slug, with one entry per area it uses. */
export function organiserPages(
  listings: readonly ActivityListing[],
  paths: ReadonlyMap<string, ActivityPath>,
): readonly OrganiserPage[] {
  const byOrg = new Map<string, {
    orgId: string;
    listings: ActivityListing[];
    areas: Map<string, ActivityListing[]>;
  }>();
  for (const listing of listings) {
    const path = paths.get(listing.activity.id);
    if (!path?.orgSlug) {
      continue;
    }
    const org = byOrg.get(path.orgSlug) ?? {
      orgId: listing.organization.id,
      listings: [],
      areas: new Map<string, ActivityListing[]>(),
    };
    org.listings.push(listing);
    const areaListings = org.areas.get(path.areaSlug) ?? [];
    areaListings.push(listing);
    org.areas.set(path.areaSlug, areaListings);
    byOrg.set(path.orgSlug, org);
  }
  return [...byOrg.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([orgSlug, org]) => ({
      orgId: org.orgId,
      orgSlug,
      listings: org.listings,
      areas: [...org.areas.entries()]
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([areaSlug, areaListings]) => ({
          areaSlug,
          listings: areaListings,
          collapsedActivityId: areaListings.find(
            (listing) => paths.get(listing.activity.id)?.activitySlug === '',
          )?.activity.id ?? null,
        })),
    }));
}
