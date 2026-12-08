import enContent from '@/content/en.json';
import zhHKContent from '@/content/zh-HK.json';
import { formatContentTemplate } from '@/content/content-field-utils';
import { categoryLandingPath, staticActivityPath } from '@/lib/activities/activity-href';
import {
  areaActivitiesPath,
  neighbourhoodForAreaSlug,
  organiserAreaPath,
  organiserPath,
} from '@/lib/activities/activity-paths';
import { areaPagesFrom, collectionPagesFrom } from '@/lib/activities/area-pages';
import {
  activityPathFor,
  catalogueCategories,
  catalogueListings,
  catalogueOrganiserPages,
} from '@/lib/activities/catalogue-snapshot';
import {
  organiserAreaIsIndexable,
  organiserIsIndexable,
} from '@/lib/activities/organiser-pages';
import { guidePath, listGuides } from '@/lib/guides';
import { catalogueScopePlace } from '@/lib/activities/landing-page-data';
import { listingOrgName, listingTitle } from '@/lib/activities/listing-utils';
import { labelForLocale } from '@/lib/home-wizard/choices';
import { localizePath } from '@/lib/locale-routing';
import { ROUTES } from '@/lib/routes';

export const LLMS_TXT_ACTIVITY_LIMIT = 200;

function areaLabel(areaSlug: string): string {
  const neighbourhood = neighbourhoodForAreaSlug(areaSlug);
  return neighbourhood ? labelForLocale(neighbourhood.labels, 'en') : areaSlug;
}

function link(siteOrigin: string, label: string, path: string, note?: string): string {
  const url = new URL(path, siteOrigin).toString();
  return note ? `- [${label}](${url}): ${note}` : `- [${label}](${url})`;
}

/**
 * `/llms.txt` (llmstxt.org): a Markdown index of the pages that answer
 * what the site is and which activities it lists.
 */
export function buildLlmsTxt(siteOrigin: string, siteName: string): string {
  const en = enContent;
  const zh = zhHKContent;
  const listings = catalogueListings();
  const categories = catalogueCategories();
  const place = catalogueScopePlace('en', en.discovery);
  const zhPlace = catalogueScopePlace('zh-HK', zh.discovery);
  const count = (value: number) =>
    formatContentTemplate(en.activitiesPage.activityCountTemplate, { count: value });

  const lines = [
    `# ${siteName} (小天地)`,
    '',
    `> ${en.seo.home.description}`,
    '',
    ...en.pages.about.summary.paragraphs.flatMap((paragraph) => [
      formatContentTemplate(paragraph, { placeFull: place.placeFull }),
      '',
    ]),
    '## About',
    '',
    link(siteOrigin, en.pages.about.title, localizePath(ROUTES.about, 'en'), en.pages.about.summary.heading),
    link(siteOrigin, zh.pages.about.title, localizePath(ROUTES.about, 'zh-HK'), '中文'),
    link(siteOrigin, en.seo.privacy.title, localizePath(ROUTES.privacy, 'en')),
    link(siteOrigin, en.seo.terms.title, localizePath(ROUTES.terms, 'en')),
    link(siteOrigin, en.seo.guides.title, localizePath(ROUTES.guides, 'en')),
    link(siteOrigin, en.seo.organisers.title, localizePath(ROUTES.organisers, 'en')),
    link(siteOrigin, en.seo.bot.title, ROUTES.bot),
    ...listGuides('en').map((guide) =>
      link(siteOrigin, guide.title, guidePath('en', guide.slug)),
    ),
    ...areaPagesFrom(listings).map((area) =>
      link(
        siteOrigin,
        area.labels.en,
        areaActivitiesPath('en', area.slug),
        count(area.listings.length),
      ),
    ),
    ...collectionPagesFrom(listings).map((page) =>
      link(
        siteOrigin,
        page.labels.en,
        localizePath(`${ROUTES.collections}/${page.slug}`, 'en'),
        count(page.listings.length),
      ),
    ),
  ];

  if (listings.length > 0) {
    lines.push(
      '',
      '## Activities',
      '',
      link(
        siteOrigin,
        formatContentTemplate(en.activitiesPage.hubHeadingTemplate, { ...place }),
        localizePath(ROUTES.activities, 'en'),
        count(listings.length),
      ),
      link(
        siteOrigin,
        formatContentTemplate(zh.activitiesPage.hubHeadingTemplate, { ...zhPlace }),
        localizePath(ROUTES.activities, 'zh-HK'),
        '中文',
      ),
      ...categories.map((category) =>
        link(
          siteOrigin,
          formatContentTemplate(en.activitiesPage.categoryHeadingTemplate, {
            ...place,
            category: labelForLocale(category.labels, 'en'),
          }),
          categoryLandingPath('en', category.typeId),
          count(category.listings.length),
        ),
      ),
      ...catalogueOrganiserPages().flatMap((organiser) => {
        const name = listingOrgName('en', organiser.listings[0]);
        return [
          ...(organiserIsIndexable(organiser)
            ? [link(siteOrigin, name, organiserPath('en', organiser.orgSlug), count(organiser.listings.length))]
            : []),
          ...organiser.areas.flatMap((area) =>
            organiserAreaIsIndexable(organiser, area) && !area.collapsedActivityId
              ? [link(
                  siteOrigin,
                  `${name} (${areaLabel(area.areaSlug)})`,
                  organiserAreaPath('en', organiser.orgSlug, area.areaSlug),
                  count(area.listings.length),
                )]
              : [],
          ),
        ];
      }),
      '',
      '## Optional',
      '',
      ...(listings.length > LLMS_TXT_ACTIVITY_LIMIT
        ? [
            `Listings beyond the first ${LLMS_TXT_ACTIVITY_LIMIT} are on the area pages above.`,
            '',
          ]
        : []),
      ...listings
        .slice(0, LLMS_TXT_ACTIVITY_LIMIT)
        .map((listing) =>
          link(
            siteOrigin,
            listingTitle('en', listing),
            staticActivityPath(
              'en',
              activityPathFor(listing.activity.id)?.pathname ?? `/activity/${listing.activity.id}`,
            ),
            listingOrgName('en', listing),
          ),
        ),
    );
  }

  return `${lines.join('\n')}\n`;
}
