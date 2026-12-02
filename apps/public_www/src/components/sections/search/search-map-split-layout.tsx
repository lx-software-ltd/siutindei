'use client';

import { useEffect, useMemo, useRef, useState } from 'react';

import type { Locale } from '@/content/locales';
import type { SiteContent } from '@/content/types';
import { ActivityGoogleMap } from '@/components/shared/maps/activity-google-map';
import { isGoogleMapsEnabled } from '@/lib/google-maps/config';
import { iconSrcForKind } from '@/lib/home-wizard/choice-icons';
import {
  coordinateInBounds,
  listingCoordinate,
  listingsWithCoordinates,
  type MapBounds,
} from '@/lib/google-maps/coordinates';
import { groupListingsByVenue, type VenueGroup } from '@/lib/activities/group-by-venue';
import type { ActivityListing } from '@/lib/activities/types';

import { SearchMapListItem, type SearchMapListItemLabels } from './search-map-list-item';
import { SearchVenueGroup } from './search-venue-group';

/** The phone layout in globals.css where the map fills a page that does not scroll. */
const PHONE_MAP_QUERY =
  '(max-width: 767px) and (min-height: 501px), (max-width: 767px) and (orientation: portrait)';

const ENLARGE_ICON_SRC = '/images/ui/enlarge-map.svg';
const REDUCE_ICON_SRC = '/images/ui/reduce-map.svg';

export interface SearchMapLayerToggle {
  readonly label: string;
  readonly isOn: boolean;
  readonly onToggle: () => void;
}

interface SearchMapSplitLayoutProps {
  readonly locale: Locale;
  readonly copy: SiteContent['searchPage'];
  readonly listings: readonly ActivityListing[];
  readonly selectedId: string | null;
  readonly onSelect: (activityId: string) => void;
  readonly isLoading: boolean;
  /** Frame the pins. Stays off while later pages of the area are still arriving. */
  readonly frameResults?: boolean;
  /** Adds another layer of pins beside the results, such as family-friendly food. */
  readonly layerToggle?: SearchMapLayerToggle;
  /** Closes the open venue when the search changes. */
  readonly resetKey?: string;
}

interface MapPaneBodyProps {
  readonly locale: Locale;
  readonly copy: SiteContent['searchPage'];
  readonly listings: readonly ActivityListing[];
  readonly selectedId: string | null;
  readonly highlightedId: string | null;
  readonly onSelect: (activityId: string, locationId?: string) => void;
  readonly onBoundsChange: (bounds: MapBounds) => void;
  readonly isLoading: boolean;
  readonly frameResults: boolean;
  readonly mappableCount: number;
}

function MapPaneBody({
  locale,
  copy,
  listings,
  selectedId,
  highlightedId,
  onSelect,
  onBoundsChange,
  isLoading,
  frameResults,
  mappableCount,
}: MapPaneBodyProps) {
  const canRenderMap = isLoading || mappableCount > 0;

  return (
    <div className="relative isolate h-full w-full">
      {isLoading ? (
        <p className="absolute inset-0 z-10 flex items-center justify-center bg-brand-50 px-4 text-center text-sm text-ink-500">
          {copy.loadingMapLabel}
        </p>
      ) : null}
      {!isLoading && listings.length === 0 ? (
        <p className="flex h-full items-center justify-center bg-brand-50 px-4 text-center text-sm text-ink-700">
          {copy.emptyLabel}
        </p>
      ) : null}
      {!isLoading && listings.length > 0 && mappableCount === 0 ? (
        <div className="flex h-full items-center justify-center bg-brand-50 px-4 text-center text-sm text-ink-500">
          {copy.mapEmptyLabel}
        </div>
      ) : null}
      {canRenderMap ? (
        <ActivityGoogleMap
          locale={locale}
          listings={listings}
          selectedId={selectedId}
          highlightedId={highlightedId}
          onSelect={onSelect}
          onBoundsChange={onBoundsChange}
          frameResults={frameResults}
          className="h-full w-full"
          ariaLabel={copy.mapAriaLabel}
          manyActivitiesLabel={copy.mapPinManyLabel}
          oneFingerPanQuery={PHONE_MAP_QUERY}
        />
      ) : null}
    </div>
  );
}

const CARD_SETTLE_MS = 120;

function boundsEqual(left: MapBounds, right: MapBounds): boolean {
  return (
    left.north === right.north &&
    left.south === right.south &&
    left.east === right.east &&
    left.west === right.west
  );
}

function groupIsVisible(group: VenueGroup, bounds: MapBounds): boolean {
  const coordinate = listingCoordinate(group.listings[0]);
  return coordinate !== null && coordinateInBounds(coordinate, bounds);
}

function listPaddingTop(list: HTMLElement): number {
  if (typeof getComputedStyle !== 'function') {
    return 0;
  }
  const padding = Number.parseFloat(getComputedStyle(list).paddingTop);
  return Number.isFinite(padding) ? padding : 0;
}

/**
 * Moves the row to the top of the list's own scroll box, just under its
 * padding. A list that is not a scroll box is left alone, so a pin tap
 * does not scroll the page.
 */
function rowSelector(activityId: string, locationId?: string): string {
  const activity = CSS.escape(activityId);
  if (!locationId) {
    return `[data-activity-id="${activity}"]`;
  }
  return `[data-activity-id="${activity}"][data-location-id="${CSS.escape(locationId)}"]`;
}

function scrollListRowToTop(
  list: HTMLElement,
  activityId: string,
  locationId?: string,
): void {
  if (
    list.clientHeight === 0 ||
    list.scrollHeight <= list.clientHeight + 1 ||
    typeof list.scrollTo !== 'function'
  ) {
    return;
  }
  const row = list.querySelector<HTMLElement>(rowSelector(activityId, locationId));
  if (!row) {
    return;
  }
  const top =
    list.scrollTop +
    row.getBoundingClientRect().top -
    list.getBoundingClientRect().top -
    listPaddingTop(list);
  if (Math.abs(top - list.scrollTop) < 1) {
    return;
  }
  list.scrollTo({ top, behavior: 'smooth' });
}

function centredCardId(track: HTMLElement): string | null {
  const centre = track.scrollLeft + track.clientWidth / 2;
  let nearestId: string | null = null;
  let nearestDistance = Number.POSITIVE_INFINITY;
  for (const card of track.querySelectorAll<HTMLElement>(':scope > [data-activity-id]')) {
    const distance = Math.abs(card.offsetLeft + card.clientWidth / 2 - centre);
    if (distance < nearestDistance) {
      nearestDistance = distance;
      nearestId = card.dataset.activityId ?? null;
    }
  }
  return nearestId;
}

/**
 * Phones: a swipeable row of cards over the map. A tapped pin brings its
 * card to the centre, a swipe selects the pin of the card it lands on, and
 * a tap on a card opens the activity.
 */
function representedListing(group: VenueGroup, selectedId: string | null): ActivityListing {
  return (
    group.listings.find((listing) => listing.activity.id === selectedId) ?? group.listings[0]
  );
}

function MapCardSheet({
  locale,
  groups,
  selectedId,
  expandedKey,
  onToggle,
  onSelect,
  labels,
  countLabel,
  ariaLabel,
}: {
  readonly locale: Locale;
  readonly groups: readonly VenueGroup[];
  readonly selectedId: string | null;
  readonly expandedKey: string | null;
  readonly onToggle: (group: VenueGroup) => void;
  readonly onSelect: (activityId: string) => void;
  readonly labels: SearchMapListItemLabels;
  readonly countLabel: string;
  readonly ariaLabel: string;
}) {
  const trackRef = useRef<HTMLUListElement>(null);
  const selectedIdRef = useRef(selectedId);
  const onSelectRef = useRef(onSelect);

  useEffect(() => {
    selectedIdRef.current = selectedId;
    onSelectRef.current = onSelect;
  }, [onSelect, selectedId]);

  useEffect(() => {
    const track = trackRef.current;
    if (!track || !selectedId) {
      return;
    }
    const card = track.querySelector<HTMLElement>(
      `:scope > [data-activity-id="${CSS.escape(selectedId)}"]`,
    );
    if (!card || typeof track.scrollTo !== 'function') {
      return;
    }
    // A swipe that selected this card already left it centred.
    if (centredCardId(track) === selectedId) {
      return;
    }
    track.scrollTo({
      left: card.offsetLeft - (track.clientWidth - card.clientWidth) / 2,
      behavior: 'smooth',
    });
  }, [selectedId]);

  useEffect(() => {
    const track = trackRef.current;
    if (!track || !expandedKey || typeof track.scrollTo !== 'function') {
      return;
    }
    const card = track.querySelector<HTMLElement>(
      `:scope > [data-group-key="${CSS.escape(expandedKey)}"]`,
    );
    if (!card) {
      return;
    }
    // Opening a card that is off to the side brings it, and its pin, to centre.
    if (centredCardId(track) === (card.dataset.activityId ?? null)) {
      return;
    }
    track.scrollTo({
      left: card.offsetLeft - (track.clientWidth - card.clientWidth) / 2,
      behavior: 'smooth',
    });
  }, [expandedKey]);

  useEffect(() => {
    const track = trackRef.current;
    if (!track) {
      return;
    }
    let settleTimer: number | undefined;
    // Waiting for the scroll to rest keeps a pin-driven scroll from
    // selecting the cards it passes.
    function handleScroll() {
      window.clearTimeout(settleTimer);
      settleTimer = window.setTimeout(() => {
        if (!track || track.clientWidth === 0) {
          return;
        }
        const id = centredCardId(track);
        if (id && id !== selectedIdRef.current) {
          onSelectRef.current(id);
        }
      }, CARD_SETTLE_MS);
    }
    track.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      window.clearTimeout(settleTimer);
      track.removeEventListener('scroll', handleScroll);
    };
  }, []);

  return (
    <div className="search-map-split-layout__sheet absolute inset-x-0 bottom-3 z-20">
      <ul
        ref={trackRef}
        aria-label={ariaLabel}
        className="listing-carousel__track flex snap-x snap-mandatory items-end gap-2 overflow-x-auto px-4 pb-1"
      >
        {groups.map((group) => {
          const represented = representedListing(group, selectedId);
          return (
            <li
              key={group.key}
              data-group-key={group.key}
              data-activity-id={represented.activity.id}
              data-location-id={represented.location.id}
              className="w-[86%] max-w-sm shrink-0 snap-center"
            >
              <SearchVenueGroup
                locale={locale}
                listings={group.listings}
                countLabel={countLabel}
                isOpen={expandedKey === group.key}
                isSelected={group.listings.some((listing) => listing.activity.id === selectedId)}
                constrainHeight
                expandUp
                onToggle={() => onToggle(group)}
              >
                {group.listings.length === 1 ? null : group.listings.map((listing) => (
                  <SearchMapListItem
                    key={listing.activity.id}
                    locale={locale}
                    listing={listing}
                    isSelected={selectedId === listing.activity.id}
                    labels={labels}
                    className="shadow-lg"
                  />
                ))}
              </SearchVenueGroup>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function SearchMapSplitLayout({
  locale,
  copy,
  listings,
  selectedId,
  onSelect,
  isLoading,
  frameResults = true,
  layerToggle,
  resetKey = '',
}: SearchMapSplitLayoutProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  const [listExpandedKey, setListExpandedKey] = useState<string | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const [overlayExpandedKey, setOverlayExpandedKey] = useState<string | null>(null);
  const [overlayGroupKey, setOverlayGroupKey] = useState<string | null>(null);
  const [pinnedLocationId, setPinnedLocationId] = useState<string | null>(null);
  const [bounds, setBounds] = useState<MapBounds | null>(null);
  const [boundsKey, setBoundsKey] = useState(resetKey);
  const [highlightKey, setHighlightKey] = useState(resetKey);
  const listRef = useRef<HTMLElement>(null);
  if (boundsKey !== resetKey) {
    setBoundsKey(resetKey);
    setBounds(null);
  }
  if (highlightKey !== resetKey) {
    setHighlightKey(resetKey);
    setHoveredId(null);
    setFocusedId(null);
  }
  const activeBounds = boundsKey === resetKey ? bounds : null;
  const groups = useMemo(() => groupListingsByVenue(listings), [listings]);
  const visibleGroups = useMemo(
    () =>
      activeBounds ? groups.filter((group) => groupIsVisible(group, activeBounds)) : groups,
    [activeBounds, groups],
  );
  const venueListings = useMemo(
    () => groups.flatMap((group) => group.listings),
    [groups],
  );

  function handleBoundsChange(next: MapBounds) {
    setBounds((current) => (current && boundsEqual(current, next) ? current : next));
  }
  useEffect(() => {
    setListExpandedKey(null);
    setOverlayExpandedKey(null);
    setPinnedLocationId(null);
    setHoveredId(null);
    setFocusedId(null);
  }, [resetKey]);
  const mappableCount = listingsWithCoordinates(venueListings).length;
  const mapsEnabled = isGoogleMapsEnabled();
  const selectedGroup =
    visibleGroups.find((group) =>
      group.listings.some(
        (listing) =>
          listing.activity.id === selectedId &&
          (pinnedLocationId === null || listing.location.id === pinnedLocationId),
      ),
    ) ??
    visibleGroups.find((group) =>
      group.listings.some((listing) => listing.activity.id === selectedId),
    ) ??
    null;
  const selectedGroupKey = selectedGroup?.key ?? null;
  // Close a map card when the selection moves on, and keep one that was just
  // opened for the group the selection moved to. Returning later stays closed.
  if (overlayGroupKey !== selectedGroupKey) {
    setOverlayGroupKey(selectedGroupKey);
    if (overlayExpandedKey !== null && overlayExpandedKey !== selectedGroupKey) {
      setOverlayExpandedKey(null);
    }
  }
  const showMapCards = !isLoading && visibleGroups.length > 0 && mappableCount > 0;
  const labels: SearchMapListItemLabels = {
    imageFallback: copy.imageFallbackLabel,
    locationsCount: copy.locationsCountLabel,
    detailsOnRequest: copy.detailsOnRequestLabel,
  };

  function wideEnoughForHighlight(): boolean {
    return (
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(min-width: 1024px)').matches
    );
  }

  function groupActivityId(group: VenueGroup): string | null {
    return group.listings[0]?.activity.id ?? null;
  }

  function rememberHover(group: VenueGroup) {
    if (!wideEnoughForHighlight()) {
      return;
    }
    setHoveredId(groupActivityId(group));
  }

  function rememberFocus(group: VenueGroup) {
    if (!wideEnoughForHighlight()) {
      return;
    }
    setFocusedId(groupActivityId(group));
  }

  function activityStillListed(activityId: string | null): boolean {
    return (
      activityId !== null &&
      visibleGroups.some((group) =>
        group.listings.some((listing) => listing.activity.id === activityId),
      )
    );
  }

  // The card can leave the list without a pointer or blur event, when the
  // map moves or the search changes. Drop that highlight in the same render.
  const highlightCurrent = highlightKey === resetKey;
  const hoveredListed = highlightCurrent && activityStillListed(hoveredId);
  const focusedListed = highlightCurrent && activityStillListed(focusedId);
  if (hoveredId !== null && !hoveredListed) {
    setHoveredId(null);
  }
  if (focusedId !== null && !focusedListed) {
    setFocusedId(null);
  }
  const highlightedId = (hoveredListed ? hoveredId : null) ?? (focusedListed ? focusedId : null);

  function toggleList(group: VenueGroup) {
    const opening = listExpandedKey !== group.key;
    setListExpandedKey(opening ? group.key : null);
    if (!opening) {
      return;
    }
    const first = group.listings[0];
    onSelect(first.activity.id);
    setPinnedLocationId(first.location.id);
  }

  function selectActivity(activityId: string, locationId: string) {
    onSelect(activityId);
    setPinnedLocationId(locationId);
  }

  function toggleOverlay(group: VenueGroup) {
    const opening = overlayExpandedKey !== group.key;
    setOverlayExpandedKey(opening ? group.key : null);
    if (!opening) {
      return;
    }
    const listing = representedListing(group, selectedId);
    onSelect(listing.activity.id);
    setPinnedLocationId(listing.location.id);
  }

  function selectFromSheet(activityId: string) {
    onSelect(activityId);
    const group = groups.find((entry) =>
      entry.listings.some((listing) => listing.activity.id === activityId),
    );
    setPinnedLocationId(group?.listings[0]?.location.id ?? null);
    // A swipe onto another organisation closes the open card. The scroll that
    // centres the card just opened stays with that organisation.
    setOverlayExpandedKey((current) =>
      current !== null && current === group?.key ? current : null,
    );
  }

  function selectFromPin(activityId: string, locationId?: string) {
    onSelect(activityId);
    setPinnedLocationId(locationId ?? null);
    const group = groups.find((entry) =>
      entry.listings.some(
        (listing) =>
          listing.activity.id === activityId &&
          (locationId === undefined || listing.location.id === locationId),
      ),
    );
    setListExpandedKey(group && group.listings.length > 1 ? group.key : null);
    setOverlayExpandedKey(null);
    if (listRef.current) {
      scrollListRowToTop(listRef.current, activityId, locationId);
    }
  }

  if (!mapsEnabled) {
    return (
      <p className="rounded-xl border border-brand-100 bg-brand-50 px-4 py-8 text-center text-ink-700">
        {copy.mapUnavailableLabel}
      </p>
    );
  }

  const layoutClassName = isExpanded
    ? 'search-map-split-layout search-map-split-layout--expanded'
    : 'search-map-split-layout';
  const mapCardClassName = isExpanded
    ? 'search-map-split-layout__card absolute bottom-4 left-4 z-20 hidden w-[min(24rem,calc(100%-2rem))] md:block short:hidden'
    : 'search-map-split-layout__card absolute bottom-4 left-4 z-20 hidden w-[min(24rem,calc(100%-2rem))] md:block lg:hidden short:hidden';

  return (
    <div className={layoutClassName}>
      <section
        ref={listRef}
        aria-label={copy.resultsLabel}
        className="search-map-split-layout__list border-brand-100 px-4 py-4 sm:px-6 lg:px-4"
      >
        {isLoading ? (
          <p className="text-center text-sm text-ink-500">{copy.loadingMapLabel}</p>
        ) : null}
        {!isLoading && listings.length === 0 ? (
          <p className="text-center text-sm text-ink-700">{copy.emptyLabel}</p>
        ) : null}
        {!isLoading && listings.length > 0 && mappableCount === 0 ? (
          <p className="text-center text-sm text-ink-700">{copy.mapEmptyLabel}</p>
        ) : null}
        {!isLoading && mappableCount > 0 && visibleGroups.length === 0 ? (
          <p className="text-center text-sm text-ink-700">{copy.mapAreaEmptyLabel}</p>
        ) : null}
        <ul className="search-map-split-layout__list-items gap-3">
          {visibleGroups.map((group) => {
            const first = group.listings[0];
            const single = group.listings.length === 1;
            return (
              <li
                key={group.key}
                data-activity-id={single ? first.activity.id : undefined}
                data-location-id={single ? first.location.id : undefined}
                className={listExpandedKey === group.key ? 'col-span-full min-w-0' : 'min-w-0'}
                onPointerEnter={(event) => {
                  if (event.pointerType === 'mouse') {
                    rememberHover(group);
                  }
                }}
                onPointerLeave={() => setHoveredId(null)}
                onFocus={() => rememberFocus(group)}
                onBlur={(event) => {
                  const next = event.relatedTarget;
                  if (next instanceof Node && event.currentTarget.contains(next)) {
                    return;
                  }
                  setFocusedId(null);
                }}
              >
                <SearchVenueGroup
                  locale={locale}
                  listings={group.listings}
                  countLabel={copy.venueActivitiesLabel}
                  isOpen={listExpandedKey === group.key}
                  isSelected={group.listings.some(
                    (listing) => listing.activity.id === selectedId,
                  )}
                  onSelect={
                    single
                      ? () => selectActivity(first.activity.id, first.location.id)
                      : undefined
                  }
                  onToggle={() => toggleList(group)}
                >
                  {single
                    ? null
                    : group.listings.map((listing) => (
                        <div
                          key={listing.activity.id}
                          data-activity-id={listing.activity.id}
                          data-location-id={listing.location.id}
                        >
                          <SearchMapListItem
                            locale={locale}
                            listing={listing}
                            isSelected={selectedId === listing.activity.id}
                            labels={labels}
                            onSelect={() =>
                              selectActivity(listing.activity.id, listing.location.id)
                            }
                            className="h-full"
                          />
                        </div>
                      ))}
                </SearchVenueGroup>
              </li>
            );
          })}
        </ul>
      </section>
      <div className="search-map-split-layout__map relative">
        <button
          type="button"
          aria-label={isExpanded ? copy.reduceMapLabel : copy.enlargeMapLabel}
          onClick={() => setIsExpanded((current) => !current)}
          className={
            'search-map-size-toggle absolute right-3 top-3 z-20 hidden ' +
            'lg:inline-flex h-11 items-center gap-2 rounded-full border ' +
            'border-ink-900/15 bg-white px-3 text-sm font-semibold ' +
            'text-ink-900 shadow-lg transition hover:bg-brand-50'
          }
        >
          <img
            src={isExpanded ? REDUCE_ICON_SRC : ENLARGE_ICON_SRC}
            alt=""
            width={16}
            height={16}
            decoding="async"
            aria-hidden="true"
            className="h-4 w-4"
          />
          {isExpanded ? copy.reduceMapLabel : copy.enlargeMapLabel}
        </button>
        {layerToggle ? (
          <button
            type="button"
            aria-pressed={layerToggle.isOn}
            onClick={layerToggle.onToggle}
            className={
              'absolute left-3 top-3 z-20 inline-flex h-11 items-center gap-2 rounded-full ' +
              'border border-ink-900/15 px-3 text-sm font-semibold text-ink-900 shadow-lg transition ' +
              (layerToggle.isOn ? 'bg-brand-500 hover:bg-brand-600' : 'bg-white hover:bg-brand-50')
            }
          >
            <img
              src={iconSrcForKind('eat')}
              alt=""
              width={20}
              height={20}
              decoding="async"
              aria-hidden="true"
              className="h-5 w-5"
            />
            {layerToggle.label}
          </button>
        ) : null}
        <MapPaneBody
          locale={locale}
          copy={copy}
          listings={venueListings}
          selectedId={selectedId}
          highlightedId={highlightedId}
          onSelect={selectFromPin}
          onBoundsChange={handleBoundsChange}
          isLoading={isLoading}
          frameResults={frameResults}
          mappableCount={mappableCount}
        />
        {showMapCards ? (
          <MapCardSheet
            locale={locale}
            groups={visibleGroups}
            selectedId={selectedId}
            expandedKey={overlayExpandedKey}
            onToggle={toggleOverlay}
            onSelect={selectFromSheet}
            labels={labels}
            countLabel={copy.venueActivitiesLabel}
            ariaLabel={copy.resultsLabel}
          />
        ) : null}
        {showMapCards && selectedGroup ? (
          <div className={mapCardClassName}>
            <SearchVenueGroup
              locale={locale}
              listings={selectedGroup.listings}
              countLabel={copy.venueActivitiesLabel}
              isOpen={overlayExpandedKey === selectedGroup.key}
              isSelected
              expandUp
              constrainHeight
              className="shadow-lg"
              onToggle={() => toggleOverlay(selectedGroup)}
            >
              {selectedGroup.listings.length === 1
                ? null
                : selectedGroup.listings.map((listing) => (
                <SearchMapListItem
                  key={listing.activity.id}
                  locale={locale}
                  listing={listing}
                  isSelected={selectedId === listing.activity.id}
                  labels={labels}
                />
              ))}
            </SearchVenueGroup>
          </div>
        ) : null}
      </div>
    </div>
  );
}
