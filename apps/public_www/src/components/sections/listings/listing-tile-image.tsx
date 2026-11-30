'use client';

import { useState } from 'react';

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
  'pointer-events-none absolute bottom-0 right-0 h-1/2 w-1/2 object-contain object-right p-1';

/**
 * One photo covering the tile. A logo a person saved with a transparent
 * pixel sits in the bottom-right quarter, aligned to the right of that
 * box, with no plate. Other logos stay off the photo. A logo-only tile
 * contains the logo.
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
  const logo = listing.organization.logoMediaUrl;
  const [hiddenLogo, setHiddenLogo] = useState<string | null>(null);
  if (!imageUrl) {
    return null;
  }
  const isLogo = listingImageIsLogo(listing);
  const showLogo = Boolean(
    !isLogo && logo && listing.organization.logoTransparent && hiddenLogo !== logo,
  );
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
      {showLogo && logo ? (
        <img
          src={logo}
          alt=""
          width={width}
          height={height}
          loading={loading}
          decoding="async"
          aria-hidden="true"
          className={OVERLAY_CLASS}
          onError={() => setHiddenLogo(logo)}
        />
      ) : null}
    </>
  );
}
