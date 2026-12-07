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
  'guides',
  'organisers',
  'privacy',
  'search',
  'terms',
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

function pathFor(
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

/**
 * Paths for the listings the build exports.
 * `/{organiser}/{area}/{activity}/`, or `/{organiser}/{area}/` when that
 * organiser has one activity there and the activity name starts with the
 * organiser's name. A slug kept from the previous build stays put.
 */
export function activityPathsFor(
  listings: readonly ActivityListing[],
  previous?: ReadonlyMap<string, ActivityPath>,
  previousOrgSlugs?: ReadonlyMap<string, string>,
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
    const collapsed = group.length === 1
      && nameStartsWithOrg(englishSlug(listingTitle('en', group[0])), orgSlug);
    const used = new Set<string>();
    if (!collapsed && previous) {
      for (const listing of group) {
        const previousPath = previous.get(listing.activity.id);
        if (
          !previousPath?.orgSlug
          || previousPath.orgSlug !== orgSlug
          || previousPath.areaSlug !== areaSlug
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
      const activitySlug = collapsed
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

interface PathTable {
  readonly kinds?: unknown;
  readonly orgs?: unknown;
  readonly areas?: unknown;
  readonly orgIds?: unknown;
  readonly paths?: unknown;
  readonly activityPages?: unknown;
}

function asPathTable(payload: unknown): PathTable | null {
  if (!payload || typeof payload !== 'object') {
    return null;
  }
  const record = payload as PathTable;
  if (record.activityPages && typeof record.activityPages === 'object') {
    return asPathTable(record.activityPages);
  }
  return record;
}

function stringList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item) => typeof item === 'string') : [];
}

function pathFromString(pathname: string): ActivityPath | null {
  const bits = pathname.split('/').filter(Boolean);
  if (bits.length === 3 && isKindPageSlug(bits[0])) {
    return {
      kindSlug: bits[0],
      orgSlug: '',
      areaSlug: bits[1],
      activitySlug: bits[2],
      pathname,
    };
  }
  if ((bits.length === 2 || bits.length === 3) && !isKindPageSlug(bits[0])) {
    return {
      kindSlug: 'classes',
      orgSlug: bits[0],
      areaSlug: bits[1],
      activitySlug: bits[2] ?? '',
      pathname,
    };
  }
  return null;
}

/**
 * Expand `activity-pages.json`. The current table stores organisers.
 * The previous table stored kinds (`/classes/stanley/sailing`) and is
 * still read, but those slugs are not reused.
 */
export function activityPathsFromPayload(payload: unknown): ReadonlyMap<string, ActivityPath> {
  const record = asPathTable(payload);
  const raw = record?.paths;
  if (!record || !raw || typeof raw !== 'object') {
    return new Map();
  }
  const orgs = stringList(record.orgs);
  const kinds = stringList(record.kinds);
  const areas = stringList(record.areas);
  const paths = new Map<string, ActivityPath>();
  for (const [id, value] of Object.entries(raw)) {
    const path = pathFromEncoded(value, orgs, kinds, areas);
    if (path) {
      paths.set(id, path);
    }
  }
  return paths;
}

function pathFromEncoded(
  value: unknown,
  orgs: readonly string[],
  kinds: readonly string[],
  areas: readonly string[],
): ActivityPath | null {
  if (typeof value === 'string' && value.startsWith('/')) {
    return pathFromString(value);
  }
  if (!Array.isArray(value) || typeof value[1] !== 'number') {
    return null;
  }
  const area = areas[value[1]];
  if (!area || typeof value[0] !== 'number') {
    return null;
  }
  if (orgs.length > 0 && (value.length === 2 || value.length === 3)) {
    const org = orgs[value[0]];
    const activitySlug = value.length === 3 && typeof value[2] === 'string' ? value[2] : '';
    if (!org) {
      return null;
    }
    return pathFor('classes', org, area, activitySlug);
  }
  if (value.length === 3 && typeof value[2] === 'string') {
    const kind = kinds[value[0]];
    if (!kind || !isKindPageSlug(kind)) {
      return null;
    }
    return {
      kindSlug: kind,
      orgSlug: '',
      areaSlug: area,
      activitySlug: value[2],
      pathname: `/${kind}/${area}/${value[2]}`,
    };
  }
  return null;
}

/** Organiser id to slug, from the `orgIds` map stored with the path table. */
export function organiserSlugsFromPayload(payload: unknown): ReadonlyMap<string, string> {
  const record = asPathTable(payload);
  const orgs = stringList(record?.orgs);
  const raw = record?.orgIds;
  if (!raw || typeof raw !== 'object') {
    return new Map();
  }
  const slugs = new Map<string, string>();
  for (const [id, index] of Object.entries(raw)) {
    if (typeof index === 'number' && orgs[index]) {
      slugs.set(id, orgs[index]);
    }
  }
  return slugs;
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
