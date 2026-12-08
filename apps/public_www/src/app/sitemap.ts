import type { MetadataRoute } from 'next';

import legalContent from '@/content/legal/en.json';
import { DEFAULT_LOCALE, SUPPORTED_LOCALES } from '@/content/locales';
import { isKindPageSlug } from '@/lib/activities/activity-paths';
import { AREA_PAGE_INDEX_MIN_LISTINGS, areaPagesFrom, collectionPagesFrom } from '@/lib/activities/area-pages';
import {
  activityPathFor,
  catalogueCategories,
  catalogueListings,
  catalogueOrganiserPages,
  latestUpdate,
} from '@/lib/activities/catalogue-snapshot';
import {
  activityIsIndexable,
  organiserAreaIsIndexable,
  organiserIsIndexable,
} from '@/lib/activities/organiser-pages';
import { guideLanguagePaths, guideParams, guidePath } from '@/lib/guides';
import { localizePath } from '@/lib/locale-routing';
import { INDEXED_ROUTE_PATHS, ROUTES } from '@/lib/routes';
import { getSiteOrigin } from '@/lib/seo';

export const dynamic = 'force-static';

function parseDate(value: string): Date | null {
  const time = Date.parse(value);
  return Number.isFinite(time) ? new Date(time) : null;
}

function entriesFor(
  siteOrigin: string,
  path: string,
  lastModified: Date | null,
): MetadataRoute.Sitemap {
  const languages = Object.fromEntries([
    ...SUPPORTED_LOCALES.map((locale) => [locale, `${siteOrigin}${localizePath(path, locale)}`]),
    ['x-default', `${siteOrigin}${localizePath(path, DEFAULT_LOCALE)}`],
  ]);
  return SUPPORTED_LOCALES.map((locale) => ({
    url: `${siteOrigin}${localizePath(path, locale)}`,
    ...(lastModified ? { lastModified } : {}),
    alternates: { languages },
  }));
}

export default function sitemap(): MetadataRoute.Sitemap {
  const siteOrigin = getSiteOrigin();
  const listings = catalogueListings();
  const catalogueUpdated = latestUpdate(listings);
  const legalUpdated = parseDate(legalContent.lastUpdated);

  const brandPages = INDEXED_ROUTE_PATHS.filter(
    (path) => path !== ROUTES.activities || listings.length > 0,
  ).flatMap((path) => {
    const lastModified =
      path === ROUTES.privacy || path === ROUTES.terms
        ? legalUpdated
        : path === ROUTES.home || path === ROUTES.activities
          ? catalogueUpdated
          : null;
    return entriesFor(siteOrigin, path, lastModified);
  });
  const landingPages = catalogueCategories().flatMap((category) =>
    entriesFor(
      siteOrigin,
      isKindPageSlug(category.typeId)
        ? `/${category.typeId}`
        : `${ROUTES.activities}/${category.typeId}`,
      latestUpdate(category.listings),
    ),
  );
  const activityPages = listings.flatMap((listing) => {
    if (!activityIsIndexable(listing)) {
      return [];
    }
    const pathname = activityPathFor(listing.activity.id)?.pathname;
    return pathname ? entriesFor(siteOrigin, pathname, latestUpdate([listing])) : [];
  });
  const organiserDirectoryPages = catalogueOrganiserPages().flatMap((organiser) => [
    ...(organiserIsIndexable(organiser)
      ? entriesFor(siteOrigin, `/${organiser.orgSlug}`, latestUpdate(organiser.listings))
      : []),
    ...organiser.areas.flatMap((area) =>
      organiserAreaIsIndexable(organiser, area) && !area.collapsedActivityId
        ? entriesFor(
            siteOrigin,
            `/${organiser.orgSlug}/${area.areaSlug}`,
            latestUpdate(area.listings),
          )
        : [],
    ),
  ]);
  const guidePages = guideParams().map((guide) => {
    const relative = guideLanguagePaths(guide.slug) ?? {};
    return {
      url: `${siteOrigin}${guidePath(guide.locale, guide.slug)}`,
      alternates: {
        languages: Object.fromEntries(
          Object.entries(relative).map(([locale, path]) => [locale, `${siteOrigin}${path}`]),
        ),
      },
    };
  });
  const areaPages = areaPagesFrom(listings).flatMap((area) => [
    ...(area.listings.length >= AREA_PAGE_INDEX_MIN_LISTINGS
      ? entriesFor(
          siteOrigin,
          `${ROUTES.activities}/${area.slug}`,
          latestUpdate(area.listings),
        )
      : []),
    ...area.categories.flatMap((category) =>
      category.listings.length >= AREA_PAGE_INDEX_MIN_LISTINGS
        ? entriesFor(
            siteOrigin,
            isKindPageSlug(category.slug)
              ? `/${category.slug}/${area.slug}`
              : `${ROUTES.activities}/${area.slug}/${category.slug}`,
            latestUpdate(category.listings),
          )
        : [],
    ),
  ]);
  const collectionPages = collectionPagesFrom(listings).flatMap((page) =>
    entriesFor(siteOrigin, `${ROUTES.collections}/${page.slug}`, latestUpdate(page.listings)),
  );
  const botPage = [{ url: `${siteOrigin}${ROUTES.bot}/` }];
  return [
    ...brandPages,
    ...guidePages,
    ...landingPages,
    ...areaPages,
    ...collectionPages,
    ...organiserDirectoryPages,
    ...activityPages,
    ...botPage,
  ];
}
