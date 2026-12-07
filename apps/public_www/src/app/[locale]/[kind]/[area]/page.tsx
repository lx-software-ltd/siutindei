import type { Metadata } from 'next';

import { DirectoryLanding } from '@/components/pages/directory-landing';
import { formatContentTemplate } from '@/content/content-field-utils';
import { SUPPORTED_LOCALES } from '@/content/locales';
import { areaSlugForAreaId, isKindPageSlug, kindAreaPath, neighbourhoodForAreaSlug } from '@/lib/activities/activity-paths';
import { AREA_PAGE_INDEX_MIN_LISTINGS, areaPageBySlug } from '@/lib/activities/area-pages';
import {
  catalogueKindAreaParams,
  catalogueListings,
  EXPORT_PLACEHOLDER_ID,
  listingsForKindPage,
} from '@/lib/activities/catalogue-snapshot';
import { KIND_PAGES } from '@/lib/activities/kind-pages';
import { DEFAULT_SEARCH_FILTERS } from '@/lib/activities/search-params';
import { isOpenNeighbourhood } from '@/lib/activities/open-areas';
import { labelForLocale } from '@/lib/home-wizard/choices';
import { resolveLocalePageContext } from '@/lib/locale-page';
import { localizePath } from '@/lib/locale-routing';
import { ROUTES } from '@/lib/routes';
import { buildLocalizedMetadata } from '@/lib/seo';
import { getSiteConfig } from '@/lib/site-config';

interface KindAreaRouteProps {
  params: Promise<{ locale: string; kind: string; area: string }>;
}

export const dynamicParams = false;

export function generateStaticParams() {
  const pairs = catalogueKindAreaParams();
  const exported =
    pairs.length > 0 ? pairs : [{ kind: EXPORT_PLACEHOLDER_ID, area: EXPORT_PLACEHOLDER_ID }];
  return SUPPORTED_LOCALES.flatMap((locale) => exported.map((pair) => ({ locale, ...pair })));
}

async function resolve(params: KindAreaRouteProps['params']) {
  const { locale: localeParam, kind, area } = await params;
  const context = await resolveLocalePageContext(Promise.resolve({ locale: localeParam }));
  const kindPage = KIND_PAGES.find((page) => page.slug === kind) ?? null;
  const neighbourhood = neighbourhoodForAreaSlug(area);
  const areaPage = areaPageBySlug(catalogueListings(), area);
  const category = areaPage?.categories.find((item) => item.slug === kind) ?? null;
  const open = neighbourhood !== null && isOpenNeighbourhood(neighbourhood.id) && category !== null;
  const listings = kindPage
    ? listingsForKindPage(catalogueListings(), kindPage.kind).filter(
        (listing) => (areaSlugForAreaId(listing.location.areaId) ?? 'other') === area,
      )
    : [];
  const kindLabel = kindPage ? labelForLocale(kindPage.labels, context.locale) : kind;
  const areaLabel = neighbourhood ? labelForLocale(neighbourhood.labels, context.locale) : area;
  return { ...context, kind, area, kindPage, neighbourhood, open, listings, kindLabel, areaLabel };
}

export async function generateMetadata({ params }: KindAreaRouteProps): Promise<Metadata> {
  const { locale, content, kind, area, open, listings, kindLabel, areaLabel } = await resolve(params);
  const values = {
    category: kindLabel,
    categoryLower: kindLabel.toLocaleLowerCase(locale),
    place: areaLabel,
    placeFull: areaLabel,
    count: listings.length,
  };
  return buildLocalizedMetadata({
    locale,
    path: `/${kind}/${area}`,
    title: formatContentTemplate(content.seo.activityCategory.titleTemplate, values),
    description: formatContentTemplate(content.seo.activityCategory.descriptionTemplate, values),
    siteName: getSiteConfig().siteName,
    socialImage: {
      url: content.seo.defaultSocialImage,
      alt: content.seo.defaultSocialImageAlt,
    },
    robots: {
      index: open && isKindPageSlug(kind) && listings.length >= AREA_PAGE_INDEX_MIN_LISTINGS,
      follow: true,
    },
  });
}

export default async function KindAreaPage({ params }: KindAreaRouteProps) {
  const { locale, content, kind, area, kindPage, neighbourhood, listings, kindLabel, areaLabel } =
    await resolve(params);
  if (!kindPage) {
    return null;
  }
  const path = kindAreaPath(locale, kind, area);
  const kindPath = localizePath(`/${kind}`, locale);
  return (
    <DirectoryLanding
      locale={locale}
      content={content}
      heading={kindLabel}
      intro={formatContentTemplate(content.directory.collectionIntroTemplate, {
        count: listings.length,
        collectionLower: kindLabel.toLocaleLowerCase(locale),
      })}
      path={path}
      breadcrumbs={[
        { label: content.activityDetail.homeLabel, href: localizePath(ROUTES.home, locale) },
        { label: content.activityDetail.searchLabel, href: localizePath(ROUTES.activities, locale) },
        { label: kindLabel, href: kindPath },
      ]}
      current={{ label: areaLabel, href: path }}
      listings={listings}
      searchFilters={{
        ...DEFAULT_SEARCH_FILTERS,
        kind: kindPage.kind,
        regionId: neighbourhood?.regionId ?? null,
        neighbourhoodId: neighbourhood?.id ?? null,
      }}
    />
  );
}
