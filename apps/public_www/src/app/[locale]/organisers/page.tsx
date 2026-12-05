import type { Metadata } from 'next';

import { ArticlePage } from '@/components/sections/article-page';
import {
  generateLocaleStaticParams,
  resolveLocalePageContext,
  type LocaleRouteProps,
} from '@/lib/locale-page';
import { ROUTES } from '@/lib/routes';
import { buildLocalizedMetadata, getSiteOrigin } from '@/lib/seo';
import { getSiteConfig } from '@/lib/site-config';

const BADGE_PATH = '/images/brand/find-us.svg';

export function generateStaticParams() {
  return generateLocaleStaticParams();
}

export async function generateMetadata({ params }: LocaleRouteProps): Promise<Metadata> {
  const { locale, content } = await resolveLocalePageContext(params);
  return buildLocalizedMetadata({
    locale,
    path: ROUTES.organisers,
    title: content.seo.organisers.title,
    description: content.seo.organisers.description,
    siteName: getSiteConfig().siteName,
    socialImage: {
      url: content.seo.defaultSocialImage,
      alt: content.seo.defaultSocialImageAlt,
    },
  });
}

export default async function OrganisersPage({ params }: LocaleRouteProps) {
  const { content } = await resolveLocalePageContext(params);
  const home = getSiteOrigin();
  const badgeUrl = new URL(BADGE_PATH, home).toString();
  const snippet = `<a href="${home}/"><img src="${badgeUrl}" alt="Find us on Siu Tin Dei" width="180" height="48"></a>`;
  return (
    <>
      <ArticlePage
        title={content.directory.organisersHeading}
        intro={content.directory.organiserParagraphs}
        sections={[
          {
            id: 'listing',
            heading: content.seo.organisers.title,
            paragraphs: [],
            bullets: content.directory.organiserBullets,
          },
        ]}
        onThisPageLabel={content.pages.about.onThisPageLabel}
        sectionId="organisers"
      />
      <section className="mx-auto max-w-3xl px-4 pb-16 sm:px-6">
        <h2 className="text-xl font-semibold text-ink-900">{content.directory.badgeHeading}</h2>
        <p className="mt-3 leading-7 text-ink-700">{content.directory.badgeNote}</p>
        <p className="mt-4">
          <a href={`${home}/`}>
            <img src={BADGE_PATH} alt="Find us on Siu Tin Dei" width={180} height={48} />
          </a>
        </p>
        <pre className="mt-4 overflow-x-auto rounded-lg bg-brand-50 p-4 text-sm text-ink-900">{snippet}</pre>
      </section>
    </>
  );
}
