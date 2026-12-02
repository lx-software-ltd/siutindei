'use client';

import { useEffect, useId, useRef } from 'react';

import type { Locale } from '@/content/locales';
import {
  centerForCoordinates,
  HONG_KONG_CENTER,
  listingCoordinate,
  listingsWithCoordinates,
  type MapBounds,
} from '@/lib/google-maps/coordinates';
import { loadGoogleMapsScript } from '@/lib/google-maps/load-script';
import { getGoogleMapsConfig } from '@/lib/google-maps/config';
import {
  fanShifts,
  groupMarkers,
  nextIdInGroup,
  type MarkerGroup,
} from '@/lib/google-maps/marker-groups';
import {
  createOrganizationPin,
  type OrganizationPin,
} from '@/lib/google-maps/organization-pin';
import { listingOrgName, listingTitle } from '@/lib/activities/listing-utils';
import type { ActivityListing } from '@/lib/activities/types';
import { formatTemplate } from '@/lib/format-template';

interface ActivityGoogleMapProps {
  readonly locale: Locale;
  readonly listings: readonly ActivityListing[];
  readonly selectedId: string | null;
  /** Organisation under the pointer. Repaints its pin and does not move the map. */
  readonly highlightedId?: string | null;
  readonly onSelect: (activityId: string, locationId?: string) => void;
  /** The rectangle on screen after the map settles from a pan, zoom, or fit. */
  readonly onBoundsChange?: (bounds: MapBounds) => void;
  /** When false, new pins keep the camera where the person left it. */
  readonly frameResults?: boolean;
  readonly className?: string;
  readonly ariaLabel: string;
  /**
   * Title when one pin holds several activities. `{name}` is the
   * organisation and `{count}` is how many activities share the pin.
   */
  readonly manyActivitiesLabel?: string;
  /**
   * A media query for layouts where the map fills a page that does not
   * scroll. One finger moves the map there. Elsewhere Google Maps decides,
   * and asks for two fingers when the page can scroll.
   */
  readonly oneFingerPanQuery?: string;
}

function hasSize(element: HTMLElement): boolean {
  return element.clientWidth > 0 && element.clientHeight > 0;
}

async function whenContainerHasSize(element: HTMLElement): Promise<void> {
  if (hasSize(element)) {
    return;
  }

  await new Promise<void>((resolve) => {
    requestAnimationFrame(() => resolve());
  });

  if (hasSize(element) || typeof ResizeObserver !== 'function') {
    return;
  }

  await new Promise<void>((resolve) => {
    const observer = new ResizeObserver(() => {
      if (hasSize(element)) {
        observer.disconnect();
        window.clearTimeout(timeoutId);
        resolve();
      }
    });
    observer.observe(element);
    const timeoutId = window.setTimeout(() => {
      observer.disconnect();
      resolve();
    }, 400);
  });
}

function gestureHandlingFor(query: string | undefined): 'auto' | 'greedy' {
  if (!query || typeof window.matchMedia !== 'function') {
    return 'auto';
  }
  return window.matchMedia(query).matches ? 'greedy' : 'auto';
}

function markerTitle(
  group: MarkerGroup,
  listings: readonly ActivityListing[],
  locale: Locale,
  manyActivitiesLabel: string,
): string {
  const listing = listings.find((entry) => entry.activity.id === group.ids[0]);
  if (!listing) {
    return '';
  }
  const name = listingOrgName(locale, listing) || listingTitle(locale, listing);
  if (group.ids.length < 2 || manyActivitiesLabel === '') {
    return name;
  }
  return formatTemplate(manyActivitiesLabel, { name, count: group.ids.length });
}

function readMapBounds(map: google.maps.Map): MapBounds | null {
  if (typeof map.getBounds !== 'function') {
    return null;
  }
  const raw = map.getBounds();
  if (!raw || typeof raw.getNorthEast !== 'function' || typeof raw.getSouthWest !== 'function') {
    return null;
  }
  const northEast = raw.getNorthEast();
  const southWest = raw.getSouthWest();
  return {
    north: northEast.lat(),
    south: southWest.lat(),
    east: northEast.lng(),
    west: southWest.lng(),
  };
}

function coordinatesFor(
  listings: readonly ActivityListing[],
): readonly NonNullable<ReturnType<typeof listingCoordinate>>[] {
  return listingsWithCoordinates(listings)
    .map((listing) => listingCoordinate(listing))
    .filter((value): value is NonNullable<typeof value> => value !== null);
}

interface PlacedMarker {
  readonly pin: OrganizationPin;
  group: MarkerGroup;
  shiftPx: number;
}

function applyAppearance(
  placed: PlacedMarker,
  selectedId: string | null,
  highlightedId: string | null,
): void {
  const highlighted = highlightedId !== null && placed.group.ids.includes(highlightedId);
  placed.pin.setAppearance({
    selected: selectedId !== null && placed.group.ids.includes(selectedId),
    highlighted,
    shiftPx: placed.shiftPx,
    logoUrl: placed.group.logoUrl,
  });
}

function syncMarkers(options: {
  readonly map: google.maps.Map;
  readonly listings: readonly ActivityListing[];
  readonly locale: Locale;
  readonly manyActivitiesLabel: string;
  readonly selectedId: () => string | null;
  readonly highlightedId: () => string | null;
  readonly onSelect: (activityId: string, locationId?: string) => void;
  readonly markers: Map<string, PlacedMarker>;
  /** Frame every pin. While later pages are still arriving this stays off. */
  readonly frameResults: boolean;
}): void {
  const {
    map,
    listings,
    locale,
    manyActivitiesLabel,
    selectedId,
    highlightedId,
    onSelect,
    markers,
    frameResults,
  } = options;
  const coordinates = coordinatesFor(listings);
  const bounds = new google.maps.LatLngBounds();
  const seen = new Set<string>();
  const groups = groupMarkers(listings);
  const shifts = fanShifts(groups);

  for (const group of groups) {
    const position = new google.maps.LatLng(group.lat, group.lng);
    bounds.extend(position);
    seen.add(group.key);
    const title = markerTitle(group, listings, locale, manyActivitiesLabel);
    const shiftPx = shifts.get(group.key) ?? 0;
    const currentId = selectedId();
    const currentHighlight = highlightedId();
    const existing = markers.get(group.key);
    if (existing) {
      existing.group = group;
      existing.shiftPx = shiftPx;
      existing.pin.setPosition(position);
      existing.pin.setTitle(title);
      applyAppearance(existing, currentId, currentHighlight);
      continue;
    }
    const placed: PlacedMarker = {
      pin: createOrganizationPin({
        position,
        title,
        appearance: {
          selected: currentId !== null && group.ids.includes(currentId),
          highlighted: currentHighlight !== null && group.ids.includes(currentHighlight),
          shiftPx,
          logoUrl: group.logoUrl,
        },
        onSelect: () => undefined,
      }),
      group,
      shiftPx,
    };
    placed.pin.setOnSelect(() => {
      const activityId = nextIdInGroup(placed.group, selectedId());
      const index = placed.group.ids.indexOf(activityId);
      onSelect(activityId, placed.group.locationIds[index]);
    });
    placed.pin.setMap(map);
    markers.set(group.key, placed);
  }

  for (const [key, placed] of markers) {
    if (!seen.has(key)) {
      placed.pin.setMap(null);
      markers.delete(key);
    }
  }

  if (!frameResults || coordinates.length === 0) {
    return;
  }
  if (coordinates.length > 1) {
    map.fitBounds(bounds, 48);
  } else {
    map.setCenter(
      new google.maps.LatLng(coordinates[0].lat, coordinates[0].lng),
    );
    map.setZoom(14);
  }
}

export function ActivityGoogleMap({
  locale,
  listings,
  selectedId,
  highlightedId = null,
  onSelect,
  onBoundsChange,
  frameResults = true,
  className = '',
  ariaLabel,
  manyActivitiesLabel = '',
  oneFingerPanQuery,
}: ActivityGoogleMapProps) {
  const containerId = useId().replace(/:/g, '');
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<google.maps.Map | null>(null);
  const markersRef = useRef<Map<string, PlacedMarker>>(new Map());
  const listingsRef = useRef(listings);
  const localeRef = useRef(locale);
  const manyActivitiesLabelRef = useRef(manyActivitiesLabel);
  const selectedIdRef = useRef(selectedId);
  const highlightedIdRef = useRef(highlightedId);
  const onSelectRef = useRef(onSelect);
  const onBoundsChangeRef = useRef(onBoundsChange);
  const frameResultsRef = useRef(frameResults);
  const oneFingerPanQueryRef = useRef(oneFingerPanQuery);

  useEffect(() => {
    listingsRef.current = listings;
  }, [listings]);
  useEffect(() => {
    localeRef.current = locale;
  }, [locale]);
  useEffect(() => {
    manyActivitiesLabelRef.current = manyActivitiesLabel;
  }, [manyActivitiesLabel]);
  useEffect(() => {
    selectedIdRef.current = selectedId;
  }, [selectedId]);
  useEffect(() => {
    highlightedIdRef.current = highlightedId;
  }, [highlightedId]);
  useEffect(() => {
    onSelectRef.current = onSelect;
  }, [onSelect]);
  useEffect(() => {
    onBoundsChangeRef.current = onBoundsChange;
  }, [onBoundsChange]);
  useEffect(() => {
    frameResultsRef.current = frameResults;
  }, [frameResults]);

  const listingIds = listings.map((listing) => listing.activity.id).join(',');

  useEffect(() => {
    const container = containerRef.current;
    if (!container) {
      return;
    }

    const apiKey = getGoogleMapsConfig().apiKey;
    if (!apiKey) {
      return;
    }

    let cancelled = false;
    let resizeObserver: ResizeObserver | null = null;

    loadGoogleMapsScript(apiKey)
      .then(async () => {
        if (cancelled || !containerRef.current) {
          return;
        }

        await whenContainerHasSize(containerRef.current);
        if (cancelled || !containerRef.current) {
          return;
        }

        const coordinates = coordinatesFor(listingsRef.current);
        const center = centerForCoordinates(
          coordinates.length > 0 ? coordinates : [HONG_KONG_CENTER],
        );
        const centerLatLng = new google.maps.LatLng(center.lat, center.lng);

        const map =
          mapRef.current ??
          new google.maps.Map(containerRef.current, {
            center: centerLatLng,
            zoom: coordinates.length === 1 ? 14 : 11,
            mapTypeControl: false,
            streetViewControl: false,
            fullscreenControl: false,
            gestureHandling: gestureHandlingFor(oneFingerPanQueryRef.current),
          });
        mapRef.current = map;
        google.maps.event.trigger(map, 'resize');
        map.setCenter(centerLatLng);
        if (typeof map.addListener === 'function') {
          map.addListener('idle', () => {
            const bounds = readMapBounds(map);
            if (bounds) {
              onBoundsChangeRef.current?.(bounds);
            }
          });
        }
        syncMarkers({
          map,
          listings: listingsRef.current,
          locale: localeRef.current,
          manyActivitiesLabel: manyActivitiesLabelRef.current,
          selectedId: () => selectedIdRef.current,
          highlightedId: () => highlightedIdRef.current,
          onSelect: (activityId, locationId) => onSelectRef.current(activityId, locationId),
          markers: markersRef.current,
          frameResults: frameResultsRef.current,
        });

        if (typeof ResizeObserver === 'function') {
          resizeObserver = new ResizeObserver(() => {
            const sizedContainer = containerRef.current;
            if (!sizedContainer || !hasSize(sizedContainer)) {
              return;
            }
            google.maps.event.trigger(map, 'resize');
          });
          resizeObserver.observe(containerRef.current);
        }
      })
      .catch(() => {
        // Map load errors are surfaced by the parent empty state.
      });

    return () => {
      cancelled = true;
      resizeObserver?.disconnect();
    };
  }, []);

  useEffect(() => {
    if (!oneFingerPanQuery || typeof window.matchMedia !== 'function') {
      return;
    }
    const media = window.matchMedia(oneFingerPanQuery);
    // A rotated phone moves between the full-screen map and the split.
    function applyGestureHandling() {
      mapRef.current?.setOptions({
        gestureHandling: media.matches ? 'greedy' : 'auto',
      });
    }
    media.addEventListener('change', applyGestureHandling);
    return () => {
      media.removeEventListener('change', applyGestureHandling);
    };
  }, [oneFingerPanQuery]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) {
      return;
    }
    syncMarkers({
      map,
      listings,
      locale,
      manyActivitiesLabel,
      selectedId: () => selectedIdRef.current,
      highlightedId: () => highlightedIdRef.current,
      onSelect: (activityId, locationId) => onSelectRef.current(activityId, locationId),
      markers: markersRef.current,
      frameResults,
    });
  }, [frameResults, listingIds, listings, locale, manyActivitiesLabel]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) {
      return;
    }

    for (const placed of markersRef.current.values()) {
      applyAppearance(placed, selectedId, highlightedIdRef.current);
    }

    if (!selectedId) {
      return;
    }

    const listing = listings.find((entry) => entry.activity.id === selectedId);
    const coordinate = listing ? listingCoordinate(listing) : null;
    if (!coordinate) {
      return;
    }

    map.panTo(new google.maps.LatLng(coordinate.lat, coordinate.lng));
    if (listingsWithCoordinates(listings).length === 1) {
      map.setZoom(14);
    }
  }, [listings, selectedId]);

  useEffect(() => {
    for (const placed of markersRef.current.values()) {
      applyAppearance(placed, selectedIdRef.current, highlightedId);
    }
  }, [highlightedId]);

  return (
    <div
      id={containerId}
      ref={containerRef}
      className={`activity-google-map ${className}`.trim()}
      role="application"
      aria-label={ariaLabel}
    />
  );
}
