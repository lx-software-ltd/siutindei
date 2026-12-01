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
