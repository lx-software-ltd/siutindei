import type { Metadata } from 'next';

import { DirectoryLanding } from '@/components/pages/directory-landing';
import {
  StaticActivityPage,
  staticActivityMetadata,
} from '@/components/pages/static-activity-page';
import { formatContentTemplate, templateForCount } from '@/content/content-field-utils';
import { SUPPORTED_LOCALES } from '@/content/locales';
import {
  areaSlugForAreaId,
  isKindPageSlug,
  kindAreaPath,
  neighbourhoodForAreaSlug,
  organiserAreaPath,
  organiserPath,
} from '@/lib/activities/activity-paths';
import { AREA_PAGE_INDEX_MIN_LISTINGS } from '@/lib/activities/area-pages';
import {
  activityPathFor,
  catalogueCategories,
  catalogueDirectoryParams,
  catalogueListingByPath,
  catalogueListings,
  catalogueOrganiserPages,
  EXPORT_PLACEHOLDER_ID,
  listingsForKindPage,
} from '@/lib/activities/catalogue-snapshot';
import { KIND_PAGES } from '@/lib/activities/kind-pages';
import { lowerCategory, organiserBrowseGroups } from '@/lib/activities/landing-page-data';
import { listingOrgName } from '@/lib/activities/listing-utils';
import { isOpenNeighbourhood } from '@/lib/activities/open-areas';
import {
  organiserAreaCanonicalPath,
  organiserAreaIsIndexable,
} from '@/lib/activities/organiser-pages';
import { DEFAULT_SEARCH_FILTERS } from '@/lib/activities/search-params';
import { labelForLocale } from '@/lib/home-wizard/choices';
import { resolveLocalePageContext } from '@/lib/locale-page';
import { localizePath } from '@/lib/locale-routing';
import { ROUTES } from '@/lib/routes';
import { buildLocalizedMetadata } from '@/lib/seo';
import { getSiteConfig } from '@/lib/site-config';

interface SegmentAreaRouteProps {
  params: Promise<{ locale: string; segment: string; area: string }>;
}

export const dynamicParams = false;

export function generateStaticParams() {
  const pairs = catalogueDirectoryParams();
  const exported = pairs.length > 0
    ? pairs
    : [{ segment: EXPORT_PLACEHOLDER_ID, area: EXPORT_PLACEHOLDER_ID }];
  return SUPPORTED_LOCALES.flatMap((locale) => exported.map((pair) => ({ locale, ...pair })));
}

async function resolve(params: SegmentAreaRouteProps['params']) {
  const { locale: localeParam, segment, area } = await params;
  const context = await resolveLocalePageContext(Promise.resolve({ locale: localeParam }));
  const kindPage = isKindPageSlug(segment)
    ? KIND_PAGES.find((page) => page.slug === segment) ?? null
    : null;
  const organiser = kindPage
    ? null
    : catalogueOrganiserPages().find((page) => page.orgSlug === segment) ?? null;
  const organiserArea = organiser?.areas.find((item) => item.areaSlug === area) ?? null;
  const collapsed = organiserArea?.collapsedActivityId
    ? catalogueListingByPath(segment, area)
    : null;
  const neighbourhood = neighbourhoodForAreaSlug(area);
  const kindListings = kindPage
    ? listingsForKindPage(catalogueListings(), kindPage.kind).filter(
        (listing) => (areaSlugForAreaId(listing.location.areaId) ?? 'other') === area,
      )
    : [];
  const open = neighbourhood !== null && isOpenNeighbourhood(neighbourhood.id);
  const kindLabel = kindPage ? labelForLocale(kindPage.labels, context.locale) : segment;
  const areaLabel = neighbourhood ? labelForLocale(neighbourhood.labels, context.locale) : area;
  return {
    ...context,
    segment,
    area,
    kindPage,
    organiser,
    organiserArea,
    collapsed,
    neighbourhood,
    open,
    kindListings,
    kindLabel,
    areaLabel,
  };
}

export async function generateMetadata({ params }: SegmentAreaRouteProps): Promise<Metadata> {
  const resolved = await resolve(params);
  const { locale, content, segment, area, kindPage, organiser, organiserArea, collapsed, open, kindListings, kindLabel, areaLabel } = resolved;
  if (collapsed) {
    return staticActivityMetadata({
      locale,
      content,
      listing: collapsed,
      pathname: activityPathFor(collapsed.activity.id)?.pathname ?? null,
      landingTypeIds: catalogueCategories().map((category) => category.typeId),
    });
  }
  if (organiser && organiserArea) {
    const orgName = listingOrgName(locale, organiser.listings[0]);
    const canonical = organiserAreaCanonicalPath(
      organiser,
      organiserArea,
      (activityId) => activityPathFor(activityId)?.pathname ?? `/${segment}/${area}`,
    );
    const values = {
      organiser: orgName,
      place: areaLabel,
      count: organiserArea.listings.length,
    };
    return buildLocalizedMetadata({
      locale,
      path: canonical,
      title: formatContentTemplate(content.seo.organiserArea.titleTemplate, values),
      description: formatContentTemplate(
        templateForCount(
          organiserArea.listings.length,
          content.seo.organiserArea.descriptionTemplate,
          content.seo.organiserArea.descriptionSingleTemplate,
        ),
        values,
      ),
      siteName: getSiteConfig().siteName,
      socialImage: {
        url: content.seo.defaultSocialImage,
        alt: content.seo.defaultSocialImageAlt,
      },
      robots: {
        index: organiserAreaIsIndexable(organiser, organiserArea) && canonical === `/${segment}/${area}`,
        follow: true,
      },
    });
  }
  const values = {
    category: kindLabel,
    categoryLower: kindLabel.toLocaleLowerCase(locale),
    place: areaLabel,
    placeFull: areaLabel,
    count: kindListings.length,
  };
  return buildLocalizedMetadata({
    locale,
    path: `/${segment}/${area}`,
    title: formatContentTemplate(content.seo.activityCategory.titleTemplate, values),
    description: formatContentTemplate(content.seo.activityCategory.descriptionTemplate, values),
    siteName: getSiteConfig().siteName,
    socialImage: {
      url: content.seo.defaultSocialImage,
      alt: content.seo.defaultSocialImageAlt,
    },
    robots: {
      index: open && kindPage !== null && kindListings.length >= AREA_PAGE_INDEX_MIN_LISTINGS,
      follow: true,
    },
  });
}

export default async function SegmentAreaPage({ params }: SegmentAreaRouteProps) {
  const {
    locale,
    content,
    segment,
    area,
    kindPage,
    organiser,
    organiserArea,
    collapsed,
    neighbourhood,
    kindListings,
    kindLabel,
    areaLabel,
  } = await resolve(params);
  if (collapsed) {
    return (
      <StaticActivityPage
        locale={locale}
        content={content}
        listing={collapsed}
        pathname={activityPathFor(collapsed.activity.id)?.pathname ?? null}
        landingTypeIds={catalogueCategories().map((category) => category.typeId)}
      />
    );
  }
  if (organiser && organiserArea) {
    const orgName = listingOrgName(locale, organiser.listings[0]);
    const path = organiserAreaPath(locale, segment, area);
    return (
      <DirectoryLanding
        locale={locale}
        content={content}
        heading={formatContentTemplate(content.seo.organiserArea.titleTemplate, {
          organiser: orgName,
          place: areaLabel,
        })}
        intro={formatContentTemplate(
          templateForCount(
            organiserArea.listings.length,
            content.directory.collectionIntroTemplate,
            content.directory.collectionIntroSingleTemplate,
          ),
          {
            count: organiserArea.listings.length,
            collectionLower: lowerCategory(locale, orgName),
          },
        )}
        path={path}
        breadcrumbs={[
          { label: content.activityDetail.homeLabel, href: localizePath(ROUTES.home, locale) },
          { label: orgName, href: organiserPath(locale, segment) },
        ]}
        current={{ label: areaLabel, href: path }}
        listings={[...organiserArea.listings]}
        categoryGroups={organiserBrowseGroups(
          locale,
          content.activitiesPage,
          organiser.listings,
          organiser.orgId,
          segment,
        )}
        searchFilters={{
          ...DEFAULT_SEARCH_FILTERS,
          organizationId: organiser.orgId,
          regionId: neighbourhood?.regionId ?? null,
          neighbourhoodId: neighbourhood?.id ?? null,
        }}
      />
    );
  }
  if (!kindPage) {
    return null;
  }
  const path = kindAreaPath(locale, segment, area);
  return (
    <DirectoryLanding
      locale={locale}
      content={content}
      heading={kindLabel}
      intro={formatContentTemplate(
        templateForCount(
          kindListings.length,
          content.directory.collectionIntroTemplate,
          content.directory.collectionIntroSingleTemplate,
        ),
        {
          count: kindListings.length,
          collectionLower: kindLabel.toLocaleLowerCase(locale),
        },
      )}
      path={path}
      breadcrumbs={[
        { label: content.activityDetail.homeLabel, href: localizePath(ROUTES.home, locale) },
        { label: content.activityDetail.searchLabel, href: localizePath(ROUTES.activities, locale) },
        { label: kindLabel, href: localizePath(`/${segment}`, locale) },
      ]}
      current={{ label: areaLabel, href: path }}
      listings={kindListings}
      searchFilters={{
        ...DEFAULT_SEARCH_FILTERS,
        kind: kindPage.kind,
        regionId: neighbourhood?.regionId ?? null,
        neighbourhoodId: neighbourhood?.id ?? null,
      }}
    />
  );
}
