'use client';

import Link from 'next/link';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';

import type { Locale } from '@/content/locales';
import { useActivityHref } from '@/components/shared/static-activity-pages';
import { ListingTileImage } from '@/components/sections/listings/listing-tile-image';
import { listingAgeLabel, shortPlaceLabel } from '@/lib/activities/listing-facts';
import { listingImageUrl, listingOrgName, listingTitle } from '@/lib/activities/listing-utils';
import { formatListingPriceSummary } from '@/lib/activities/price-format';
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
  readonly isOpen: boolean;
  readonly onToggle: () => void;
  /**
   * One activity selects its pin instead of navigating. The chevron still
   * opens the page. Used by the list beside the map.
   */
  readonly onSelect?: () => void;
  /** Age and price on a one-activity card. The results grid uses this. */
  readonly showFacts?: boolean;
  /** Selected activity in this group, so the header matches the pin. */
  readonly isSelected?: boolean;
  /** Caps the open list so a phone card leaves the map on screen. */
  readonly constrainHeight?: boolean;
  /**
   * Activities open above the header. The header stays first in the document.
   * Used when the card is pinned to the bottom of the map.
   */
  readonly expandUp?: boolean;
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

function ChevronMark({
  opensActivity,
  isOpen,
}: {
  readonly opensActivity: boolean;
  readonly isOpen: boolean;
}) {
  return (
    <img
      src={opensActivity ? CHEVRON_RIGHT_SRC : CHEVRON_DOWN_SRC}
      alt=""
      width={16}
      height={16}
      decoding="async"
      aria-hidden="true"
      data-open={isOpen ? 'true' : 'false'}
      className={
        opensActivity ? 'h-4 w-4 shrink-0' : 'search-venue-group__chevron h-4 w-4 shrink-0'
      }
    />
  );
}

/**
 * Brings the activities that sit against the header into view.
 * In a column-reverse list that edge is the start of the scroll, including
 * when the browser reports it as zero.
 */
function alignActivitiesToHeader(node: HTMLElement): void {
  node.scrollTop = 0;
}

/**
 * One organisation at one location. One activity opens its page. Two or
 * more open and close in place.
 */
export function SearchVenueGroup({
  locale,
  listings,
  countLabel,
  isOpen,
  onToggle,
  onSelect,
  showFacts = false,
  isSelected = false,
  constrainHeight = false,
  expandUp = false,
  className,
  children,
}: SearchVenueGroupProps) {
  const panelId = useId();
  const activitiesRef = useRef<HTMLDivElement>(null);
  const activityHref = useActivityHref(locale, listings[0]?.activity.id ?? '');
  const first = listings[0];
  useEffect(() => {
    const node = activitiesRef.current;
    if (!node || !expandUp || !isOpen) {
      return;
    }
    alignActivitiesToHeader(node);
    const panel = node.closest('.search-venue-group__panel');
    if (!panel) {
      return;
    }
    const onEnd = (event: Event) => {
      if (event.target === panel) {
        alignActivitiesToHeader(node);
      }
    };
    panel.addEventListener('transitionend', onEnd);
    return () => panel.removeEventListener('transitionend', onEnd);
  }, [expandUp, isOpen]);
  if (!first) {
    return null;
  }
  const orgName = listingOrgName(locale, first);
  const place = shortPlaceLabel(locale, first.location);
  const count = formatTemplate(countLabel, { count: listings.length });
  const activityName = listingTitle(locale, first);
  const age = showFacts ? listingAgeLabel(locale, first) : null;
  const price = showFacts ? formatListingPriceSummary(locale, first) : null;
  const activitiesClassName = [
    'search-venue-group__activities flex gap-2 px-3 pb-3',
    expandUp ? 'flex-col-reverse pt-3' : 'flex-col',
    constrainHeight ? 'search-venue-group__activities--sheet' : '',
  ]
    .filter((part) => part !== '')
    .join(' ');
  const opensActivity = listings.length === 1;
  const selectsOnClick = opensActivity && onSelect !== undefined;
  const headerClassName = 'flex w-full items-center gap-3 p-3 text-left';
  const activityLinkClassName = selectsOnClick
    ? 'link-unadorned search-venue-group__activity inline-flex h-11 w-11 shrink-0 items-center justify-center'
    : 'link-unadorned search-venue-group__activity flex w-full items-center gap-3 p-3 text-left';
  // One current marker: the row while it is closed, the activity once it is open.
  const markCurrent = isSelected && (opensActivity || !isOpen);
  const headerBody = (
    <>
      <Thumbnail listing={first} title={orgName} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold text-ink-900">{orgName}</span>
        {place ? <span className="mt-0.5 block truncate text-xs text-ink-700">{place}</span> : null}
        <span className="mt-0.5 block truncate text-xs font-semibold text-ink-900">
          {opensActivity ? activityName : count}
        </span>
        {age ? (
          <span className="mt-0.5 block truncate text-xs font-semibold text-ink-700">{age}</span>
        ) : null}
        {price ? (
          <span className="mt-0.5 block truncate text-xs font-semibold text-ink-900">{price}</span>
        ) : null}
      </span>
      {selectsOnClick ? null : <ChevronMark opensActivity={opensActivity} isOpen={isOpen} />}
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
        selectsOnClick ? (
          <div className="flex w-full items-center">
            <button
              type="button"
              className="flex min-w-0 flex-1 items-center gap-3 p-3 text-left"
              aria-current={markCurrent ? 'true' : undefined}
              onClick={onSelect}
            >
              {headerBody}
            </button>
            <Link
              href={activityHref}
              aria-label={`${orgName}. ${activityName}`}
              data-activity-title={activityName}
              className={activityLinkClassName}
            >
              <ChevronMark opensActivity isOpen={isOpen} />
            </Link>
          </div>
        ) : (
          <Link
            href={activityHref}
            data-activity-title={activityName}
            className={activityLinkClassName}
            aria-current={markCurrent ? 'true' : undefined}
          >
            {headerBody}
          </Link>
        )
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
            <div ref={activitiesRef} className={activitiesClassName}>
              {children}
            </div>
          </div>
        </div>
      )}
    </article>
  );
}
