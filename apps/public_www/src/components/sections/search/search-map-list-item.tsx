'use client';

import Link from 'next/link';
import { useState } from 'react';

import type { Locale } from '@/content/locales';
import {
  listingCardRules,
  listingFactsLine,
  listingMetaLine,
} from '@/components/sections/listings/listing-card';
import { useActivityHref } from '@/components/shared/static-activity-pages';
import type { ActivityListing } from '@/lib/activities/types';
import { listingAgeLabel } from '@/lib/activities/listing-facts';
import { listingImageUrl, listingTitle } from '@/lib/activities/listing-utils';
import { ListingTileImage } from '@/components/sections/listings/listing-tile-image';
import { formatListingPriceSummary } from '@/lib/activities/price-format';
import { iconSrcForListing } from '@/lib/home-wizard/choice-icons';
import { LISTING_IMAGE_HEIGHT, LISTING_IMAGE_WIDTH } from '@/lib/listing-image';

export interface SearchMapListItemLabels {
  readonly imageFallback: string;
  readonly locationsCount: string;
  readonly detailsOnRequest: string;
}

interface SearchMapListItemProps {
  readonly locale: Locale;
  readonly listing: ActivityListing;
  readonly labels: SearchMapListItemLabels;
  /** Marks the row whose pin is selected on the map. */
  readonly isSelected?: boolean;
  /**
   * Selects this activity on the map. The row becomes that control and the
   * chevron stays the link to the page. Without it, the whole row is the link.
   */
  readonly onSelect?: () => void;
  readonly className?: string;
}

function Thumbnail({ listing, title }: { readonly listing: ActivityListing; readonly title: string }) {
  const imageUrl = listingImageUrl(listing);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const showImage = imageUrl !== null && imageUrl !== failedUrl;
  return (
    <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-lg bg-brand-100">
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
            width={40}
            height={40}
            aria-hidden="true"
            className="h-10 w-10 object-contain opacity-80"
          />
        </span>
      )}
    </div>
  );
}

function SummaryBody({
  locale,
  listing,
  labels,
}: {
  readonly locale: Locale;
  readonly listing: ActivityListing;
  readonly labels: SearchMapListItemLabels;
}) {
  const title = listingTitle(locale, listing);
  const age = listingAgeLabel(locale, listing);
  const { place, schedule } = listingMetaLine(locale, listing, labels.locationsCount);
  const meta = [place, schedule].filter(Boolean).join(' · ');
  const factsLine = listingFactsLine(locale, listing);
  const price = formatListingPriceSummary(locale, listing);

  return (
    <>
      <Thumbnail listing={listing} title={title} />
      <div className="min-w-0 flex-1">
        {age ? (
          <span className="mb-1 inline-flex rounded-full bg-brand-100 px-2 py-0.5 text-xs font-semibold text-ink-900">
            {age}
          </span>
        ) : null}
        <h3 className="line-clamp-2 text-sm font-semibold text-ink-900">{title}</h3>
        {meta ? <p className="mt-0.5 line-clamp-1 text-xs text-ink-700">{meta}</p> : null}
        {factsLine ? (
          <p className="mt-0.5 line-clamp-1 text-xs text-ink-700">{factsLine}</p>
        ) : null}
        {price || listingCardRules(listing).detailsOnRequest ? (
          <p className="mt-0.5 text-sm font-semibold text-ink-900">
            {price ?? <span className="font-normal text-ink-500">{labels.detailsOnRequest}</span>}
          </p>
        ) : null}
      </div>
    </>
  );
}

const CHEVRON_RIGHT_SRC = '/images/ui/chevron-right.svg';

function Chevron() {
  return (
    <img
      src={CHEVRON_RIGHT_SRC}
      alt=""
      width={12}
      height={12}
      decoding="async"
      aria-hidden="true"
      className="h-3 w-3 shrink-0 opacity-60"
    />
  );
}

/** One activity inside an organisation card. */
export function SearchMapListItem({
  locale,
  listing,
  labels,
  isSelected = false,
  onSelect,
  className,
}: SearchMapListItemProps) {
  const href = useActivityHref(locale, listing.activity.id);
  const title = listingTitle(locale, listing);
  const articleClassName = `search-map-list-item flex items-center gap-3 rounded-xl border p-3 transition ${
    isSelected ? 'border-brand-500 bg-brand-50' : 'border-brand-100 bg-white hover:border-brand-200'
  } ${className ?? ''}`;

  return (
    <article className={articleClassName} aria-current={isSelected ? 'true' : undefined}>
      {onSelect ? (
        <>
          <button
            type="button"
            className="flex min-w-0 flex-1 items-center gap-3 text-left"
            onClick={onSelect}
          >
            <SummaryBody locale={locale} listing={listing} labels={labels} />
          </button>
          <Link
            href={href}
            aria-label={title}
            className="link-unadorned inline-flex h-11 w-11 shrink-0 items-center justify-center"
          >
            <Chevron />
          </Link>
        </>
      ) : (
        <Link href={href} className="link-unadorned flex min-w-0 flex-1 items-center gap-3 text-left">
          <SummaryBody locale={locale} listing={listing} labels={labels} />
          <Chevron />
        </Link>
      )}
    </article>
  );
}
