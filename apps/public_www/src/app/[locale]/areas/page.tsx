import type { Metadata } from 'next';

import { SubscribeForm } from '@/components/shared/subscribe-form';
import { formatContentTemplate } from '@/content/content-field-utils';
import { areaPagesFrom } from '@/lib/activities/area-pages';
import { catalogueListings } from '@/lib/activities/catalogue-snapshot';
import { isOpenNeighbourhood, neighbourhoodsForOpenPage } from '@/lib/activities/open-areas';
import { labelForLocale } from '@/lib/home-wizard/choices';
import {
  generateLocaleStaticParams,
  resolveLocalePageContext,
  type LocaleRouteProps,
} from '@/lib/locale-page';
import { localizePath } from '@/lib/locale-routing';
import { ROUTES } from '@/lib/routes';
import { buildLocalizedMetadata } from '@/lib/seo';
import { getSiteConfig } from '@/lib/site-config';

export function generateStaticParams() {
  return generateLocaleStaticParams();
}

export async function generateMetadata({ params }: LocaleRouteProps): Promise<Metadata> {
  const { locale, content } = await resolveLocalePageContext(params);
  return buildLocalizedMetadata({
    locale,
    path: ROUTES.areas,
    title: content.seo.areas.title,
    description: content.seo.areas.description,
    siteName: getSiteConfig().siteName,
    socialImage: {
      url: content.seo.defaultSocialImage,
      alt: content.seo.defaultSocialImageAlt,
    },
  });
}

export default async function AreasPage({ params }: LocaleRouteProps) {
  const { locale, content } = await resolveLocalePageContext(params);
  const pages = new Map(
    areaPagesFrom(catalogueListings()).map((page) => [page.neighbourhoodId, page]),
  );
  const neighbourhoods = neighbourhoodsForOpenPage();
  const closed = neighbourhoods.filter((item) => !isOpenNeighbourhood(item.id));
  return (
    <article className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="text-3xl font-semibold text-ink-900">{content.directory.areasHeading}</h1>
      <p className="mt-4 leading-7 text-ink-700">{content.directory.areasIntro}</p>
      <ul className="mt-8 space-y-3">
        {neighbourhoods.map((item) => {
          const page = pages.get(item.id);
          const name = labelForLocale(item.labels, locale);
          const count = page
            ? formatContentTemplate(content.directory.areaCountTemplate, {
                count: page.listings.length,
              })
            : null;
          return (
            <li key={item.id} className="flex flex-wrap items-baseline justify-between gap-2">
              {page ? (
                <a
                  className="font-semibold text-ink-900 underline"
                  href={localizePath(`${ROUTES.areas}/${item.id}`, locale)}
                >
                  {name}
                </a>
              ) : (
                <span className="font-semibold text-ink-900">{name}</span>
              )}
              <span className="text-sm text-ink-500">
                {isOpenNeighbourhood(item.id)
                  ? (count ?? content.directory.openLabel)
                  : content.directory.closedLabel}
              </span>
            </li>
          );
        })}
      </ul>
      {closed.length > 0 ? (
        <div className="mt-10">
          <h2 className="text-xl font-semibold text-ink-900">{content.directory.waitlistHeading}</h2>
          <div className="mt-3">
            <SubscribeForm
              list="parents"
              lang={locale}
              hideLabel
              copy={{
                ...content.newsletter,
                hint: content.directory.waitlistHint,
              }}
              neighbourhoods={closed.map((item) => ({
                id: item.id,
                label: labelForLocale(item.labels, locale),
              }))}
            />
          </div>
        </div>
      ) : null}
    </article>
  );
}
