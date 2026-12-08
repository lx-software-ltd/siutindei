import { ActivitiesLandingPage } from '@/components/pages/activities-landing-page';
import type { Locale } from '@/content/locales';
import type { SiteContent } from '@/content/types';
import {
  breadcrumbStructuredData,
  serializeJsonLd,
  type ActivityBreadcrumbItem,
} from '@/lib/activities/activity-page-data';
import { cardListing } from '@/lib/activities/catalogue-snapshot';
import {
  categoryLinkGroups,
  itemListStructuredData,
  landingCoverage,
  landingFacts,
  type CategoryLinkGroup,
} from '@/lib/activities/landing-page-data';
import { buildSearchPageHref } from '@/lib/activities/map-search-url';
import { DEFAULT_SEARCH_FILTERS, type SearchFiltersState } from '@/lib/activities/search-params';
import type { ActivityListing } from '@/lib/activities/types';
import { getSiteOrigin } from '@/lib/seo';

interface DirectoryLandingProps {
  readonly locale: Locale;
  readonly content: SiteContent;
  readonly heading: string;
  readonly intro: string;
  readonly path: string;
  readonly breadcrumbs: readonly ActivityBreadcrumbItem[];
  readonly current: ActivityBreadcrumbItem;
  readonly listings: readonly ActivityListing[];
  readonly searchFilters?: SearchFiltersState;
  /** Set on an organiser page so the topic links stay inside that organiser. */
  readonly categoryGroups?: readonly CategoryLinkGroup[];
}

/** A listing grid page for an area, a category inside an area, or a collection. */
export function DirectoryLanding({
  locale,
  content,
  heading,
  intro,
  path,
  breadcrumbs,
  current,
  listings,
  searchFilters = DEFAULT_SEARCH_FILTERS,
  categoryGroups,
}: DirectoryLandingProps) {
  const copy = content.activitiesPage;
  const siteOrigin = getSiteOrigin();
  const pageUrl = new URL(path, siteOrigin).toString();
  const cards = listings.map(cardListing);
  return (
    <>
      <script type="application/ld+json">
        {serializeJsonLd(breadcrumbStructuredData(siteOrigin, breadcrumbs, current))}
      </script>
      <script type="application/ld+json">
        {serializeJsonLd(itemListStructuredData(siteOrigin, locale, heading, cards))}
      </script>
      <ActivitiesLandingPage
        locale={locale}
        content={content}
        heading={heading}
        intro={intro}
        breadcrumbs={[...breadcrumbs, current]}
        facts={landingFacts(locale, listings, copy)}
        coverage={landingCoverage(locale, listings, copy)}
        categoryGroups={categoryGroups ?? categoryLinkGroups(locale, copy, null)}
        sections={[{ id: 'all', heading: copy.allActivitiesHeading, listings: cards }]}
        searchHref={buildSearchPageHref(locale, searchFilters, { view: 'list' })}
        shareUrl={pageUrl}
      />
    </>
  );
}
