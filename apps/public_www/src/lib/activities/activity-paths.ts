import { homeWizardChoices, type WizardNeighbourhoodOption } from '@/lib/home-wizard/choices';
import { localizePath } from '@/lib/locale-routing';
import type { Locale } from '@/content/locales';

import { kindPageForKind, KIND_PAGES, type KindPageSlug } from './kind-pages';
import { listingOrgName, listingTitle } from './listing-utils';
import type { ActivityListing } from './types';

/** One path segment. Long names are cut on a hyphen when there is one. */
export const ACTIVITY_SLUG_MAX_LENGTH = 80;

export interface ActivityPath {
  readonly kindSlug: KindPageSlug;
  readonly areaSlug: string;
  readonly activitySlug: string;
  /** Without a locale: `/classes/stanley/saturday-sailing`. */
  readonly pathname: string;
}

const areaSlugByAreaId = new Map<string, string>();
const neighbourhoodByAreaSlug = new Map<string, WizardNeighbourhoodOption>();

function rememberAreaSlug(areaId: string, slug: string, neighbourhood: WizardNeighbourhoodOption): void {
  areaSlugByAreaId.set(areaId, slug);
  neighbourhoodByAreaSlug.set(slug, neighbourhood);
}

function loadAreaSlugs(): void {
  if (areaSlugByAreaId.size > 0) {
    return;
  }
  const used = new Set<string>();
  for (const neighbourhood of homeWizardChoices.neighbourhoods) {
    const base = englishSlug(neighbourhood.labels.en) || 'area';
    let slug = base;
    if (used.has(slug)) {
      slug = `${base}-${englishSlug(neighbourhood.id) || 'area'}`;
    }
    used.add(slug);
    rememberAreaSlug(neighbourhood.areaId, slug, neighbourhood);
  }
}

/** Lowercase English words. An empty string means the name had no Latin letters. */
export function englishSlug(value: string): string {
  const ascii = value.normalize('NFKD').replace(/\p{M}/gu, '');
  const slug = ascii
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (slug.length <= ACTIVITY_SLUG_MAX_LENGTH) {
    return slug;
  }
  const cut = slug.slice(0, ACTIVITY_SLUG_MAX_LENGTH);
  const hyphen = cut.lastIndexOf('-');
  return (hyphen > 40 ? cut.slice(0, hyphen) : cut).replace(/-+$/g, '');
}

/** Eight letters of the id, so two identical names can still have different paths. */
export function activityShortId(id: string): string {
  const compact = id.replace(/-/g, '').toLowerCase();
  if (/^[a-f0-9]{8,}$/.test(compact)) {
    return compact.slice(0, 8);
  }
  return englishSlug(id).slice(0, 8) || 'activity';
}

export function isKindPageSlug(value: string): value is KindPageSlug {
  return KIND_PAGES.some((page) => page.slug === value);
}

export function areaSlugForAreaId(areaId: string): string | null {
  loadAreaSlugs();
  return areaSlugByAreaId.get(areaId) ?? null;
}

export function neighbourhoodForAreaSlug(slug: string): WizardNeighbourhoodOption | null {
  loadAreaSlugs();
  return neighbourhoodByAreaSlug.get(slug) ?? null;
}

function kindSlugFor(listing: ActivityListing): KindPageSlug {
  return kindPageForKind(listing.activity.kind)?.slug ?? 'classes';
}

function areaSlugFor(listing: ActivityListing): string {
  return areaSlugForAreaId(listing.location.areaId) ?? 'other';
}

function baseSlug(listing: ActivityListing): string {
  return (
    englishSlug(listingTitle('en', listing))
    || englishSlug(listingOrgName('en', listing))
    || activityShortId(listing.activity.id)
  );
}

/** Name, then the organiser when the name is shared, then a short id. */
function disambiguatedSlug(listing: ActivityListing, base: string): string {
  const org = englishSlug(listingOrgName('en', listing));
  const withOrg = org && org !== base ? englishSlug(`${base}-${org}`) : '';
  return withOrg || `${base}-${activityShortId(listing.activity.id)}`;
}

function countValues(values: readonly string[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const value of values) {
    counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  return counts;
}

/**
 * Paths for the listings the build exports. The same English name in one
 * kind and area uses the organiser; a remaining tie adds the short id.
 */
export function activityPathsFor(
  listings: readonly ActivityListing[],
): ReadonlyMap<string, ActivityPath> {
  const groups = new Map<string, ActivityListing[]>();
  for (const listing of listings) {
    const key = `${kindSlugFor(listing)}\n${areaSlugFor(listing)}`;
    const group = groups.get(key) ?? [];
    group.push(listing);
    groups.set(key, group);
  }

  const paths = new Map<string, ActivityPath>();
  for (const [key, group] of groups) {
    const [kindSlug, areaSlug] = key.split('\n') as [KindPageSlug, string];
    const bases = group.map(baseSlug);
    const baseCounts = countValues(bases);
    const chosen = group.map((listing, index) => {
      const base = bases[index] ?? activityShortId(listing.activity.id);
      return (baseCounts.get(base) ?? 0) > 1 ? disambiguatedSlug(listing, base) : base;
    });
    const chosenCounts = countValues(chosen);
    group.forEach((listing, index) => {
      let activitySlug = chosen[index] ?? activityShortId(listing.activity.id);
      if ((chosenCounts.get(activitySlug) ?? 0) > 1) {
        activitySlug = `${activitySlug}-${activityShortId(listing.activity.id)}`;
      }
      paths.set(listing.activity.id, {
        kindSlug,
        areaSlug,
        activitySlug,
        pathname: `/${kindSlug}/${areaSlug}/${activitySlug}`,
      });
    });
  }
  return paths;
}

export function kindLandingPath(locale: Locale, kindSlug: string): string {
  return localizePath(`/${kindSlug}`, locale);
}

export function kindAreaPath(locale: Locale, kindSlug: string, areaSlug: string): string {
  return localizePath(`/${kindSlug}/${areaSlug}`, locale);
}

export function areaActivitiesPath(locale: Locale, areaSlug: string): string {
  return localizePath(`/activities/${areaSlug}`, locale);
}

export function areaTopicPath(locale: Locale, areaSlug: string, topicSlug: string): string {
  return localizePath(`/activities/${areaSlug}/${topicSlug}`, locale);
}
