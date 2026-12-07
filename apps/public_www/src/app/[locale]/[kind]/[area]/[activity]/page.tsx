import { existsSync } from 'node:fs';
import path from 'node:path';

import type { Metadata } from 'next';

import { ActivityDetailPage } from '@/components/pages/activity-detail-page';
import { staticActivityPath } from '@/lib/activities/activity-href';
import {
  activityBreadcrumbItems,
  activityMetaDescription,
  activityStructuredData,
  breadcrumbStructuredData,
  serializeJsonLd,
} from '@/lib/activities/activity-page-data';
import {
  activityPathFor,
  catalogueActivityParams,
  catalogueCategories,
  catalogueListingByPath,
} from '@/lib/activities/catalogue-snapshot';
import { listingImageUrls, listingOrgName, listingTitle } from '@/lib/activities/listing-utils';
import { resolveLocalePageContext } from '@/lib/locale-page';
import { ROUTES } from '@/lib/routes';
import { buildLocalizedMetadata, getSiteOrigin } from '@/lib/seo';
import { getSiteConfig } from '@/lib/site-config';

/** A build-time card for a listing that has no photo. Ids stay a single segment. */
function generatedOgCard(id: string): string | null {
  if (id.includes('/') || id.includes('\\') || id.includes('..')) {
    return null;
  }
  const file = path.join(process.cwd(), 'public', 'images', 'og', 'listings', `${id}.png`);
  return existsSync(file) ? `/images/og/listings/${id}.png` : null;
}

interface ActivityRouteProps {
  params: Promise<{ locale: string; kind: string; area: string; activity: string }>;
}

export const dynamicParams = false;

export function generateStaticParams() {
  return catalogueActivityParams();
}

async function resolve(params: ActivityRouteProps['params']) {
  const { locale: localeParam, kind, area, activity } = await params;
  const context = await resolveLocalePageContext(Promise.resolve({ locale: localeParam }));
  const listing = catalogueListingByPath(kind, area, activity);
  const pathname = listing ? activityPathFor(listing.activity.id)?.pathname ?? null : null;
  return { ...context, kind, area, activity, listing, pathname };
}

export async function generateMetadata({ params }: ActivityRouteProps): Promise<Metadata> {
  const { locale, content, listing, pathname } = await resolve(params);
  const { siteName } = getSiteConfig();
  if (!listing || !pathname) {
    return buildLocalizedMetadata({
      locale,
      path: ROUTES.activity,
      title: content.seo.activityDetail.title,
      description: content.seo.activityDetail.description,
      siteName,
      robots: { index: false, follow: false },
    });
  }
  const image = listingImageUrls(listing)[0];
  const title = `${listingTitle(locale, listing)} · ${listingOrgName(locale, listing)}`;
  const generatedCard = generatedOgCard(listing.activity.id);
  return buildLocalizedMetadata({
    locale,
    path: pathname,
    title,
    description: activityMetaDescription(locale, listing),
    siteName,
    socialImage: image
      ? { url: image, alt: title }
      : generatedCard
        ? { url: generatedCard, alt: title, width: 1200, height: 630 }
        : { url: content.seo.defaultSocialImage, alt: content.seo.defaultSocialImageAlt },
  });
}

export default async function StaticActivityPage({ params }: ActivityRouteProps) {
  const { locale, content, listing, pathname } = await resolve(params);
  const landingTypeIds = catalogueCategories().map((category) => category.typeId);
  if (!listing || !pathname) {
    return (
      <ActivityDetailPage
        locale={locale}
        activityId=""
        copy={content.activityDetail}
        landingTypeIds={landingTypeIds}
      />
    );
  }

  const siteOrigin = getSiteOrigin();
  const pagePath = staticActivityPath(locale, pathname);
  const pageUrl = new URL(pagePath, siteOrigin).toString();
  const title = listingTitle(locale, listing);
  const course = activityStructuredData(locale, listing, listingImageUrls(listing), pageUrl);
  const breadcrumbs = breadcrumbStructuredData(
    siteOrigin,
    activityBreadcrumbItems(locale, listing, content.activityDetail, landingTypeIds),
    { label: title, href: pagePath },
  );

  return (
    <>
      <script type="application/ld+json">{serializeJsonLd(course)}</script>
      <script type="application/ld+json">{serializeJsonLd(breadcrumbs)}</script>
      <ActivityDetailPage
        locale={locale}
        activityId={listing.activity.id}
        copy={content.activityDetail}
        initialListing={listing}
        landingTypeIds={landingTypeIds}
        pagePath={pagePath}
      />
    </>
  );
}
