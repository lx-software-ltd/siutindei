import { homeWizardChoices, type WizardLabels } from '@/lib/home-wizard/choices';
import { KIND_PAGES } from '@/lib/activities/kind-pages';
import { TOPIC_KINDS, topicForListing } from '@/lib/activities/listing-facts';

import { areaSlugForAreaId } from './activity-paths';
import { isOpenNeighbourhood, neighbourhoodById } from './open-areas';
import type { ActivityListing } from './types';

/**
 * An open area and each of its kind and topic pages exist from one listing,
 * so trimming an activity URL still lands on a page.
 */
export const AREA_PAGE_MIN_LISTINGS = 1;

/** A directory page is created from one listing and indexed from two. */
export const AREA_PAGE_INDEX_MIN_LISTINGS = 2;

/** Free and age collections stay off the site until they have a real list. */
export const COLLECTION_PAGE_MIN_LISTINGS = 3;

export interface AreaCategoryPage {
  readonly slug: string;
  readonly labels: WizardLabels;
  readonly listings: readonly ActivityListing[];
}

export interface AreaPageModel {
  readonly neighbourhoodId: string;
  readonly areaId: string;
  /** English place name, used in the URL. */
  readonly slug: string;
  readonly labels: WizardLabels;
  readonly district: string;
  readonly listings: readonly ActivityListing[];
  readonly categories: readonly AreaCategoryPage[];
}

export interface CollectionPageModel {
  readonly slug: string;
  readonly labels: WizardLabels;
  readonly listings: readonly ActivityListing[];
}

function categoriesFor(listings: readonly ActivityListing[]): readonly AreaCategoryPage[] {
  const kinds = KIND_PAGES.map((page) => ({
    slug: page.slug,
    labels: page.labels,
    listings: listings.filter((listing) => listing.activity.kind === page.kind),
  }));
  const topical = listings.filter((listing) => TOPIC_KINDS.has(listing.activity.kind));
  const topics = homeWizardChoices.activityTypes.map((type) => ({
    slug: type.id,
    labels: type.labels,
    listings: topical.filter((listing) => topicForListing(listing)?.id === type.id),
  }));
  return [...kinds, ...topics].filter((page) => page.listings.length >= AREA_PAGE_MIN_LISTINGS);
}

function areaSlugFor(areaId: string, neighbourhoodId: string): string {
  return areaSlugForAreaId(areaId) ?? neighbourhoodId;
}

let cachedListings: readonly ActivityListing[] | null = null;
let cachedPages: readonly AreaPageModel[] | null = null;

/** Open neighbourhoods with enough listings for their own page. */
export function areaPagesFrom(listings: readonly ActivityListing[]): readonly AreaPageModel[] {
  if (listings === cachedListings && cachedPages) {
    return cachedPages;
  }
  const pages: AreaPageModel[] = [];
  for (const neighbourhood of homeWizardChoices.neighbourhoods) {
    if (!isOpenNeighbourhood(neighbourhood.id)) {
      continue;
    }
    const inArea = listings.filter((listing) => listing.location.areaId === neighbourhood.areaId);
    if (inArea.length < AREA_PAGE_MIN_LISTINGS) {
      continue;
    }
    pages.push({
      neighbourhoodId: neighbourhood.id,
      areaId: neighbourhood.areaId,
      slug: areaSlugFor(neighbourhood.areaId, neighbourhood.id),
      labels: neighbourhood.labels,
      district: neighbourhood.district,
      listings: inArea,
      categories: categoriesFor(inArea),
    });
  }
  cachedListings = listings;
  cachedPages = pages;
  return pages;
}

export function areaPageFrom(
  listings: readonly ActivityListing[],
  neighbourhoodId: string,
): AreaPageModel | null {
  return areaPagesFrom(listings).find((page) => page.neighbourhoodId === neighbourhoodId) ?? null;
}

export function areaPageBySlug(
  listings: readonly ActivityListing[],
  slug: string,
): AreaPageModel | null {
  return areaPagesFrom(listings).find((page) => page.slug === slug) ?? null;
}

export function areaCategoryFrom(
  listings: readonly ActivityListing[],
  neighbourhoodId: string,
  slug: string,
): { readonly area: AreaPageModel; readonly category: AreaCategoryPage } | null {
  const area = areaPageFrom(listings, neighbourhoodId);
  const category = area?.categories.find((item) => item.slug === slug) ?? null;
  if (!area || !category) {
    return null;
  }
  return { area, category };
}

function openListings(listings: readonly ActivityListing[]): readonly ActivityListing[] {
  const openAreaIds = new Set(
    homeWizardChoices.neighbourhoods
      .filter((item) => isOpenNeighbourhood(item.id))
      .map((item) => item.areaId),
  );
  return listings.filter((listing) => openAreaIds.has(listing.location.areaId));
}

function isFreeListing(listing: ActivityListing): boolean {
  const pricing = listing.pricing;
  if (!pricing) {
    return false;
  }
  return pricing.pricingType === 'free' || pricing.amount === 0;
}

function ageOverlaps(
  listing: ActivityListing,
  minAge: number,
  maxAge: number,
): boolean {
  const { ageMin, ageMax } = listing.activity;
  if (ageMin === null && ageMax === null) {
    return false;
  }
  const low = ageMin ?? ageMax ?? 0;
  const high = ageMax ?? ageMin ?? 0;
  return low <= maxAge && high >= minAge;
}

/**
 * Free and age pages. Only listings in an open neighbourhood count, and a
 * page exists once three of them match.
 */
export function collectionPagesFrom(
  listings: readonly ActivityListing[],
): readonly CollectionPageModel[] {
  const pool = openListings(listings);
  const pages: CollectionPageModel[] = [];
  const free = pool.filter(isFreeListing);
  if (free.length >= COLLECTION_PAGE_MIN_LISTINGS) {
    pages.push({
      slug: 'free',
      labels: { en: 'Free', 'zh-HK': '免費' },
      listings: free,
    });
  }
  for (const group of homeWizardChoices.ageGroups) {
    const matched = pool.filter((listing) => ageOverlaps(listing, group.minAge, group.maxAge));
    if (matched.length < COLLECTION_PAGE_MIN_LISTINGS) {
      continue;
    }
    pages.push({
      slug: `age-${group.id}`,
      labels: group.labels,
      listings: matched,
    });
  }
  return pages;
}

export function collectionPageFrom(
  listings: readonly ActivityListing[],
  slug: string,
): CollectionPageModel | null {
  return collectionPagesFrom(listings).find((page) => page.slug === slug) ?? null;
}

/** Neighbourhood label for a listing, when the area id is one we know. */
export function neighbourhoodLabelForArea(areaId: string, locale: 'en' | 'zh-HK'): string | null {
  const match = homeWizardChoices.neighbourhoods.find((item) => item.areaId === areaId);
  if (!match) {
    return null;
  }
  return locale === 'zh-HK' && match.labels['zh-HK'].trim() !== ''
    ? match.labels['zh-HK']
    : match.labels.en;
}

export function knownNeighbourhood(id: string): boolean {
  return neighbourhoodById(id) !== null;
}
