import type { Locale } from '@/content/locales';
import { labelForLocale } from '@/lib/home-wizard/choices';
import { localizePath } from '@/lib/locale-routing';
import { ROUTES } from '@/lib/routes';

import {
  isKindPageSlug,
  neighbourhoodForAreaSlug,
  organiserAreaPath,
  organiserPath,
} from './activity-paths';
import { listingVenues } from './group-listings';
import {
  categoryLabelForListing,
  isCatchAllAgeRange,
  listingAgeLabel,
  placeLabelForLocation,
  shortPlaceLabel,
} from './listing-facts';
import {
  isTemplateDescription,
  listingOrgName,
  listingTitle,
  pickTranslation,
} from './listing-utils';
import { buildSearchPageHref } from './map-search-url';
import {
  organiserAreaCanonicalPath,
  organiserCanonicalPath,
  type OrganiserPage,
} from './organiser-pages';
import { DEFAULT_SEARCH_FILTERS } from './search-params';
import type { ActivityListing, SearchPricing } from './types';

export interface ActivityBreadcrumbItem {
  readonly label: string;
  readonly href: string;
}

interface BreadcrumbCopy {
  readonly homeLabel: string;
  readonly searchLabel: string;
}

/**
 * Home, then the organiser. A pre-rendered path adds the area when this
 * activity has its own slug. The `?id=` page uses the same organiser trail
 * and links the organiser to a search of their activities.
 */
export function activityBreadcrumbItems(
  locale: Locale,
  listing: ActivityListing,
  copy: BreadcrumbCopy,
  _landingTypeIds: readonly string[],
  pathname?: string | null,
): readonly ActivityBreadcrumbItem[] {
  const bits = (pathname ?? '').split('/').filter(Boolean);
  const onOrganiserPath = bits.length >= 2 && !isKindPageSlug(bits[0]);
  const orgSlug = onOrganiserPath ? bits[0] : '';
  const areaSlug = onOrganiserPath ? bits[1] : '';
  const activitySlug = onOrganiserPath ? (bits[2] ?? '') : '';
  const orgName = listingOrgName(locale, listing);
  const title = listingTitle(locale, listing);
  const items: ActivityBreadcrumbItem[] = [
    { label: copy.homeLabel, href: localizePath(ROUTES.home, locale) },
  ];
  const collapsed = onOrganiserPath && activitySlug === '';
  if (!(collapsed && orgName === title)) {
    items.push({
      label: orgName,
      href: orgSlug
        ? organiserPath(locale, orgSlug)
        : buildSearchPageHref(
            locale,
            { ...DEFAULT_SEARCH_FILTERS, organizationId: listing.organization.id },
            { view: 'list' },
          ),
    });
  }
  if (activitySlug && orgSlug) {
    const neighbourhood = neighbourhoodForAreaSlug(areaSlug);
    items.push({
      label: neighbourhood ? labelForLocale(neighbourhood.labels, locale) : areaSlug,
      href: organiserAreaPath(locale, orgSlug, areaSlug),
    });
  }
  return items;
}

/**
 * Crumbs for a pre-rendered activity. Each link goes to that page's
 * canonical URL. A crumb that would point at this page, or repeat its
 * title, is left off. The area crumb is only there when the organiser
 * has another area and this URL is not the activity itself.
 */
export function organiserActivityBreadcrumbs(
  locale: Locale,
  listing: ActivityListing,
  copy: BreadcrumbCopy,
  pathname: string,
  organiser: OrganiserPage,
  pathnameOf: (activityId: string) => string,
): readonly ActivityBreadcrumbItem[] {
  const bits = pathname.split('/').filter(Boolean);
  const areaSlug = bits[1] ?? '';
  const activitySlug = bits[2] ?? '';
  const title = listingTitle(locale, listing);
  const orgName = listingOrgName(locale, listing);
  const items: ActivityBreadcrumbItem[] = [
    { label: copy.homeLabel, href: localizePath(ROUTES.home, locale) },
  ];
  const orgCanonical = organiserCanonicalPath(organiser, pathnameOf);
  if (orgCanonical !== pathname && orgName !== title) {
    items.push({ label: orgName, href: localizePath(orgCanonical, locale) });
  }
  const area = organiser.areas.find((item) => item.areaSlug === areaSlug);
  if (area && !area.collapsedActivityId && organiser.areas.length > 1 && activitySlug) {
    const areaCanonical = organiserAreaCanonicalPath(organiser, area, pathnameOf);
    const neighbourhood = neighbourhoodForAreaSlug(areaSlug);
    if (areaCanonical !== pathname) {
      items.push({
        label: neighbourhood ? labelForLocale(neighbourhood.labels, locale) : areaSlug,
        href: localizePath(areaCanonical, locale),
      });
    }
  }
  return items;
}

export function listingDescription(locale: Locale, listing: ActivityListing): string {
  if (isTemplateDescription(listing)) {
    return '';
  }
  return pickTranslation(
    locale,
    listing.activity.description ?? '',
    listing.activity.descriptionTranslations,
  ).trim();
}

function firstSentence(text: string): string {
  const match = /^(.+?[.!?。！？])(\s|$)/u.exec(text);
  return (match ? match[1] : text).trim();
}

function truncate(text: string, maxLength: number): string {
  if (text.length <= maxLength) {
    return text;
  }
  const cut = text.slice(0, maxLength - 1);
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > maxLength * 0.6 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`;
}

export const META_DESCRIPTION_MAX_LENGTH = 160;

function metaLead(locale: Locale, listing: ActivityListing): string {
  const category = categoryLabelForListing(locale, listing);
  const ages = listingAgeLabel(locale, listing);
  const place = shortPlaceLabel(locale, listing.location);
  const organisation = listingOrgName(locale, listing);
  if (locale === 'zh-HK') {
    return [
      `${place ?? ''}${category ?? ''}活動`,
      ages ? `適合${ages}` : null,
      `由${organisation}提供。`,
    ]
      .filter(Boolean)
      .join('，');
  }
  const what = [
    category ?? 'Activity',
    place ? `in ${place}` : null,
    ages ? `for ${ages.charAt(0).toLowerCase()}${ages.slice(1)}` : null,
  ]
    .filter(Boolean)
    .join(' ');
  return `${what}, run by ${organisation}.`;
}

/** "Arts and performance in Stanley for ages 4–8, run by X. <first sentence>" */
export function activityMetaDescription(locale: Locale, listing: ActivityListing): string {
  const lead = metaLead(locale, listing);
  const sentence = firstSentence(listingDescription(locale, listing));
  const separator = locale === 'zh-HK' ? '' : ' ';
  return truncate(sentence ? `${lead}${separator}${sentence}` : lead, META_DESCRIPTION_MAX_LENGTH);
}

function absolute(siteOrigin: string, href: string): string {
  return new URL(href, siteOrigin).toString();
}

export function breadcrumbStructuredData(
  siteOrigin: string,
  items: readonly ActivityBreadcrumbItem[],
  current: { readonly label: string; readonly href: string },
): Record<string, unknown> {
  const trail = [...items, current];
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: trail.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.label,
      item: absolute(siteOrigin, item.href),
    })),
  };
}

const IN_LANGUAGE: Readonly<Record<string, string>> = {
  en: 'en',
  zh: 'zh-HK',
  yue: 'zh-HK',
  'zh-HK': 'zh-HK',
};

/** Kinds that are somewhere to go rather than a course, with their schema.org type. */
const VENUE_TYPES: Readonly<Partial<Record<ActivityListing['activity']['kind'], string>>> = {
  place: 'TouristAttraction',
  eat: 'Restaurant',
  preschool: 'Preschool',
};

function venueStructuredData(
  locale: Locale,
  listing: ActivityListing,
  imageUrls: readonly string[],
  pageUrl?: string,
): Record<string, unknown> {
  const description = listingDescription(locale, listing);
  const venue = listing.location;
  return {
    '@context': 'https://schema.org',
    '@type': VENUE_TYPES[listing.activity.kind],
    name: listingTitle(locale, listing),
    ...(pageUrl ? { url: pageUrl } : {}),
    description: description || undefined,
    ...(imageUrls.length > 0 ? { image: imageUrls.slice(0, 5) } : {}),
    ...(venue.address ? { address: venue.address } : {}),
    ...(venue.lat !== null && venue.lng !== null
      ? { geo: { '@type': 'GeoCoordinates', latitude: venue.lat, longitude: venue.lng } }
      : {}),
    ...(listing.activity.kind === 'place' && listing.pricing?.pricingType === 'free'
      ? { isAccessibleForFree: true }
      : {}),
  };
}

function offerStructuredData(
  pricing: SearchPricing,
  pageUrl?: string,
): Record<string, unknown> {
  const shared = {
    priceCurrency: pricing.currency.toUpperCase(),
    ...(pageUrl ? { url: pageUrl } : {}),
  };
  if (pricing.amountMax != null && pricing.amountMax > pricing.amount) {
    return {
      '@type': 'AggregateOffer',
      lowPrice: pricing.amount,
      highPrice: pricing.amountMax,
      ...shared,
    };
  }
  return {
    '@type': 'Offer',
    price: pricing.amount,
    ...shared,
  };
}

export function activityStructuredData(
  locale: Locale,
  listing: ActivityListing,
  imageUrls: readonly string[],
  pageUrl?: string,
): Record<string, unknown> {
  const description = listingDescription(locale, listing);
  const { ageMin, ageMax } = listing.activity;
  const venues = listingVenues(listing);
  const languages = [
    ...new Set(
      venues
        .flatMap((variant) => variant.schedule?.languages ?? [])
        .map((language) => IN_LANGUAGE[language] ?? language),
    ),
  ];
  const category = categoryLabelForListing(locale, listing);
  if (VENUE_TYPES[listing.activity.kind]) {
    return venueStructuredData(locale, listing, imageUrls, pageUrl);
  }
  return {
    '@context': 'https://schema.org',
    '@type': 'Course',
    name: listingTitle(locale, listing),
    ...(pageUrl ? { url: pageUrl } : {}),
    description: description || undefined,
    ...(category ? { about: category } : {}),
    provider: { '@type': 'Organization', name: listingOrgName(locale, listing) },
    ...(imageUrls.length > 0 ? { image: imageUrls.slice(0, 5) } : {}),
    ...(languages.length > 0 ? { inLanguage: languages } : {}),
    ...((ageMin !== null || ageMax !== null) && !isCatchAllAgeRange(ageMin, ageMax)
      ? {
          audience: {
            '@type': 'PeopleAudience',
            ...(ageMin !== null ? { suggestedMinAge: ageMin } : {}),
            ...(ageMax !== null ? { suggestedMaxAge: ageMax } : {}),
          },
        }
      : {}),
    hasCourseInstance: venues.map((variant) => ({
      '@type': 'CourseInstance',
      courseMode: 'onsite',
      ...(variant.schedule?.startsOn ? { startDate: variant.schedule.startsOn } : {}),
      ...(variant.schedule?.endsOn ? { endDate: variant.schedule.endsOn } : {}),
      location: {
        '@type': 'Place',
        name: variant.location.name ?? placeLabelForLocation(locale, variant.location) ?? undefined,
        ...(variant.location.address ? { address: variant.location.address } : {}),
        ...(variant.location.lat !== null && variant.location.lng !== null
          ? {
              geo: {
                '@type': 'GeoCoordinates',
                latitude: variant.location.lat,
                longitude: variant.location.lng,
              },
            }
          : {}),
      },
    })),
    ...(listing.pricing
      ? { offers: offerStructuredData(listing.pricing, pageUrl) }
      : {}),
  };
}

/** JSON for an inline `<script type="application/ld+json">` text child. */
export function serializeJsonLd(value: unknown): string {
  return JSON.stringify(value).replaceAll('<', '\\u003c');
}
