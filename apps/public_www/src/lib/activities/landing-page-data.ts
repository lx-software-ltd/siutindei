import { formatContentTemplate } from '@/content/content-field-utils';
import type { Locale } from '@/content/locales';
import type { SiteContent } from '@/content/types';
import { joinPlaceNames, namedOpenPlace } from '@/lib/home-wizard/area-scope';

import { labelForLocale } from '@/lib/home-wizard/choices';

import { categoryLandingPath, staticActivityPath } from './activity-href';
import {
  areaActivitiesPath,
  areaSlugForAreaId,
  neighbourhoodForAreaSlug,
  organiserAreaPath,
} from './activity-paths';
import { kindPageForKind } from './kind-pages';
import { formatMonthYear, isCatchAllAgeRange, topicForListing } from './listing-facts';
import { buildSearchPageHref } from './map-search-url';
import { DEFAULT_SEARCH_FILTERS, type SearchFiltersState } from './search-params';
import { areaPagesFrom } from './area-pages';
import {
  activityPathFor,
  catalogueKindPages,
  catalogueListings,
  cataloguePathFor,
  catalogueTopicPages,
  latestUpdate,
  type CatalogueCategory,
} from './catalogue-snapshot';
import type { ActivityPath } from './activity-paths';
import { listingVariants } from './group-listings';
import { listingTitle } from './listing-utils';
import { classPriceEquivalent, formatDisplayedAmount, listingPrices } from './price-format';
import { dayLabel, toHongKongSession } from './schedule-format';
import type { ActivityListing } from './types';

export interface CategoryLink {
  readonly typeId: string;
  readonly label: string;
  readonly href: string;
  readonly count: number;
}

/** A labelled group of landing-page links: the kinds, the topics, or the areas. */
export interface CategoryLinkGroup {
  readonly id: 'kinds' | 'topics' | 'areas';
  readonly heading: string;
  readonly links: readonly CategoryLink[];
}

/**
 * The kind pages, then the topic pages, each under its own heading. On a
 * landing page the page itself is left out and its group reads "Other".
 */
export function categoryLinkGroups(
  locale: Locale,
  copy: SiteContent['activitiesPage'],
  current: CatalogueCategory | null = null,
): readonly CategoryLinkGroup[] {
  const links = (pages: readonly CatalogueCategory[]): readonly CategoryLink[] =>
    pages
      .filter((page) => page.typeId !== current?.typeId)
      .map((page) => ({
        typeId: page.typeId,
        label: labelForLocale(page.labels, locale),
        href: categoryLandingPath(locale, page.typeId),
        count: page.listings.length,
      }));
  const areas: CategoryLinkGroup = {
    id: 'areas',
    heading: copy.browseByAreaHeading,
    links: areaPagesFrom(catalogueListings()).map((page) => ({
      typeId: page.slug,
      label: labelForLocale(page.labels, locale),
      href: areaActivitiesPath(locale, page.slug),
      count: page.listings.length,
    })),
  };
  return [
    {
      id: 'kinds',
      heading: current?.pageKind === 'kind' ? copy.otherKindsHeading : copy.browseByKindHeading,
      links: links(catalogueKindPages()),
    },
    {
      id: 'topics',
      heading: current?.pageKind === 'topic' ? copy.otherTopicsHeading : copy.browseByTopicHeading,
      links: links(catalogueTopicPages()),
    },
    areas,
  ];
}

/** Kind, topic, and area links that stay inside one organiser. */
export function organiserBrowseGroups(
  locale: Locale,
  copy: SiteContent['activitiesPage'],
  listings: readonly ActivityListing[],
  organizationId: string,
  orgSlug: string,
  pathOf: (activityId: string) => ActivityPath | null = cataloguePathFor,
): readonly CategoryLinkGroup[] {
  const search = (extra: Partial<SearchFiltersState>): string =>
    buildSearchPageHref(locale, { ...DEFAULT_SEARCH_FILTERS, organizationId, ...extra }, { view: 'list' });
  const kinds = new Map<string, { label: string; count: number; kind: string }>();
  const topics = new Map<string, { label: string; count: number }>();
  const areas = new Map<string, { label: string; count: number }>();
  const collapsedAreas = new Set<string>();
  for (const listing of listings) {
    const kindPage = kindPageForKind(listing.activity.kind);
    if (kindPage) {
      const current = kinds.get(kindPage.slug) ?? {
        label: labelForLocale(kindPage.labels, locale),
        count: 0,
        kind: kindPage.kind,
      };
      kinds.set(kindPage.slug, { ...current, count: current.count + 1 });
    }
    const topic = topicForListing(listing);
    if (topic) {
      const current = topics.get(topic.id) ?? { label: labelForLocale(topic.labels, locale), count: 0 };
      topics.set(topic.id, { ...current, count: current.count + 1 });
    }
    const areaSlug = areaSlugForAreaId(listing.location.areaId);
    if (areaSlug) {
      const neighbourhood = neighbourhoodForAreaSlug(areaSlug);
      const current = areas.get(areaSlug) ?? {
        label: neighbourhood ? labelForLocale(neighbourhood.labels, locale) : areaSlug,
        count: 0,
      };
      areas.set(areaSlug, { ...current, count: current.count + 1 });
      if (pathOf(listing.activity.id)?.activitySlug === '') {
        collapsedAreas.add(areaSlug);
      }
    }
  }
  const groups: CategoryLinkGroup[] = [];
  if (kinds.size > 1) {
    groups.push({
      id: 'kinds',
      heading: copy.browseByKindHeading,
      links: [...kinds.entries()].map(([typeId, kind]) => ({
        typeId,
        label: kind.label,
        href: search({ kind: kind.kind }),
        count: kind.count,
      })),
    });
  }
  if (topics.size > 0) {
    groups.push({
      id: 'topics',
      heading: copy.browseByTopicHeading,
      links: [...topics.entries()].map(([typeId, topic]) => ({
        typeId,
        label: topic.label,
        href: search({ activityTypeIds: [typeId] }),
        count: topic.count,
      })),
    });
  }
  if (areas.size > 1) {
    groups.push({
      id: 'areas',
      heading: copy.organiserAreasHeading,
      links: [...areas.entries()].map(([areaSlug, area]) => {
        const neighbourhood = neighbourhoodForAreaSlug(areaSlug);
        const href = collapsedAreas.has(areaSlug) && area.count > 1
          ? search({
              regionId: neighbourhood?.regionId ?? null,
              neighbourhoodId: neighbourhood?.id ?? null,
            })
          : organiserAreaPath(locale, orgSlug, areaSlug);
        return {
          typeId: areaSlug,
          label: area.label,
          href,
          count: area.count,
        };
      }),
    });
  }
  return groups;
}

const HONG_KONG: Readonly<Record<Locale, string>> = { en: 'Hong Kong', 'zh-HK': '香港' };

export interface ScopePlace {
  /** "Stanley", or "Hong Kong" when the scope is not one named place. */
  readonly place: string;
  /** "Stanley, Hong Kong" / "香港赤柱". */
  readonly placeFull: string;
}

export function catalogueScopePlace(
  locale: Locale,
  copy: SiteContent['discovery'],
): ScopePlace {
  const named = namedOpenPlace(locale);
  const hongKong = HONG_KONG[locale];
  if (named.kind !== 'named') {
    return { place: hongKong, placeFull: hongKong };
  }
  const place = joinPlaceNames(named.names, {
    comma: copy.placeListComma,
    pairTemplate: copy.placePairTemplate,
    finalTemplate: copy.placeFinalTemplate,
  });
  return { place, placeFull: locale === 'zh-HK' ? `${hongKong}${place}` : `${place}, ${hongKong}` };
}

export function lowerCategory(locale: Locale, label: string): string {
  return locale === 'en' ? label.charAt(0).toLowerCase() + label.slice(1) : label;
}

export interface LandingFacts {
  readonly ages: string | null;
  readonly days: string | null;
  readonly prices: string | null;
}

/** "4 to 7 years", or "Newborn to 18 years" when the youngest class starts at birth. */
function formatLandingAges(
  low: number,
  high: number,
  copy: SiteContent['activitiesPage'],
): string {
  if (low <= 0 && high <= 0) {
    return copy.newbornLabel;
  }
  if (low <= 0) {
    return formatContentTemplate(copy.agesFromNewbornTemplate, { max: high });
  }
  return formatContentTemplate(copy.agesRangeTemplate, { min: low, max: high });
}

/**
 * Ages, weekdays, and per-class prices across the classes, from their data.
 * Other kinds have no class price or weekly times, and a catch-all age
 * range would stretch the span to "Newborn to 100 years".
 */
export function landingFacts(
  locale: Locale,
  allListings: readonly ActivityListing[],
  copy: SiteContent['activitiesPage'],
): LandingFacts {
  const listings = allListings.filter((listing) => listing.activity.kind === 'class');
  const aged = listings.filter(
    ({ activity }) =>
      activity.ageMin !== null &&
      activity.ageMax !== null &&
      !isCatchAllAgeRange(activity.ageMin, activity.ageMax),
  );
  const minimums = aged.map((listing) => listing.activity.ageMin as number);
  const maximums = aged.map((listing) => listing.activity.ageMax as number);
  const ages =
    minimums.length > 0 && maximums.length > 0
      ? formatLandingAges(Math.min(...minimums), Math.max(...maximums), copy)
      : null;

  const days = new Set<number>();
  for (const listing of listings) {
    for (const variant of listingVariants(listing)) {
      for (const entry of variant.schedule?.weeklyEntries ?? []) {
        days.add(toHongKongSession(entry).day);
      }
    }
  }
  const dayList =
    days.size === 7
      ? copy.everyDayLabel
      : [...days]
          .sort((left, right) => ((left + 6) % 7) - ((right + 6) % 7))
          .map((day) => dayLabel(locale, day, 'long'))
          .join(locale === 'zh-HK' ? '、' : ', ');

  const prices = listings
    .flatMap((listing) => listingPrices(listing))
    .map((pricing) => ({ value: classPriceEquivalent(pricing, 'class'), currency: pricing.currency }))
    .filter((price): price is { value: number; currency: string } => price.value !== null);
  const currency = prices[0]?.currency;
  const sameCurrency = prices.filter((price) => price.currency === currency);
  let priceRange: string | null = null;
  if (currency && sameCurrency.length > 0) {
    const low = Math.min(...sameCurrency.map((price) => price.value));
    const high = Math.max(...sameCurrency.map((price) => price.value));
    const lowText = formatDisplayedAmount(locale, low, currency);
    const highText = formatDisplayedAmount(locale, high, currency);
    priceRange =
      lowText === highText
        ? lowText
        : formatContentTemplate(copy.priceRangeTemplate, {
            min: lowText,
            max: highText,
          });
  }

  return { ages, days: dayList || null, prices: priceRange };
}

/** "28 listings. 6 checked by a local parent. Last updated November 2026." */
export function landingCoverage(
  locale: Locale,
  listings: readonly ActivityListing[],
  copy: SiteContent['activitiesPage'],
): string | null {
  const date = formatMonthYear(locale, latestUpdate(listings)?.toISOString());
  if (listings.length === 0 || !date) {
    return null;
  }
  const verified = listings.filter((listing) => listing.organization.parentVerified).length;
  return formatContentTemplate(
    verified > 0 ? copy.coverageTemplate : copy.coverageUnverifiedTemplate,
    { count: listings.length, verified, date },
  );
}

export function itemListStructuredData(
  siteOrigin: string,
  locale: Locale,
  name: string,
  listings: readonly ActivityListing[],
): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name,
    numberOfItems: listings.length,
    itemListElement: listings.map((listing, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: listingTitle(locale, listing),
      url: new URL(
        staticActivityPath(
          locale,
          activityPathFor(listing.activity.id)?.pathname ?? `/activity/${listing.activity.id}`,
        ),
        siteOrigin,
      ).toString(),
    })),
  };
}
