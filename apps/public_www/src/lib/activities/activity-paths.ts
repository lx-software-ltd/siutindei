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
    if (used.has(slug) || RESERVED_AREA_SLUGS.has(slug)) {
      slug = `${base}-${englishSlug(neighbourhood.id) || 'area'}`;
    }
    used.add(slug);
    rememberAreaSlug(neighbourhood.areaId, slug, neighbourhood);
  }
}

const RESERVED_AREA_SLUGS = new Set<string>([
  'other',
  'free',
  'activities',
  'activity',
  'search',
  'guides',
  'about',
  'collections',
  ...KIND_PAGES.map((page) => page.slug),
  ...homeWizardChoices.activityTypes.map((topic) => topic.id),
]);

/** Lowercase English words. An empty string means the name had no Latin letters. */
export function englishSlug(value: string): string {
  const ascii = value.normalize('NFKD').replace(/\p{M}/gu, '').replace(/['’‘]/g, '');
  const slug = ascii
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return clipSlug(slug);
}

/** Keep the slug within 80 characters, including a trailing short id. */
export function clipSlug(slug: string): string {
  if (slug.length <= ACTIVITY_SLUG_MAX_LENGTH) {
    return slug;
  }
  const id = /-([a-f0-9]{8})$/.exec(slug);
  const suffix = id ? id[0] : '';
  const room = ACTIVITY_SLUG_MAX_LENGTH - suffix.length;
  const cut = slug.slice(0, Math.max(room, 1));
  const hyphen = cut.lastIndexOf('-');
  const head = (hyphen > 40 ? cut.slice(0, hyphen) : cut).replace(/-+$/g, '');
  return `${head}${suffix}`;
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

function pathFor(kindSlug: KindPageSlug, areaSlug: string, activitySlug: string): ActivityPath {
  return {
    kindSlug,
    areaSlug,
    activitySlug,
    pathname: `/${kindSlug}/${areaSlug}/${activitySlug}`,
  };
}

function takeSlug(used: Set<string>, listing: ActivityListing, base: string): string {
  if (!used.has(base)) {
    used.add(base);
    return base;
  }
  const org = englishSlug(listingOrgName('en', listing));
  const withOrg = org && org !== base ? clipSlug(`${base}-${org}`) : '';
  if (withOrg && !used.has(withOrg)) {
    used.add(withOrg);
    return withOrg;
  }
  const slug = clipSlug(`${withOrg || base}-${activityShortId(listing.activity.id)}`);
  used.add(slug);
  return slug;
}

/**
 * Paths for the listings the build exports. A name that is already taken in
 * the same kind and area keeps the earlier activity's slug (the smallest id,
 * or the slug from the previous build). The new one adds the organiser, then
 * a short id. A slug kept from the previous build is not shortened later.
 */
export function activityPathsFor(
  listings: readonly ActivityListing[],
  previous?: ReadonlyMap<string, ActivityPath>,
): ReadonlyMap<string, ActivityPath> {
  const groups = new Map<string, ActivityListing[]>();
  for (const listing of listings) {
    const key = `${kindSlugFor(listing)}\n${areaSlugFor(listing)}`;
    const group = groups.get(key) ?? [];
    group.push(listing);
    groups.set(key, group);
  }

  const paths = new Map<string, ActivityPath>();
  const usedByGroup = new Map<string, Set<string>>();
  for (const listing of listings) {
    const previousPath = previous?.get(listing.activity.id);
    const kindSlug = kindSlugFor(listing);
    const areaSlug = areaSlugFor(listing);
    if (!previousPath || previousPath.kindSlug !== kindSlug || previousPath.areaSlug !== areaSlug) {
      continue;
    }
    const key = `${kindSlug}\n${areaSlug}`;
    const used = usedByGroup.get(key) ?? new Set<string>();
    if (used.has(previousPath.activitySlug)) {
      continue;
    }
    used.add(previousPath.activitySlug);
    usedByGroup.set(key, used);
    paths.set(listing.activity.id, pathFor(kindSlug, areaSlug, previousPath.activitySlug));
  }

  for (const [key, group] of groups) {
    const [kindSlug, areaSlug] = key.split('\n') as [KindPageSlug, string];
    const used = usedByGroup.get(key) ?? new Set<string>();
    const pending = group
      .filter((listing) => !paths.has(listing.activity.id))
      .sort((left, right) => left.activity.id.localeCompare(right.activity.id));
    for (const listing of pending) {
      const activitySlug = takeSlug(used, listing, baseSlug(listing));
      paths.set(listing.activity.id, pathFor(kindSlug, areaSlug, activitySlug));
    }
  }
  return paths;
}

/** Expand `activity-pages.json`, either the compact form or `{ paths: { id: "/classes/..." } }`. */
export function activityPathsFromPayload(payload: unknown): ReadonlyMap<string, ActivityPath> {
  if (!payload || typeof payload !== 'object') {
    return new Map();
  }
  const record = payload as {
    kinds?: unknown;
    areas?: unknown;
    paths?: unknown;
    activityPages?: unknown;
  };
  if (record.activityPages && typeof record.activityPages === 'object') {
    return activityPathsFromPayload(record.activityPages);
  }
  const raw = record.paths;
  if (!raw || typeof raw !== 'object') {
    return new Map();
  }
  const kinds = Array.isArray(record.kinds) ? record.kinds.filter((item) => typeof item === 'string') : [];
  const areas = Array.isArray(record.areas) ? record.areas.filter((item) => typeof item === 'string') : [];
  const paths = new Map<string, ActivityPath>();
  for (const [id, value] of Object.entries(raw)) {
    const pathname = pathnameFromEncoded(value, kinds, areas);
    const bits = pathname?.split('/').filter(Boolean) ?? [];
    if (!pathname || bits.length !== 3 || !isKindPageSlug(bits[0])) {
      continue;
    }
    paths.set(id, pathFor(bits[0], bits[1], bits[2]));
  }
  return paths;
}

function pathnameFromEncoded(value: unknown, kinds: readonly string[], areas: readonly string[]): string | null {
  if (typeof value === 'string' && value.startsWith('/')) {
    return value;
  }
  if (!Array.isArray(value) || value.length !== 3 || typeof value[2] !== 'string') {
    return null;
  }
  const kind = kinds[value[0] as number];
  const area = areas[value[1] as number];
  return kind && area ? `/${kind}/${area}/${value[2]}` : null;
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
