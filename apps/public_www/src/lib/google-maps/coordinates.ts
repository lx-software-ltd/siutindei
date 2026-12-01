import type { ActivityListing } from '@/lib/activities/types';

export interface MapCoordinate {
  readonly lat: number;
  readonly lng: number;
}

/** The rectangle currently drawn by the map. */
export interface MapBounds {
  readonly north: number;
  readonly south: number;
  readonly east: number;
  readonly west: number;
}

export const HONG_KONG_CENTER: MapCoordinate = {
  lat: 22.3193,
  lng: 114.1694,
};

export function listingCoordinate(
  listing: ActivityListing,
): MapCoordinate | null {
  const { lat, lng } = listing.location;
  if (lat === null || lng === null) {
    return null;
  }
  return { lat, lng };
}

export function listingsWithCoordinates(
  listings: readonly ActivityListing[],
): readonly ActivityListing[] {
  return listings.filter((listing) => listingCoordinate(listing) !== null);
}

/** True when the pin sits inside the map rectangle, including the edges. */
export function coordinateInBounds(
  coordinate: MapCoordinate,
  bounds: MapBounds,
): boolean {
  const latInside =
    coordinate.lat <= bounds.north && coordinate.lat >= bounds.south;
  if (bounds.east >= bounds.west) {
    return (
      latInside && coordinate.lng <= bounds.east && coordinate.lng >= bounds.west
    );
  }
  return latInside && (coordinate.lng >= bounds.west || coordinate.lng <= bounds.east);
}

function boundsForCoordinates(
  coordinates: readonly MapCoordinate[],
): { readonly north: number; readonly south: number; readonly east: number; readonly west: number } | null {
  if (coordinates.length === 0) {
    return null;
  }

  let north = coordinates[0].lat;
  let south = coordinates[0].lat;
  let east = coordinates[0].lng;
  let west = coordinates[0].lng;

  for (const point of coordinates.slice(1)) {
    north = Math.max(north, point.lat);
    south = Math.min(south, point.lat);
    east = Math.max(east, point.lng);
    west = Math.min(west, point.lng);
  }

  return { north, south, east, west };
}

export function centerForCoordinates(
  coordinates: readonly MapCoordinate[],
): MapCoordinate {
  const bounds = boundsForCoordinates(coordinates);
  if (!bounds) {
    return HONG_KONG_CENTER;
  }

  return {
    lat: (bounds.north + bounds.south) / 2,
    lng: (bounds.east + bounds.west) / 2,
  };
}
