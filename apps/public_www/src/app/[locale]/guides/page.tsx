import type { Metadata } from 'next';

import { guidePath, listGuides } from '@/lib/guides';
import {
  generateLocaleStaticParams,
  resolveLocalePageContext,
  type LocaleRouteProps,
} from '@/lib/locale-page';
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
    path: ROUTES.guides,
    title: content.seo.guides.title,
    description: content.seo.guides.description,
    siteName: getSiteConfig().siteName,
    socialImage: {
      url: content.seo.defaultSocialImage,
      alt: content.seo.defaultSocialImageAlt,
    },
  });
}

export default async function GuidesPage({ params }: LocaleRouteProps) {
  const { locale, content } = await resolveLocalePageContext(params);
  const guides = listGuides(locale);
  return (
    <article className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="text-3xl font-semibold text-ink-900">{content.directory.guidesHeading}</h1>
      <p className="mt-4 leading-7 text-ink-700">{content.directory.guidesIntro}</p>
      <ul className="mt-8 space-y-3">
        {guides.map((guide) => (
          <li key={guide.slug}>
            <a
              className="font-semibold text-ink-900 underline"
              href={guidePath(locale, guide.slug)}
            >
              {guide.title}
            </a>
          </li>
        ))}
      </ul>
      <p className="mt-8 text-sm">
        <a className="underline" href="/guides.xml">
          RSS
        </a>
      </p>
    </article>
  );
}
