import { homeWizardChoices, type WizardNeighbourhoodOption } from '@/lib/home-wizard/choices';
import { localizePath } from '@/lib/locale-routing';
import type { Locale } from '@/content/locales';

import { kindPageForKind, KIND_PAGES, type KindPageSlug } from './kind-pages';
import { listingOrgName, listingTitle } from './listing-utils';
import type { ActivityListing, ListingKind } from './types';

/** One activity path segment. Long names are cut on a hyphen when there is one. */
export const ACTIVITY_SLUG_MAX_LENGTH = 80;

/** Organiser slugs stop at a word boundary around this length. */
export const ORG_SLUG_MAX_LENGTH = 40;

export interface ActivityPath {
  readonly kindSlug: KindPageSlug;
  readonly orgSlug: string;
  /** Empty for a path read from the previous three-part table. */
  readonly areaSlug: string;
  /** Empty when the activity page is `/{org}/{area}/`. */
  readonly activitySlug: string;
  /** Without a locale: `/harbour-club/stanley/saturday-sailing`. */
  readonly pathname: string;
}

/**
 * First path segment under the locale. An organiser slug must not be one
 * of these, or it would take the place of a site page.
 */
export const RESERVED_ORG_SLUGS = new Set<string>([
  'about',
  'activities',
  'activity',
  'areas',
  'bot',
  'collections',
  'favicon',
  'fixtures',
  'guides',
  'images',
  'index',
  'llms',
  'organisers',
  'privacy',
  'robots',
  'search',
  'sitemap',
  'terms',
  '404',
  ...KIND_PAGES.map((page) => page.slug),
]);

const KIND_WORD: Record<ListingKind, string> = {
  class: 'class',
  camp: 'camp',
  place: 'place',
  preschool: 'nursery',
  eat: 'eat',
};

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
  return clipTo(slug, ACTIVITY_SLUG_MAX_LENGTH, 40);
}

/** Cut an organiser slug on a word boundary, keeping a trailing short id. */
export function clipOrgSlug(slug: string): string {
  return clipTo(slug, ORG_SLUG_MAX_LENGTH, 8);
}

function clipTo(slug: string, maxLength: number, minHead: number): string {
  if (slug.length <= maxLength) {
    return slug;
  }
  const id = /-([a-f0-9]{8})$/.exec(slug);
  const suffix = id ? id[0] : '';
  const room = maxLength - suffix.length;
  const cut = slug.slice(0, Math.max(room, 1));
  const next = slug.charAt(cut.length);
  const endedOnWord = next === '' || next === '-';
  const hyphen = cut.lastIndexOf('-');
  const head = (endedOnWord ? cut : hyphen >= minHead ? cut.slice(0, hyphen) : cut).replace(/-+$/g, '');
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

export function pathFor(
  kindSlug: KindPageSlug,
  orgSlug: string,
  areaSlug: string,
  activitySlug: string,
): ActivityPath {
  const pathname = activitySlug
    ? `/${orgSlug}/${areaSlug}/${activitySlug}`
    : `/${orgSlug}/${areaSlug}`;
  return { kindSlug, orgSlug, areaSlug, activitySlug, pathname };
}

function nameStartsWithOrg(nameSlug: string, orgSlug: string): boolean {
  return Boolean(orgSlug && nameSlug && (nameSlug === orgSlug || nameSlug.startsWith(`${orgSlug}-`)));
}

function activityBaseSlug(nameSlug: string, orgSlug: string, activityId: string): string {
  if (!nameSlug) {
    return activityShortId(activityId);
  }
  if (nameStartsWithOrg(nameSlug, orgSlug)) {
    const rest = nameSlug === orgSlug ? '' : nameSlug.slice(orgSlug.length + 1);
    if (rest) {
      return clipSlug(rest);
    }
  }
  return clipSlug(nameSlug);
}

function takeOrgSlug(used: Set<string>, orgId: string, base: string): string {
  if (base && !used.has(base) && !RESERVED_ORG_SLUGS.has(base)) {
    used.add(base);
    return base;
  }
  const slug = clipOrgSlug(`${base}-${activityShortId(orgId)}`.replace(/^-/, ''));
  used.add(slug);
  return slug;
}

function takeActivitySlug(
  used: Set<string>,
  listing: ActivityListing,
  base: string,
): string {
  if (!used.has(base)) {
    used.add(base);
    return base;
  }
  const kindWord = KIND_WORD[listing.activity.kind] ?? 'activity';
  const withKind = base === kindWord || base.endsWith(`-${kindWord}`)
    ? ''
    : clipSlug(`${base}-${kindWord}`);
  if (withKind && !used.has(withKind)) {
    used.add(withKind);
    return withKind;
  }
  const slug = clipSlug(`${withKind || base}-${activityShortId(listing.activity.id)}`);
  used.add(slug);
  return slug;
}

function assignOrgSlugs(
  listings: readonly ActivityListing[],
  previousOrgSlugs: ReadonlyMap<string, string> | undefined,
): ReadonlyMap<string, string> {
  const byOrg = new Map<string, ActivityListing>();
  for (const listing of listings) {
    const current = byOrg.get(listing.organization.id);
    if (!current || listing.activity.id < current.activity.id) {
      byOrg.set(listing.organization.id, listing);
    }
  }
  const ids = [...byOrg.keys()].sort();
  const slugs = new Map<string, string>();
  const used = new Set<string>();
  for (const id of ids) {
    const previous = previousOrgSlugs?.get(id);
    if (previous && !used.has(previous) && !RESERVED_ORG_SLUGS.has(previous)) {
      used.add(previous);
      slugs.set(id, previous);
    }
  }
  // A departed organiser keeps its slug, so a new one with the same name does not take it.
  if (previousOrgSlugs) {
    for (const [id, slug] of previousOrgSlugs) {
      if (byOrg.has(id) || !slug || used.has(slug) || RESERVED_ORG_SLUGS.has(slug)) {
        continue;
      }
      used.add(slug);
    }
  }
  for (const id of ids) {
    if (slugs.has(id)) {
      continue;
    }
    const listing = byOrg.get(id);
    if (!listing) {
      continue;
    }
    const base = clipOrgSlug(englishSlug(listingOrgName('en', listing))) || activityShortId(id);
    slugs.set(id, takeOrgSlug(used, id, base));
  }
  return slugs;
}

function samePlace(path: ActivityPath | undefined, orgSlug: string, areaSlug: string): path is ActivityPath {
  return Boolean(path?.orgSlug && path.orgSlug === orgSlug && path.areaSlug === areaSlug);
}

function previouslyCollapsed(
  group: readonly ActivityListing[],
  previous: ReadonlyMap<string, ActivityPath> | undefined,
  orgSlug: string,
  areaSlug: string,
  retainedIds: ReadonlySet<string> | undefined,
  retained: boolean,
): ActivityListing | undefined {
  return group
    .filter((listing) => {
      const isRetained = retainedIds?.has(listing.activity.id) ?? false;
      if (isRetained !== retained) {
        return false;
      }
      const previousPath = previous?.get(listing.activity.id);
      return samePlace(previousPath, orgSlug, areaSlug) && previousPath.activitySlug === '';
    })
    .sort((left, right) => left.activity.id.localeCompare(right.activity.id))[0];
}

/**
 * Paths for the listings the build exports.
 * `/{organiser}/{area}/{activity}/`, or `/{organiser}/{area}/` when that
 * organiser has one activity there and the activity name starts with the
 * organiser's name. A published activity keeps its path: a venue that
 * already owns `/{organiser}/{area}/` keeps it when another activity is
 * added, and an activity that already has its own slug does not later
 * collapse onto the area. A slug kept from the previous build stays put.
 * `retainedIds` are activities that have left. Their slugs stay reserved,
 * and a venue URL they still own is not given to whoever is published now.
 */
export function activityPathsFor(
  listings: readonly ActivityListing[],
  previous?: ReadonlyMap<string, ActivityPath>,
  previousOrgSlugs?: ReadonlyMap<string, string>,
  retainedIds?: ReadonlySet<string>,
): ReadonlyMap<string, ActivityPath> {
  const orgSlugs = assignOrgSlugs(listings, previousOrgSlugs);
  const groups = new Map<string, ActivityListing[]>();
  for (const listing of listings) {
    const orgSlug = orgSlugs.get(listing.organization.id) ?? activityShortId(listing.organization.id);
    const key = `${orgSlug}\n${areaSlugFor(listing)}`;
    const group = groups.get(key) ?? [];
    group.push(listing);
    groups.set(key, group);
  }

  const paths = new Map<string, ActivityPath>();
  for (const [key, group] of groups) {
    const [orgSlug, areaSlug] = key.split('\n');
    const present = new Set(group.map((listing) => listing.activity.id));
    const used = new Set<string>();
    if (previous && retainedIds) {
      for (const [id, path] of previous) {
        if (!retainedIds.has(id) || present.has(id) || !samePlace(path, orgSlug, areaSlug)) {
          continue;
        }
        used.add(path.activitySlug);
      }
    }
    const owner = previouslyCollapsed(group, previous, orgSlug, areaSlug, retainedIds, false)
      ?? previouslyCollapsed(group, previous, orgSlug, areaSlug, retainedIds, true);
    const alone = group.length === 1 ? group[0] : null;
    const previousAlone = alone ? previous?.get(alone.activity.id) : undefined;
    const alreadyHasSlug = samePlace(previousAlone, orgSlug, areaSlug) && previousAlone.activitySlug !== '';
    const collapseAlone = !owner
      && alone !== null
      && !alreadyHasSlug
      && !used.has('')
      && nameStartsWithOrg(englishSlug(listingTitle('en', alone)), orgSlug);
    if (owner) {
      used.add('');
      paths.set(owner.activity.id, pathFor(kindSlugFor(owner), orgSlug, areaSlug, ''));
    }
    if (!collapseAlone && previous) {
      for (const listing of group) {
        const previousPath = previous.get(listing.activity.id);
        if (
          paths.has(listing.activity.id)
          || !samePlace(previousPath, orgSlug, areaSlug)
          || !previousPath.activitySlug
          || used.has(previousPath.activitySlug)
        ) {
          continue;
        }
        used.add(previousPath.activitySlug);
        paths.set(
          listing.activity.id,
          pathFor(kindSlugFor(listing), orgSlug, areaSlug, previousPath.activitySlug),
        );
      }
    }
    const pending = group
      .filter((listing) => !paths.has(listing.activity.id))
      .sort((left, right) => left.activity.id.localeCompare(right.activity.id));
    for (const listing of pending) {
      const activitySlug = collapseAlone
        ? ''
        : takeActivitySlug(
            used,
            listing,
            activityBaseSlug(englishSlug(listingTitle('en', listing)), orgSlug, listing.activity.id),
          );
      paths.set(listing.activity.id, pathFor(kindSlugFor(listing), orgSlug, areaSlug, activitySlug));
    }
  }
  return paths;
}

/** Pathnames of activities that left the catalogue, so a return keeps the slug. */
export function retainedActivityPathnames(
  previous: ReadonlyMap<string, ActivityPath> | undefined,
  currentIds: ReadonlySet<string>,
): Record<string, string> {
  const retained: Record<string, string> = {};
  if (!previous) {
    return retained;
  }
  for (const [id, path] of previous) {
    if (!currentIds.has(id) && path.orgSlug) {
      retained[id] = path.pathname;
    }
  }
  return retained;
}

export function kindLandingPath(locale: Locale, kindSlug: string): string {
  return localizePath(`/${kindSlug}`, locale);
}

export function kindAreaPath(locale: Locale, kindSlug: string, areaSlug: string): string {
  return localizePath(`/${kindSlug}/${areaSlug}`, locale);
}

export function organiserPath(locale: Locale, orgSlug: string): string {
  return localizePath(`/${orgSlug}`, locale);
}

export function organiserAreaPath(locale: Locale, orgSlug: string, areaSlug: string): string {
  return localizePath(`/${orgSlug}/${areaSlug}`, locale);
}

export function areaActivitiesPath(locale: Locale, areaSlug: string): string {
  return localizePath(`/activities/${areaSlug}`, locale);
}

export function areaTopicPath(locale: Locale, areaSlug: string, topicSlug: string): string {
  return localizePath(`/activities/${areaSlug}/${topicSlug}`, locale);
}
