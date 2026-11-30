'use client';

import {
  listingImageIsLogo,
  listingImageUrl,
} from '@/lib/activities/listing-utils';
import type { ActivityListing } from '@/lib/activities/types';

interface ListingTileImageProps {
  readonly listing: ActivityListing;
  readonly title: string;
  readonly width: number;
  readonly height: number;
  readonly loading?: 'lazy' | 'eager';
  readonly fetchPriority?: 'high' | 'low';
  readonly logoOnlyClassName: string;
  readonly photoClassName: string;
  readonly onError: () => void;
}

const OVERLAY_CLASS =
  'pointer-events-none absolute bottom-0 right-0 h-1/2 w-1/2 object-contain p-1';

/**
 * One photo covering the tile, with the organisation logo in the
 * bottom-right quarter. A logo-only tile contains the logo. The overlay
 * has no plate, so a transparent logo sits on the photo.
 */
export function ListingTileImage({
  listing,
  title,
  width,
  height,
  loading = 'lazy',
  fetchPriority,
  logoOnlyClassName,
  photoClassName,
  onError,
}: ListingTileImageProps) {
  const imageUrl = listingImageUrl(listing);
  if (!imageUrl) {
    return null;
  }
  const isLogo = listingImageIsLogo(listing);
  const logo = listing.organization.logoMediaUrl;
  return (
    <>
      <img
        src={imageUrl}
        alt={isLogo ? listing.organization.name : title}
        width={width}
        height={height}
        loading={loading}
        decoding="async"
        {...(fetchPriority ? { fetchPriority } : {})}
        onError={onError}
        className={isLogo ? logoOnlyClassName : photoClassName}
      />
      {!isLogo && logo ? (
        <img
          src={logo}
          alt=""
          width={width}
          height={height}
          loading={loading}
          decoding="async"
          aria-hidden="true"
          className={OVERLAY_CLASS}
        />
      ) : null}
    </>
  );
}
