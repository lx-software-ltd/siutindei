import type { Metadata } from 'next';

import { CatalogueCategoryLanding } from '@/components/pages/catalogue-category-landing';
import { DirectoryLanding } from '@/components/pages/directory-landing';
import { formatContentTemplate } from '@/content/content-field-utils';
import { categoryLandingPath } from '@/lib/activities/activity-href';
import { areaActivitiesPath, neighbourhoodForAreaSlug } from '@/lib/activities/activity-paths';
import { AREA_PAGE_INDEX_MIN_LISTINGS, areaPageBySlug } from '@/lib/activities/area-pages';
import { catalogueCategory, catalogueListings } from '@/lib/activities/catalogue-snapshot';
import { activitySegmentStaticParams } from '@/lib/activities/directory-params';
import { catalogueScopePlace, lowerCategory } from '@/lib/activities/landing-page-data';
import { DEFAULT_SEARCH_FILTERS } from '@/lib/activities/search-params';
import { labelForLocale } from '@/lib/home-wizard/choices';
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
  return activitySegmentStaticParams();
}

async function resolve(params: SegmentRouteProps['params']) {
  const { locale: localeParam, segment } = await params;
  const context = await resolveLocalePageContext(Promise.resolve({ locale: localeParam }));
  const area = areaPageBySlug(catalogueListings(), segment);
  const topic = area ? null : catalogueCategory(segment);
  const topicPage = topic?.pageKind === 'topic' ? topic : null;
  const place = catalogueScopePlace(context.locale, context.content.discovery);
  const label = topicPage ? labelForLocale(topicPage.labels, context.locale) : '';
  const values = {
    ...place,
    category: label,
    categoryLower: lowerCategory(context.locale, label),
    count: topicPage?.listings.length ?? area?.listings.length ?? 0,
  };
  return { ...context, segment, area, topicPage, values };
}

export async function generateMetadata({ params }: SegmentRouteProps): Promise<Metadata> {
  const { locale, content, segment, area, topicPage, values } = await resolve(params);
  const { siteName } = getSiteConfig();
  const socialImage = {
    url: content.seo.defaultSocialImage,
    alt: content.seo.defaultSocialImageAlt,
  };
  if (area) {
    const name = labelForLocale(area.labels, locale);
    const placeValues = { place: name, placeFull: name, count: area.listings.length };
    return buildLocalizedMetadata({
      locale,
      path: `${ROUTES.activities}/${segment}`,
      title: formatContentTemplate(content.seo.activities.titleTemplate, placeValues),
      description: formatContentTemplate(content.seo.activities.descriptionTemplate, placeValues),
      siteName,
      socialImage,
      robots: { index: area.listings.length >= AREA_PAGE_INDEX_MIN_LISTINGS, follow: true },
    });
  }
  return buildLocalizedMetadata({
    locale,
    path: `${ROUTES.activities}/${segment}`,
    title: formatContentTemplate(content.seo.activityCategory.titleTemplate, values),
    description: formatContentTemplate(content.seo.activityCategory.descriptionTemplate, values),
    siteName,
    socialImage,
    robots: { index: topicPage !== null, follow: topicPage !== null },
  });
}

export default async function ActivitySegmentPage({ params }: SegmentRouteProps) {
  const { locale, content, segment, area, topicPage, values } = await resolve(params);
  if (area) {
    const name = labelForLocale(area.labels, locale);
    const neighbourhood = neighbourhoodForAreaSlug(segment);
    const path = areaActivitiesPath(locale, segment);
    const crumbs = [
      { label: content.activityDetail.homeLabel, href: localizePath(ROUTES.home, locale) },
      { label: content.activityDetail.searchLabel, href: localizePath(ROUTES.activities, locale) },
    ];
    return (
      <DirectoryLanding
        locale={locale}
        content={content}
        heading={name}
        intro={formatContentTemplate(content.directory.areaCountTemplate, {
          count: area.listings.length,
        })}
        path={path}
        breadcrumbs={crumbs}
        current={{ label: name, href: path }}
        listings={area.listings}
        searchFilters={{
          ...DEFAULT_SEARCH_FILTERS,
          regionId: neighbourhood?.regionId ?? null,
          neighbourhoodId: neighbourhood?.id ?? null,
        }}
      />
    );
  }
  if (!topicPage) {
    return null;
  }
  return (
    <CatalogueCategoryLanding
      locale={locale}
      content={content}
      category={topicPage}
      label={labelForLocale(topicPage.labels, locale)}
      values={values}
      pagePath={categoryLandingPath(locale, segment)}
      searchFilters={{ ...DEFAULT_SEARCH_FILTERS, activityTypeIds: [segment] }}
    />
  );
}
