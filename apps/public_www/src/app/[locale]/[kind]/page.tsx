import type { Metadata } from 'next';

import { CatalogueCategoryLanding } from '@/components/pages/catalogue-category-landing';
import { formatContentTemplate } from '@/content/content-field-utils';
import { SUPPORTED_LOCALES } from '@/content/locales';
import { kindLandingPath } from '@/lib/activities/activity-paths';
import {
  catalogueExportedKindSlugs,
  catalogueKindPages,
  catalogueListings,
  EXPORT_PLACEHOLDER_ID,
  LANDING_PAGE_MIN_ACTIVITIES,
  type CatalogueCategory,
} from '@/lib/activities/catalogue-snapshot';
import { KIND_PAGES } from '@/lib/activities/kind-pages';
import { catalogueScopePlace, lowerCategory } from '@/lib/activities/landing-page-data';
import { DEFAULT_SEARCH_FILTERS } from '@/lib/activities/search-params';
import { kindOption, labelForLocale } from '@/lib/home-wizard/choices';
import { resolveLocalePageContext } from '@/lib/locale-page';
import { buildLocalizedMetadata } from '@/lib/seo';
import { getSiteConfig } from '@/lib/site-config';

interface KindRouteProps {
  params: Promise<{ locale: string; kind: string }>;
}

export const dynamicParams = false;

export function generateStaticParams() {
  const kinds = catalogueExportedKindSlugs();
  const exported = kinds.length > 0 ? [...kinds] : [EXPORT_PLACEHOLDER_ID];
  return SUPPORTED_LOCALES.flatMap((locale) => exported.map((kind) => ({ locale, kind })));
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
    listings: catalogueListings().filter((listing) => listing.activity.kind === page.kind),
  };
}

async function resolve(params: KindRouteProps['params']) {
  const { locale: localeParam, kind } = await params;
  const context = await resolveLocalePageContext(Promise.resolve({ locale: localeParam }));
  const category = kindCategory(kind);
  const indexed = catalogueKindPages().some((page) => page.typeId === kind);
  const label = category ? labelForLocale(category.labels, context.locale) : '';
  const place = catalogueScopePlace(context.locale, context.content.discovery);
  const values = {
    ...place,
    category: label,
    categoryLower: lowerCategory(context.locale, label),
    count: category?.listings.length ?? 0,
  };
  return { ...context, kind, category, indexed, values };
}

export async function generateMetadata({ params }: KindRouteProps): Promise<Metadata> {
  const { locale, content, kind, category, indexed, values } = await resolve(params);
  return buildLocalizedMetadata({
    locale,
    path: `/${kind}`,
    title: formatContentTemplate(content.seo.activityCategory.titleTemplate, values),
    description: formatContentTemplate(content.seo.activityCategory.descriptionTemplate, values),
    siteName: getSiteConfig().siteName,
    socialImage: {
      url: content.seo.defaultSocialImage,
      alt: content.seo.defaultSocialImageAlt,
    },
    robots: {
      index: indexed && (category?.listings.length ?? 0) >= LANDING_PAGE_MIN_ACTIVITIES,
      follow: category !== null,
    },
  });
}

export default async function KindPage({ params }: KindRouteProps) {
  const { locale, content, kind, category, values } = await resolve(params);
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
      pagePath={kindLandingPath(locale, kind)}
      searchFilters={{
        ...DEFAULT_SEARCH_FILTERS,
        kind: kindOption(category.listingKind) ? category.listingKind : null,
      }}
    />
  );
}
