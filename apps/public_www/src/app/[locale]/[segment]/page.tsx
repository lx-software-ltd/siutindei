import type { Metadata } from 'next';

import { CatalogueCategoryLanding } from '@/components/pages/catalogue-category-landing';
import { DirectoryLanding } from '@/components/pages/directory-landing';
import { formatContentTemplate, templateForCount } from '@/content/content-field-utils';
import { SUPPORTED_LOCALES } from '@/content/locales';
import {
  isKindPageSlug,
  kindLandingPath,
  neighbourhoodForAreaSlug,
  organiserPath,
} from '@/lib/activities/activity-paths';
import {
  activityPathFor,
  catalogueListings,
  catalogueOrganiserPages,
  catalogueSegmentSlugs,
  EXPORT_PLACEHOLDER_ID,
  LANDING_PAGE_MIN_ACTIVITIES,
  listingsForKindPage,
  type CatalogueCategory,
} from '@/lib/activities/catalogue-snapshot';
import { KIND_PAGES } from '@/lib/activities/kind-pages';
import { catalogueScopePlace, lowerCategory, organiserBrowseGroups } from '@/lib/activities/landing-page-data';
import { listingOrgName } from '@/lib/activities/listing-utils';
import {
  organiserCanonicalPath,
  organiserIsIndexable,
} from '@/lib/activities/organiser-pages';
import { DEFAULT_SEARCH_FILTERS } from '@/lib/activities/search-params';
import { kindOption, labelForLocale } from '@/lib/home-wizard/choices';
import { resolveLocalePageContext } from '@/lib/locale-page';
import { localizePath } from '@/lib/locale-routing';
import { ROUTES } from '@/lib/routes';
import { buildLocalizedMetadata } from '@/lib/seo';
import { getSiteConfig } from '@/lib/site-config';

interface SegmentRouteProps {
  params: Promise<{ locale: string; segment: string }>;
}

export const dynamicParams = false;

export function generateStaticParams() {
  const segments = catalogueSegmentSlugs();
  const exported = segments.length > 0 ? [...segments] : [EXPORT_PLACEHOLDER_ID];
  return SUPPORTED_LOCALES.flatMap((locale) => exported.map((segment) => ({ locale, segment })));
}

function kindCategory(kind: string): CatalogueCategory | null {
  const page = KIND_PAGES.find((item) => item.slug === kind);
  if (!page) {
    return null;
  }
  return {
    typeId: page.slug,
    pageKind: 'kind',
    listingKind: page.kind,
    categoryId: null,
    labels: page.labels,
    listings: listingsForKindPage(catalogueListings(), page.kind),
  };
}

async function resolve(params: SegmentRouteProps['params']) {
  const { locale: localeParam, segment } = await params;
  const context = await resolveLocalePageContext(Promise.resolve({ locale: localeParam }));
  const category = isKindPageSlug(segment) ? kindCategory(segment) : null;
  const organiser = category ? null : catalogueOrganiserPages().find((page) => page.orgSlug === segment) ?? null;
  const indexedKind = Boolean(
    category && category.listings.length >= LANDING_PAGE_MIN_ACTIVITIES,
  );
  const label = category ? labelForLocale(category.labels, context.locale) : '';
  const place = catalogueScopePlace(context.locale, context.content.discovery);
  const values = {
    ...place,
    category: label,
    categoryLower: lowerCategory(context.locale, label),
    count: category?.listings.length ?? organiser?.listings.length ?? 0,
  };
  return { ...context, segment, category, organiser, indexedKind, values };
}

export async function generateMetadata({ params }: SegmentRouteProps): Promise<Metadata> {
  const { locale, content, segment, category, organiser, indexedKind, values } = await resolve(params);
  if (organiser) {
    const orgName = listingOrgName(locale, organiser.listings[0]);
    const canonical = organiserCanonicalPath(
      organiser,
      (activityId) => activityPathFor(activityId)?.pathname ?? `/${segment}`,
    );
    return buildLocalizedMetadata({
      locale,
      path: canonical,
      title: formatContentTemplate(content.seo.organiser.titleTemplate, { organiser: orgName }),
      description: formatContentTemplate(
        templateForCount(
          organiser.listings.length,
          content.seo.organiser.descriptionTemplate,
          content.seo.organiser.descriptionSingleTemplate,
        ),
        {
          count: organiser.listings.length,
          organiser: orgName,
        },
      ),
      siteName: getSiteConfig().siteName,
      socialImage: {
        url: content.seo.defaultSocialImage,
        alt: content.seo.defaultSocialImageAlt,
      },
      robots: { index: organiserIsIndexable(organiser) && canonical === `/${segment}`, follow: true },
    });
  }
  return buildLocalizedMetadata({
    locale,
    path: `/${segment}`,
    title: formatContentTemplate(content.seo.activityCategory.titleTemplate, values),
    description: formatContentTemplate(content.seo.activityCategory.descriptionTemplate, values),
    siteName: getSiteConfig().siteName,
    socialImage: {
      url: content.seo.defaultSocialImage,
      alt: content.seo.defaultSocialImageAlt,
    },
    robots: { index: indexedKind, follow: category !== null },
  });
}

export default async function SegmentPage({ params }: SegmentRouteProps) {
  const { locale, content, segment, category, organiser, values } = await resolve(params);
  if (organiser) {
    const orgName = listingOrgName(locale, organiser.listings[0]);
    const path = organiserPath(locale, segment);
    const areaSlug = organiser.areas.length === 1 ? organiser.areas[0].areaSlug : null;
    const neighbourhood = areaSlug ? neighbourhoodForAreaSlug(areaSlug) : null;
    return (
      <DirectoryLanding
        locale={locale}
        content={content}
        heading={orgName}
        intro={formatContentTemplate(
          templateForCount(
            organiser.listings.length,
            content.directory.collectionIntroTemplate,
            content.directory.collectionIntroSingleTemplate,
          ),
          {
            count: organiser.listings.length,
            collectionLower: lowerCategory(locale, orgName),
          },
        )}
        path={path}
        breadcrumbs={[
          { label: content.activityDetail.homeLabel, href: localizePath(ROUTES.home, locale) },
        ]}
        current={{ label: orgName, href: path }}
        listings={[...organiser.listings]}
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
  if (!category) {
    return null;
  }
  return (
    <CatalogueCategoryLanding
      locale={locale}
      content={content}
      category={category}
      label={labelForLocale(category.labels, locale)}
      values={values}
      pagePath={kindLandingPath(locale, segment)}
      searchFilters={{
        ...DEFAULT_SEARCH_FILTERS,
        kind: kindOption(category.listingKind) ? category.listingKind : null,
      }}
    />
  );
}
