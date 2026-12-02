import { listingAtVenue } from './detail-view';
import { listingVenues } from './group-listings';
import type { ActivityListing } from './types';

/** Activities of one organisation at one location. */
export interface VenueGroup {
  readonly key: string;
  readonly listings: readonly ActivityListing[];
}

export function venueGroupKey(organizationId: string, locationId: string): string {
  return `${organizationId}|${locationId}`;
}

/**
 * Activities that share one location inside one organisation.
 * An activity offered at several locations joins each of those groups,
 * with that location's price and schedule. Group order follows the first
 * activity that belongs to the group.
 */
export function groupListingsByVenue(
  listings: readonly ActivityListing[],
): readonly VenueGroup[] {
  const order: string[] = [];
  const groups = new Map<string, ActivityListing[]>();
  const seen = new Map<string, Set<string>>();

  for (const listing of listings) {
    for (const venue of listingVenues(listing)) {
      const key = venueGroupKey(listing.organization.id, venue.location.id);
      let rows = groups.get(key);
      if (!rows) {
        rows = [];
        order.push(key);
        groups.set(key, rows);
        seen.set(key, new Set());
      }
      const activityIds = seen.get(key);
      if (!activityIds || activityIds.has(listing.activity.id)) {
        continue;
      }
      activityIds.add(listing.activity.id);
      rows.push(listingAtVenue(listing, venue.location.id));
    }
  }

  return order.map((key) => ({
    key,
    listings: groups.get(key) ?? [],
  }));
}

function venueBaseKey(key: string): string {
  const split = key.indexOf('#');
  return split < 0 ? key : key.slice(0, split);
}

/**
 * Keep cards already on screen, and put activities that arrive later
 * in new cards at the end. A venue that arrived together stays one card.
 * Calling this again with the same listings does not add another card.
 */
export function extendVenueGroups(
  existing: readonly VenueGroup[],
  listings: readonly ActivityListing[],
): readonly VenueGroup[] {
  const fresh = groupListingsByVenue(listings);
  const freshByKey = new Map(fresh.map((group) => [group.key, group]));
  const placed = new Set<string>();
  const kept = existing.map((group) => {
    const base = venueBaseKey(group.key);
    const known = new Set(group.listings.map((listing) => listing.activity.id));
    for (const activityId of known) {
      placed.add(`${base}|${activityId}`);
    }
    const source = freshByKey.get(base);
    if (!source) {
      return group;
    }
    const refreshed = source.listings.filter((listing) => known.has(listing.activity.id));
    return refreshed.length === group.listings.length
      ? { key: group.key, listings: refreshed }
      : group;
  });
  const extras: VenueGroup[] = [];
  for (const group of fresh) {
    const newcomers = group.listings.filter(
      (listing) => !placed.has(`${group.key}|${listing.activity.id}`),
    );
    if (newcomers.length === 0) {
      continue;
    }
    const already = existing.some((item) => venueBaseKey(item.key) === group.key);
    extras.push({
      key: already
        ? `${group.key}#${newcomers.map((listing) => listing.activity.id).join(',')}`
        : group.key,
      listings: newcomers,
    });
  }
  return [...kept, ...extras];
}
