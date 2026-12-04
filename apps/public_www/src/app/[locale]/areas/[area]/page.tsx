import type { Metadata } from 'next';

import { DirectoryLanding } from '@/components/pages/directory-landing';
import { formatContentTemplate } from '@/content/content-field-utils';
import { SUPPORTED_LOCALES } from '@/content/locales';
import { areaPageFrom, areaPagesFrom } from '@/lib/activities/area-pages';
import { catalogueListings, EXPORT_PLACEHOLDER_ID } from '@/lib/activities/catalogue-snapshot';
import { neighbourhoodById } from '@/lib/activities/open-areas';
import { DEFAULT_SEARCH_FILTERS } from '@/lib/activities/search-params';
import { labelForLocale } from '@/lib/home-wizard/choices';
import { resolveLocalePageContext } from '@/lib/locale-page';
import { localizePath } from '@/lib/locale-routing';
import { ROUTES } from '@/lib/routes';
import { buildLocalizedMetadata } from '@/lib/seo';
import { getSiteConfig } from '@/lib/site-config';

interface AreaRouteProps {
  params: Promise<{ locale: string; area: string }>;
}

export const dynamicParams = false;

export function generateStaticParams() {
  const ids = areaPagesFrom(catalogueListings()).map((page) => page.neighbourhoodId);
  const exported = ids.length > 0 ? ids : [EXPORT_PLACEHOLDER_ID];
  return SUPPORTED_LOCALES.flatMap((locale) => exported.map((area) => ({ locale, area })));
}

async function resolve(params: AreaRouteProps['params']) {
  const { locale: localeParam, area } = await params;
  const context = await resolveLocalePageContext(Promise.resolve({ locale: localeParam }));
  const page = areaPageFrom(catalogueListings(), area);
  const neighbourhood = neighbourhoodById(area);
  const name = page
    ? labelForLocale(page.labels, context.locale)
    : neighbourhood
      ? labelForLocale(neighbourhood.labels, context.locale)
      : context.content.seo.areas.title;
  return { ...context, area, page, neighbourhood, name };
}

export async function generateMetadata({ params }: AreaRouteProps): Promise<Metadata> {
  const { locale, content, area, page, name } = await resolve(params);
  const values = { place: name, placeFull: name, count: page?.listings.length ?? 0 };
  return buildLocalizedMetadata({
    locale,
    path: `${ROUTES.areas}/${area}`,
    title: formatContentTemplate(content.seo.activities.titleTemplate, values),
    description: formatContentTemplate(content.seo.activities.descriptionTemplate, values),
    siteName: getSiteConfig().siteName,
    socialImage: {
      url: content.seo.defaultSocialImage,
      alt: content.seo.defaultSocialImageAlt,
    },
    robots: { index: page !== null, follow: page !== null },
  });
}

export default async function AreaPage({ params }: AreaRouteProps) {
  const { locale, content, area, page, neighbourhood, name } = await resolve(params);
  const path = localizePath(`${ROUTES.areas}/${area}`, locale);
  const crumbs = [
    { label: content.activityDetail.homeLabel, href: localizePath(ROUTES.home, locale) },
    { label: content.seo.areas.title, href: localizePath(ROUTES.areas, locale) },
  ];
  return (
    <DirectoryLanding
      locale={locale}
      content={content}
      heading={name}
      intro={formatContentTemplate(content.directory.areaCountTemplate, {
        count: page?.listings.length ?? 0,
      })}
      path={path}
      breadcrumbs={crumbs}
      current={{ label: name, href: path }}
      listings={page?.listings ?? []}
      searchFilters={{
        ...DEFAULT_SEARCH_FILTERS,
        regionId: neighbourhood?.regionId ?? null,
        neighbourhoodId: neighbourhood ? area : null,
      }}
    />
  );
}
