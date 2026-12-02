'use client';

import { useEffect, useMemo, useState } from 'react';

import type { Locale } from '@/content/locales';
import { ListingCard, type ListingCardLabels } from '@/components/sections/listings/listing-card';
import {
  extendVenueGroups,
  groupListingsByVenue,
  type VenueGroup,
} from '@/lib/activities/group-by-venue';
import type { ActivityListing } from '@/lib/activities/types';
import { shouldDeferListingCardRender } from '@/lib/listing-image';

import { SearchVenueGroup } from './search-venue-group';

function cardOffsets(groups: ReturnType<typeof groupListingsByVenue>): readonly number[] {
  const offsets: number[] = [];
  let next = 0;
  for (const group of groups) {
    offsets.push(next);
    next += group.listings.length;
  }
  return offsets;
}

interface SearchVenueResultsProps {
  readonly locale: Locale;
  readonly listings: readonly ActivityListing[];
  readonly labels: ListingCardLabels;
  readonly countLabel: string;
  /** Closes the open venue when the search changes. */
  readonly resetKey: string;
}

/**
 * Row cards on phones, then 3 columns from iPad portrait and landscape
 * phones, and 4 on wide screens.
 */
const GRID_CLASS_NAME =
  'listing-grid grid grid-cols-1 gap-4 sm:grid-cols-3 sm:gap-6 xl:grid-cols-4';

/** Search list: one row per organisation at a location, activities inside. */
export function SearchVenueResults({
  locale,
  listings,
  labels,
  countLabel,
  resetKey,
}: SearchVenueResultsProps) {
  const [expandedKey, setExpandedKey] = useState<string | null>(null);
  const [shown, setShown] = useState<{
    resetKey: string;
    listings: readonly ActivityListing[];
    groups: readonly VenueGroup[];
  } | null>(null);
  const matches =
    shown !== null && shown.resetKey === resetKey && shown.listings === listings;
  let groups: readonly VenueGroup[];
  if (matches) {
    groups = shown.groups;
  } else {
    const prior = shown !== null && shown.resetKey === resetKey ? shown.groups : [];
    groups =
      prior.length === 0
        ? groupListingsByVenue(listings)
        : extendVenueGroups(prior, listings);
    setShown({ resetKey, listings, groups });
  }
  const offsets = useMemo(() => cardOffsets(groups), [groups]);

  useEffect(() => {
    setExpandedKey(null);
  }, [resetKey]);

  return (
    <div className={GRID_CLASS_NAME}>
      {groups.map((group, groupIndex) => {
        const offset = offsets[groupIndex] ?? 0;
        const single = group.listings[0];
        if (group.listings.length === 1 && single) {
          return (
            <ListingCard
              key={group.key}
              locale={locale}
              listing={single}
              layout="grid"
              labels={labels}
              deferRendering={shouldDeferListingCardRender(offset)}
            />
          );
        }
        const isOpen = expandedKey === group.key;
        const cards = group.listings.map((listing, index) => (
          <ListingCard
            key={`${group.key}:${listing.activity.id}`}
            locale={locale}
            listing={listing}
            layout="grid"
            labels={labels}
            deferRendering={shouldDeferListingCardRender(offset + index)}
          />
        ));
        return (
          <div key={group.key} className="col-span-full">
            <SearchVenueGroup
              locale={locale}
              listings={group.listings}
              countLabel={countLabel}
              isOpen={isOpen}
              onToggle={() => setExpandedKey(isOpen ? null : group.key)}
            >
              <div className={GRID_CLASS_NAME}>{cards}</div>
            </SearchVenueGroup>
          </div>
        );
      })}
    </div>
  );
}
