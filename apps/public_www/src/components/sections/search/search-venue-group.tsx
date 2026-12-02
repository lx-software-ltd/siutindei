'use client';

import Link from 'next/link';
import { useId, useState, type ReactNode } from 'react';

import type { Locale } from '@/content/locales';
import { useActivityHref } from '@/components/shared/static-activity-pages';
import { ListingTileImage } from '@/components/sections/listings/listing-tile-image';
import { shortPlaceLabel } from '@/lib/activities/listing-facts';
import { listingImageUrl, listingOrgName } from '@/lib/activities/listing-utils';
import type { ActivityListing } from '@/lib/activities/types';
import { formatTemplate } from '@/lib/format-template';
import { iconSrcForListing } from '@/lib/home-wizard/choice-icons';
import { LISTING_IMAGE_HEIGHT, LISTING_IMAGE_WIDTH } from '@/lib/listing-image';

const CHEVRON_DOWN_SRC = '/images/ui/chevron-down.svg';
const CHEVRON_RIGHT_SRC = '/images/ui/chevron-right.svg';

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
  /**
   * Activities open above the header. The header stays first in the document.
   * Used when the card is pinned to the bottom of the map.
   */
  readonly expandUp?: boolean;
  /**
   * One activity on the phone map opens that activity. The row still shows
   * the organisation, the place, and the count.
   */
  readonly navigateToActivity?: boolean;
  readonly className?: string;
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
  expandUp = false,
  navigateToActivity = false,
  className,
  children,
}: SearchVenueGroupProps) {
  const panelId = useId();
  const activityHref = useActivityHref(locale, listings[0]?.activity.id ?? '');
  const first = listings[0];
  if (!first) {
    return null;
  }
  const orgName = listingOrgName(locale, first);
  const place = shortPlaceLabel(locale, first.location);
  const distinctSingular =
    singleCountLabel && singleCountLabel !== countLabel ? singleCountLabel : undefined;
  const countTemplate = listings.length === 1 && distinctSingular ? distinctSingular : countLabel;
  const count = formatTemplate(countTemplate, { count: listings.length });
  const activitiesClassName = [
    'search-venue-group__activities flex flex-col gap-2 px-3 pb-3',
    constrainHeight ? 'search-venue-group__activities--sheet' : '',
    expandUp ? 'pt-3' : '',
  ]
    .filter((part) => part !== '')
    .join(' ');
  const opensActivity = navigateToActivity && listings.length === 1;
  const headerClassName = opensActivity
    ? 'link-unadorned flex w-full items-center gap-3 p-3 text-left'
    : 'flex w-full items-center gap-3 p-3 text-left';
  // One current marker: the row while it is closed, the activity once it is open.
  const markCurrent = isSelected && (opensActivity || !isOpen);
  const headerBody = (
    <>
      <Thumbnail listing={first} title={orgName} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold text-ink-900">{orgName}</span>
        {place ? <span className="mt-0.5 block truncate text-xs text-ink-700">{place}</span> : null}
        <span className="mt-0.5 block text-xs font-semibold text-ink-900">{count}</span>
      </span>
      <img
        src={opensActivity ? CHEVRON_RIGHT_SRC : CHEVRON_DOWN_SRC}
        alt=""
        width={16}
        height={16}
        decoding="async"
        aria-hidden="true"
        data-open={isOpen ? 'true' : 'false'}
        className={
          opensActivity
            ? 'h-4 w-4 shrink-0'
            : 'search-venue-group__chevron h-4 w-4 shrink-0'
        }
      />
    </>
  );

  return (
    <article
      className={[
        'search-venue-group rounded-xl border bg-white',
        expandUp ? 'search-venue-group--up' : '',
        isSelected ? 'border-brand-500' : 'border-brand-100',
        className ?? '',
      ]
        .filter((part) => part !== '')
        .join(' ')}
    >
      {opensActivity ? (
        <Link href={activityHref} className={headerClassName} aria-current={markCurrent ? 'true' : undefined}>
          {headerBody}
        </Link>
      ) : (
        <button
          type="button"
          className={headerClassName}
          aria-expanded={isOpen}
          aria-controls={panelId}
          aria-current={markCurrent ? 'true' : undefined}
          onClick={onToggle}
        >
          {headerBody}
        </button>
      )}
      {opensActivity ? null : (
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
            <div className={activitiesClassName}>{children}</div>
          </div>
        </div>
      )}
    </article>
  );
}
