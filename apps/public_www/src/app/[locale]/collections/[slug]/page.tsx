import type { Metadata } from 'next';

import { DirectoryLanding } from '@/components/pages/directory-landing';
import { formatContentTemplate, templateForCount } from '@/content/content-field-utils';
import { SUPPORTED_LOCALES } from '@/content/locales';
import { collectionPageFrom, collectionPagesFrom } from '@/lib/activities/area-pages';
import { catalogueListings, EXPORT_PLACEHOLDER_ID } from '@/lib/activities/catalogue-snapshot';
import { labelForLocale } from '@/lib/home-wizard/choices';
import { resolveLocalePageContext } from '@/lib/locale-page';
import { localizePath } from '@/lib/locale-routing';
import { ROUTES } from '@/lib/routes';
import { buildLocalizedMetadata } from '@/lib/seo';
import { getSiteConfig } from '@/lib/site-config';

interface CollectionRouteProps {
  params: Promise<{ locale: string; slug: string }>;
}

export const dynamicParams = false;

export function generateStaticParams() {
  const slugs = collectionPagesFrom(catalogueListings()).map((page) => page.slug);
  const exported = slugs.length > 0 ? slugs : [EXPORT_PLACEHOLDER_ID];
  return SUPPORTED_LOCALES.flatMap((locale) => exported.map((slug) => ({ locale, slug })));
}

async function resolve(params: CollectionRouteProps['params']) {
  const { locale: localeParam, slug } = await params;
  const context = await resolveLocalePageContext(Promise.resolve({ locale: localeParam }));
  const page = collectionPageFrom(catalogueListings(), slug);
  const name = page ? labelForLocale(page.labels, context.locale) : slug;
  return { ...context, slug, page, name };
}

export async function generateMetadata({ params }: CollectionRouteProps): Promise<Metadata> {
  const { locale, content, slug, page, name } = await resolve(params);
  const values = {
    collection: name,
    collectionLower: name.toLocaleLowerCase(locale),
    count: page?.listings.length ?? 0,
  };
  return buildLocalizedMetadata({
    locale,
    path: `${ROUTES.collections}/${slug}`,
    title: formatContentTemplate(content.seo.collection.titleTemplate, values),
    description: formatContentTemplate(content.seo.collection.descriptionTemplate, values),
    siteName: getSiteConfig().siteName,
    socialImage: {
      url: content.seo.defaultSocialImage,
      alt: content.seo.defaultSocialImageAlt,
    },
    robots: { index: page !== null, follow: page !== null },
  });
}

export default async function CollectionPage({ params }: CollectionRouteProps) {
  const { locale, content, slug, page, name } = await resolve(params);
  const path = localizePath(`${ROUTES.collections}/${slug}`, locale);
  return (
    <DirectoryLanding
      locale={locale}
      content={content}
      heading={name}
      intro={formatContentTemplate(
        templateForCount(
          page?.listings.length ?? 0,
          content.directory.collectionIntroTemplate,
          content.directory.collectionIntroSingleTemplate,
        ),
        {
          count: page?.listings.length ?? 0,
          collectionLower: name.toLocaleLowerCase(locale),
        },
      )}
      path={path}
      breadcrumbs={[
        { label: content.activityDetail.homeLabel, href: localizePath(ROUTES.home, locale) },
        { label: content.activityDetail.searchLabel, href: localizePath(ROUTES.activities, locale) },
      ]}
      current={{ label: name, href: path }}
      listings={page?.listings ?? []}
    />
  );
}
