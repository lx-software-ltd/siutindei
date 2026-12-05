import type { Metadata } from 'next';

import { DirectoryLanding } from '@/components/pages/directory-landing';
import { formatContentTemplate } from '@/content/content-field-utils';
import { SUPPORTED_LOCALES } from '@/content/locales';
import { areaCategoryFrom, areaPagesFrom } from '@/lib/activities/area-pages';
import { catalogueListings, EXPORT_PLACEHOLDER_ID } from '@/lib/activities/catalogue-snapshot';
import { labelForLocale } from '@/lib/home-wizard/choices';
import { resolveLocalePageContext } from '@/lib/locale-page';
import { localizePath } from '@/lib/locale-routing';
import { ROUTES } from '@/lib/routes';
import { buildLocalizedMetadata } from '@/lib/seo';
import { getSiteConfig } from '@/lib/site-config';

interface AreaCategoryRouteProps {
  params: Promise<{ locale: string; area: string; category: string }>;
}

export const dynamicParams = false;

export function generateStaticParams() {
  const pairs = areaPagesFrom(catalogueListings()).flatMap((page) =>
    page.categories.map((category) => ({
      area: page.neighbourhoodId,
      category: category.slug,
    })),
  );
  const exported = pairs.length > 0 ? pairs : [{ area: EXPORT_PLACEHOLDER_ID, category: EXPORT_PLACEHOLDER_ID }];
  return SUPPORTED_LOCALES.flatMap((locale) => exported.map((pair) => ({ locale, ...pair })));
}

async function resolve(params: AreaCategoryRouteProps['params']) {
  const { locale: localeParam, area, category: slug } = await params;
  const context = await resolveLocalePageContext(Promise.resolve({ locale: localeParam }));
  const match = areaCategoryFrom(catalogueListings(), area, slug);
  const categoryName = match ? labelForLocale(match.category.labels, context.locale) : slug;
  const areaName = match ? labelForLocale(match.area.labels, context.locale) : area;
  return { ...context, area, slug, match, categoryName, areaName };
}

export async function generateMetadata({ params }: AreaCategoryRouteProps): Promise<Metadata> {
  const { locale, content, area, slug, match, categoryName, areaName } = await resolve(params);
  const values = {
    category: categoryName,
    categoryLower: categoryName.toLocaleLowerCase(locale),
    place: areaName,
    placeFull: areaName,
    count: match?.category.listings.length ?? 0,
  };
  return buildLocalizedMetadata({
    locale,
    path: `${ROUTES.areas}/${area}/${slug}`,
    title: formatContentTemplate(content.seo.activityCategory.titleTemplate, values),
    description: formatContentTemplate(content.seo.activityCategory.descriptionTemplate, values),
    siteName: getSiteConfig().siteName,
    socialImage: {
      url: content.seo.defaultSocialImage,
      alt: content.seo.defaultSocialImageAlt,
    },
    robots: { index: match !== null, follow: match !== null },
  });
}

export default async function AreaCategoryPage({ params }: AreaCategoryRouteProps) {
  const { locale, content, area, slug, match, categoryName, areaName } = await resolve(params);
  const path = localizePath(`${ROUTES.areas}/${area}/${slug}`, locale);
  const areaPath = localizePath(`${ROUTES.areas}/${area}`, locale);
  return (
    <DirectoryLanding
      locale={locale}
      content={content}
      heading={categoryName}
      intro={formatContentTemplate(content.directory.collectionIntroTemplate, {
        count: match?.category.listings.length ?? 0,
        collectionLower: categoryName.toLocaleLowerCase(locale),
      })}
      path={path}
      breadcrumbs={[
        { label: content.activityDetail.homeLabel, href: localizePath(ROUTES.home, locale) },
        { label: content.seo.areas.title, href: localizePath(ROUTES.areas, locale) },
        { label: areaName, href: areaPath },
      ]}
      current={{ label: categoryName, href: path }}
      listings={match?.category.listings ?? []}
    />
  );
}
