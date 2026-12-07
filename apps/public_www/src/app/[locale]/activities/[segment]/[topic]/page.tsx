import type { Metadata } from 'next';

import { DirectoryLanding } from '@/components/pages/directory-landing';
import { formatContentTemplate, templateForCount } from '@/content/content-field-utils';
import { areaTopicPath, neighbourhoodForAreaSlug } from '@/lib/activities/activity-paths';
import { AREA_PAGE_INDEX_MIN_LISTINGS, areaPageBySlug } from '@/lib/activities/area-pages';
import { catalogueListings } from '@/lib/activities/catalogue-snapshot';
import { activityTopicStaticParams } from '@/lib/activities/directory-params';
import { DEFAULT_SEARCH_FILTERS } from '@/lib/activities/search-params';
import { labelForLocale } from '@/lib/home-wizard/choices';
import { resolveLocalePageContext } from '@/lib/locale-page';
import { localizePath } from '@/lib/locale-routing';
import { ROUTES } from '@/lib/routes';
import { buildLocalizedMetadata } from '@/lib/seo';
import { getSiteConfig } from '@/lib/site-config';

interface AreaTopicRouteProps {
  params: Promise<{ locale: string; segment: string; topic: string }>;
}

export const dynamicParams = false;

export function generateStaticParams() {
  return activityTopicStaticParams();
}

async function resolve(params: AreaTopicRouteProps['params']) {
  const { locale: localeParam, segment, topic } = await params;
  const context = await resolveLocalePageContext(Promise.resolve({ locale: localeParam }));
  const area = areaPageBySlug(catalogueListings(), segment);
  const category = area?.categories.find((item) => item.slug === topic) ?? null;
  const topicName = category ? labelForLocale(category.labels, context.locale) : topic;
  const areaName = area ? labelForLocale(area.labels, context.locale) : segment;
  return { ...context, segment, topic, area, category, topicName, areaName };
}

export async function generateMetadata({ params }: AreaTopicRouteProps): Promise<Metadata> {
  const { locale, content, segment, topic, category, topicName, areaName } = await resolve(params);
  const values = {
    category: topicName,
    categoryLower: topicName.toLocaleLowerCase(locale),
    place: areaName,
    placeFull: areaName,
    count: category?.listings.length ?? 0,
  };
  return buildLocalizedMetadata({
    locale,
    path: `${ROUTES.activities}/${segment}/${topic}`,
    title: formatContentTemplate(content.seo.activityCategory.titleTemplate, values),
    description: formatContentTemplate(content.seo.activityCategory.descriptionTemplate, values),
    siteName: getSiteConfig().siteName,
    socialImage: {
      url: content.seo.defaultSocialImage,
      alt: content.seo.defaultSocialImageAlt,
    },
    robots: {
      index: (category?.listings.length ?? 0) >= AREA_PAGE_INDEX_MIN_LISTINGS,
      follow: true,
    },
  });
}

export default async function AreaTopicPage({ params }: AreaTopicRouteProps) {
  const { locale, content, segment, topic, area, category, topicName, areaName } = await resolve(params);
  const path = areaTopicPath(locale, segment, topic);
  const areaPath = localizePath(`${ROUTES.activities}/${segment}`, locale);
  const neighbourhood = neighbourhoodForAreaSlug(segment);
  return (
    <DirectoryLanding
      locale={locale}
      content={content}
      heading={topicName}
      intro={formatContentTemplate(
        templateForCount(
          category?.listings.length ?? 0,
          content.directory.collectionIntroTemplate,
          content.directory.collectionIntroSingleTemplate,
        ),
        {
          count: category?.listings.length ?? 0,
          collectionLower: topicName.toLocaleLowerCase(locale),
        },
      )}
      path={path}
      breadcrumbs={[
        { label: content.activityDetail.homeLabel, href: localizePath(ROUTES.home, locale) },
        { label: content.activityDetail.searchLabel, href: localizePath(ROUTES.activities, locale) },
        { label: areaName, href: areaPath },
      ]}
      current={{ label: topicName, href: path }}
      listings={category?.listings ?? []}
      searchFilters={{
        ...DEFAULT_SEARCH_FILTERS,
        activityTypeIds: area && category ? [topic] : [],
        regionId: neighbourhood?.regionId ?? null,
        neighbourhoodId: neighbourhood && area ? neighbourhood.id : null,
      }}
    />
  );
}
