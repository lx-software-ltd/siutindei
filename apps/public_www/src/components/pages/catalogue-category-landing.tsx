import { ActivitiesLandingPage } from '@/components/pages/activities-landing-page';
import { formatContentTemplate } from '@/content/content-field-utils';
import type { Locale } from '@/content/locales';
import type { SiteContent } from '@/content/types';
import { breadcrumbStructuredData, serializeJsonLd } from '@/lib/activities/activity-page-data';
import { cardListing, type CatalogueCategory } from '@/lib/activities/catalogue-snapshot';
import {
  categoryLinkGroups,
  itemListStructuredData,
  landingCoverage,
  landingFacts,
} from '@/lib/activities/landing-page-data';
import { buildSearchPageHref } from '@/lib/activities/map-search-url';
import type { SearchFiltersState } from '@/lib/activities/search-params';
import { getSiteOrigin } from '@/lib/seo';
import { localizePath } from '@/lib/locale-routing';
import { ROUTES } from '@/lib/routes';

interface CatalogueCategoryLandingProps {
  readonly locale: Locale;
  readonly content: SiteContent;
  readonly category: CatalogueCategory;
  readonly label: string;
  readonly values: { readonly [key: string]: string | number };
  readonly pagePath: string;
  readonly searchFilters: SearchFiltersState;
}

/** A kind page (`/classes`) or a topic page (`/activities/art`). */
export function CatalogueCategoryLanding({
  locale,
  content,
  category,
  label,
  values,
  pagePath,
  searchFilters,
}: CatalogueCategoryLandingProps) {
  const copy = content.activitiesPage;
  const listings = category.listings;
  const heading = formatContentTemplate(copy.categoryHeadingTemplate, values);
  const siteOrigin = getSiteOrigin();
  const crumbs = [
    { label: content.activityDetail.homeLabel, href: localizePath(ROUTES.home, locale) },
    { label: content.activityDetail.searchLabel, href: localizePath(ROUTES.activities, locale) },
  ];

  return (
    <>
      <script type="application/ld+json">
        {serializeJsonLd(itemListStructuredData(siteOrigin, locale, heading, listings))}
      </script>
      <script type="application/ld+json">
        {serializeJsonLd(breadcrumbStructuredData(siteOrigin, crumbs, { label, href: pagePath }))}
      </script>
      <ActivitiesLandingPage
        locale={locale}
        content={content}
        heading={heading}
        intro={formatContentTemplate(copy.categoryIntroTemplate, values)}
        breadcrumbs={crumbs}
        facts={landingFacts(locale, listings, copy)}
        coverage={landingCoverage(locale, listings, copy)}
        categoryGroups={categoryLinkGroups(locale, copy, category)}
        sections={[
          { id: 'all', heading: copy.allActivitiesHeading, listings: listings.map(cardListing) },
        ]}
        searchHref={buildSearchPageHref(locale, searchFilters, { view: 'list' })}
        shareUrl={new URL(pagePath, siteOrigin).toString()}
      />
    </>
  );
}
