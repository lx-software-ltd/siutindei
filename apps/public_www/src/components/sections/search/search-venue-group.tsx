'use client';

import { useId, useState, type ReactNode } from 'react';

import type { Locale } from '@/content/locales';
import { ListingTileImage } from '@/components/sections/listings/listing-tile-image';
import { shortPlaceLabel } from '@/lib/activities/listing-facts';
import { listingImageUrl, listingOrgName } from '@/lib/activities/listing-utils';
import type { ActivityListing } from '@/lib/activities/types';
import { formatTemplate } from '@/lib/format-template';
import { iconSrcForListing } from '@/lib/home-wizard/choice-icons';
import { LISTING_IMAGE_HEIGHT, LISTING_IMAGE_WIDTH } from '@/lib/listing-image';

const CHEVRON_SRC = '/images/ui/chevron-down.svg';

interface SearchVenueGroupProps {
  readonly locale: Locale;
  readonly listings: readonly ActivityListing[];
  readonly countLabel: string;
  /** Singular count, used when the venue has one activity. */
  readonly singleCountLabel?: string;
  readonly isOpen: boolean;
  readonly onToggle: () => void;
  /** Selected activity in this group, so the header matches the pin. */
  readonly isSelected?: boolean;
  /** Caps the open list so a phone card leaves the map on screen. */
  readonly constrainHeight?: boolean;
  readonly children: ReactNode;
}

function Thumbnail({
  listing,
  title,
}: {
  readonly listing: ActivityListing;
  readonly title: string;
}) {
  const imageUrl = listingImageUrl(listing);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const showImage = imageUrl !== null && imageUrl !== failedUrl;
  return (
    <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-lg bg-brand-100">
      {showImage ? (
        <ListingTileImage
          listing={listing}
          title={title}
          width={LISTING_IMAGE_WIDTH}
          height={LISTING_IMAGE_HEIGHT}
          logoOnlyClassName="absolute inset-0 h-full w-full bg-white object-contain p-2"
          photoClassName="absolute inset-0 h-full w-full object-cover"
          onError={() => setFailedUrl(imageUrl)}
        />
      ) : (
        <span className="flex h-full items-center justify-center">
          <img
            src={iconSrcForListing(listing.activity)}
            alt=""
            width={32}
            height={32}
            aria-hidden="true"
            className="h-8 w-8 object-contain opacity-80"
          />
        </span>
      )}
    </div>
  );
}

/** One organisation at one location. The activities open and close in place. */
export function SearchVenueGroup({
  locale,
  listings,
  countLabel,
  singleCountLabel,
  isOpen,
  onToggle,
  isSelected = false,
  constrainHeight = false,
  children,
}: SearchVenueGroupProps) {
  const panelId = useId();
  const first = listings[0];
  if (!first) {
    return null;
  }
  const orgName = listingOrgName(locale, first);
  const place = shortPlaceLabel(locale, first.location);
  const countTemplate =
    listings.length === 1 && singleCountLabel ? singleCountLabel : countLabel;
  const count = formatTemplate(countTemplate, { count: listings.length });
  const activitiesClassName = constrainHeight
    ? 'search-venue-group__activities search-venue-group__activities--sheet'
    : 'search-venue-group__activities';

  return (
    <article
      className={`search-venue-group rounded-xl border bg-white ${
        isSelected ? 'border-brand-500' : 'border-brand-100'
      }`}
      aria-current={isSelected ? 'true' : undefined}
    >
      <button
        type="button"
        className="flex w-full items-center gap-3 p-3 text-left"
        aria-expanded={isOpen}
        aria-controls={panelId}
        onClick={onToggle}
      >
        <Thumbnail listing={first} title={orgName} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold text-ink-900">{orgName}</span>
          {place ? <span className="mt-0.5 block truncate text-xs text-ink-700">{place}</span> : null}
          <span className="mt-0.5 block text-xs font-semibold text-ink-900">{count}</span>
        </span>
        <img
          src={CHEVRON_SRC}
          alt=""
          width={16}
          height={16}
          decoding="async"
          aria-hidden="true"
          data-open={isOpen ? 'true' : 'false'}
          className="search-venue-group__chevron h-4 w-4 shrink-0"
        />
      </button>
      <div
        id={panelId}
        className="search-venue-group__panel"
        data-open={isOpen ? 'true' : 'false'}
      >
        <div
          className="search-venue-group__panel-inner"
          inert={!isOpen}
          aria-hidden={isOpen ? undefined : true}
        >
          <div className={`${activitiesClassName} flex flex-col gap-2 px-3 pb-3`}>{children}</div>
        </div>
      </div>
    </article>
  );
}
