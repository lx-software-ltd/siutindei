import type { Metadata } from 'next';

import { ArticlePage } from '@/components/sections/article-page';
import { SUPPORTED_LOCALES } from '@/content/locales';
import { EXPORT_PLACEHOLDER_ID } from '@/lib/activities/catalogue-snapshot';
import { guideBySlug, guideLanguagePaths, guideParams } from '@/lib/guides';
import { resolveLocalePageContext } from '@/lib/locale-page';
import { ROUTES } from '@/lib/routes';
import { buildLocalizedMetadata } from '@/lib/seo';
import { getSiteConfig } from '@/lib/site-config';

interface GuideRouteProps {
  params: Promise<{ locale: string; slug: string }>;
}

export const dynamicParams = false;

export function generateStaticParams() {
  const params = guideParams();
  return params.length > 0
    ? params
    : SUPPORTED_LOCALES.map((locale) => ({ locale, slug: EXPORT_PLACEHOLDER_ID }));
}

async function resolve(params: GuideRouteProps['params']) {
  const { locale: localeParam, slug } = await params;
  const context = await resolveLocalePageContext(Promise.resolve({ locale: localeParam }));
  return { ...context, slug, guide: guideBySlug(context.locale, slug) };
}

export async function generateMetadata({ params }: GuideRouteProps): Promise<Metadata> {
  const { locale, content, slug, guide } = await resolve(params);
  const languages = guideLanguagePaths(slug) ?? undefined;
  return buildLocalizedMetadata({
    locale,
    path: `${ROUTES.guides}/${slug}`,
    title: guide?.title ?? content.seo.guides.title,
    description: guide?.intro[0] ?? content.seo.guides.description,
    siteName: getSiteConfig().siteName,
    socialImage: {
      url: content.seo.defaultSocialImage,
      alt: content.seo.defaultSocialImageAlt,
    },
    robots: { index: guide !== null, follow: guide !== null },
    ...(languages ? { languages } : {}),
  });
}

export default async function GuidePage({ params }: GuideRouteProps) {
  const { content, slug, guide } = await resolve(params);
  if (!guide) {
    return (
      <article className="mx-auto max-w-3xl px-4 py-10">
        <h1 className="text-3xl font-semibold text-ink-900">{content.directory.emptyGuideLabel}</h1>
      </article>
    );
  }
  return (
    <ArticlePage
      title={guide.title}
      intro={guide.intro}
      sections={guide.sections}
      onThisPageLabel={content.pages.about.onThisPageLabel}
      sectionId={`guide-${slug}`}
    />
  );
}
