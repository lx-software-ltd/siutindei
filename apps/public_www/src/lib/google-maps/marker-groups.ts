import type { ActivityListing } from '@/lib/activities/types';
import { iconSrcForListing } from '@/lib/home-wizard/choice-icons';

import { listingCoordinate } from './coordinates';

/** One organisation at one place. Its activities share the pin. */
export interface MarkerGroup {
  readonly key: string;
  readonly placeKey: string;
  readonly organizationId: string;
  readonly lat: number;
  readonly lng: number;
  readonly ids: readonly string[];
  /** The pin icon of the first activity at the place. */
  readonly iconSrc: string;
}

const GROUP_PRECISION = 4;
/** Horizontal gap between organisation pins that share a place, in pixels. */
const FAN_SPREAD_PX = 18;

export function placeKeyFor(lat: number, lng: number): string {
  return `${lat.toFixed(GROUP_PRECISION)},${lng.toFixed(GROUP_PRECISION)}`;
}

/**
 * Pins mark organisations, not activities. Activities of one organisation
 * within about ten metres share a pin. A different organisation at that
 * place gets its own pin.
 */
export function groupMarkers(listings: readonly ActivityListing[]): readonly MarkerGroup[] {
  const groups = new Map<
    string,
    {
      placeKey: string;
      organizationId: string;
      lat: number;
      lng: number;
      ids: string[];
      iconSrc: string;
    }
  >();
  for (const listing of listings) {
    const coordinate = listingCoordinate(listing);
    if (!coordinate) {
      continue;
    }
    const placeKey = placeKeyFor(coordinate.lat, coordinate.lng);
    const key = `${listing.organization.id}|${placeKey}`;
    const group = groups.get(key);
    if (group) {
      if (!group.ids.includes(listing.activity.id)) {
        group.ids.push(listing.activity.id);
      }
      continue;
    }
    groups.set(key, {
      placeKey,
      organizationId: listing.organization.id,
      lat: coordinate.lat,
      lng: coordinate.lng,
      ids: [listing.activity.id],
      iconSrc: iconSrcForListing(listing.activity),
    });
  }
  return [...groups].map(([key, group]) => ({ key, ...group }));
}

export function markerIconSrc(group: MarkerGroup, isSelected: boolean): string {
  const suffix = isSelected ? '-selected' : '';
  return group.iconSrc
    .replace('/images/categories/', '/images/markers/')
    .replace(/\.svg$/, `${suffix}.svg`);
}

/** Tapping a shared pin again moves to the next activity of that organisation. */
export function nextIdInGroup(group: MarkerGroup, selectedId: string | null): string {
  const index = selectedId ? group.ids.indexOf(selectedId) : -1;
  return group.ids[(index + 1) % group.ids.length];
}

/** Screen offset so organisation pins at one place do not cover each other. */
export function fanShiftPx(index: number, count: number): number {
  if (count <= 1) {
    return 0;
  }
  return (index - (count - 1) / 2) * FAN_SPREAD_PX;
}
