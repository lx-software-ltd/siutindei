import type { ActivityListing } from '@/lib/activities/types';

import { listingCoordinate } from './coordinates';

/** One organisation at one place. Its activities share the pin. */
export interface MarkerGroup {
  readonly key: string;
  readonly placeKey: string;
  readonly organizationId: string;
  readonly lat: number;
  readonly lng: number;
  readonly ids: readonly string[];
  /** Location of each activity in `ids`, in the same order. */
  readonly locationIds: readonly string[];
  /** Organisation logo drawn in the pin head. Null keeps a plain pin. */
  readonly logoUrl: string | null;
}

/** Brand yellow (`--color-brand-500`). The selected pin uses a heavier outline. */
const MARKER_PIN_SRC = '/images/markers/pin.svg';
const MARKER_PIN_SELECTED_SRC = '/images/markers/pin-selected.svg';

const GROUP_PRECISION = 4;
/** Preferred gap between nearby organisation pins, in pixels. */
const FAN_SPREAD_PX = 12;
/** The whole row of nearby pins stays inside this width, in pixels. */
const MAX_FAN_SPAN_PX = 48;
/** Organisations closer than this still need a gap, even across a grid line. */
const NEAR_METRES = 25;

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
      locationIds: string[];
      logoUrl: string | null;
    }
  >();
  for (const listing of listings) {
    const coordinate = listingCoordinate(listing);
    if (!coordinate) {
      continue;
    }
    const placeKey = placeKeyFor(coordinate.lat, coordinate.lng);
    const key = `${listing.organization.id}|${placeKey}`;
    const logoUrl = listing.organization.logoMediaUrl || null;
    const group = groups.get(key);
    if (group) {
      if (!group.logoUrl && logoUrl) {
        group.logoUrl = logoUrl;
      }
      if (!group.ids.includes(listing.activity.id)) {
        group.ids.push(listing.activity.id);
        group.locationIds.push(listing.location.id);
      }
      continue;
    }
    groups.set(key, {
      placeKey,
      organizationId: listing.organization.id,
      lat: coordinate.lat,
      lng: coordinate.lng,
      ids: [listing.activity.id],
      locationIds: [listing.location.id],
      logoUrl,
    });
  }
  return [...groups].map(([key, group]) => ({
    key,
    placeKey: group.placeKey,
    organizationId: group.organizationId,
    lat: group.lat,
    lng: group.lng,
    ids: group.ids,
    locationIds: group.locationIds,
    logoUrl: group.logoUrl,
  }));
}

/** Brand-yellow pin artwork. The organisation logo is drawn on top of the head. */
export function markerIconSrc(isSelected: boolean): string {
  return isSelected ? MARKER_PIN_SELECTED_SRC : MARKER_PIN_SRC;
}

/** Tapping a shared pin again moves to the next activity of that organisation. */
export function nextIdInGroup(group: MarkerGroup, selectedId: string | null): string {
  const index = selectedId ? group.ids.indexOf(selectedId) : -1;
  return group.ids[(index + 1) % group.ids.length];
}

/** Screen offset so nearby organisation pins do not cover each other. */
export function fanShiftPx(index: number, count: number): number {
  if (count <= 1) {
    return 0;
  }
  const spread = Math.min(FAN_SPREAD_PX, MAX_FAN_SPAN_PX / (count - 1));
  return (index - (count - 1) / 2) * spread;
}

function metresApart(
  left: Pick<MarkerGroup, 'lat' | 'lng'>,
  right: Pick<MarkerGroup, 'lat' | 'lng'>,
): number {
  const meanLat = ((left.lat + right.lat) / 2) * (Math.PI / 180);
  const north = (left.lat - right.lat) * 111_320;
  const east = (left.lng - right.lng) * 111_320 * Math.cos(meanLat);
  return Math.hypot(north, east);
}

/**
 * Nearby pins, including ones that fall on either side of a coordinate
 * grid line, spread in organisation-id order. The order does not follow
 * the result list, and the row stays within a short span of the place.
 */
export function fanShifts(groups: readonly MarkerGroup[]): ReadonlyMap<string, number> {
  const parent = groups.map((_, index) => index);
  function find(index: number): number {
    let root = index;
    while (parent[root] !== root) {
      root = parent[root];
    }
    return root;
  }
  for (let left = 0; left < groups.length; left += 1) {
    for (let right = left + 1; right < groups.length; right += 1) {
      if (metresApart(groups[left], groups[right]) > NEAR_METRES) {
        continue;
      }
      parent[find(right)] = find(left);
    }
  }
  const clusters = new Map<number, number[]>();
  groups.forEach((_, index) => {
    const root = find(index);
    const members = clusters.get(root) ?? [];
    members.push(index);
    clusters.set(root, members);
  });
  const shifts = new Map<string, number>();
  for (const indexes of clusters.values()) {
    const ordered = [...indexes].sort((left, right) =>
      groups[left].organizationId.localeCompare(groups[right].organizationId),
    );
    ordered.forEach((groupIndex, position) => {
      shifts.set(groups[groupIndex].key, fanShiftPx(position, ordered.length));
    });
  }
  return shifts;
}
