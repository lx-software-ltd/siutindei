import type { Metadata } from 'next';

import { PageLayout } from '@/components/shared/page-layout';
import enContent from '@/content/en.json';
import zhContent from '@/content/zh-HK.json';
import { getSiteConfig } from '@/lib/site-config';

const content = enContent;

export const metadata: Metadata = {
  title: `${content.seo.bot.title} · ${getSiteConfig().siteName}`,
  description: content.seo.bot.description,
  alternates: { canonical: '/bot/' },
  robots: { index: true, follow: true },
};

/** The page the catalogue crawler is asked to read before it fetches a site. */
export default function BotPage() {
  const zh = zhContent;
  return (
    <PageLayout
      locale="en"
      navbarContent={content.navbar}
      footerContent={content.footer}
      newsletter={content.newsletter}
    >
      <article className="mx-auto max-w-3xl px-4 py-10">
        <h1 className="text-3xl font-semibold text-ink-900">{content.seo.bot.title}</h1>
        <p className="mt-4 leading-7 text-ink-700">{content.seo.bot.description}</p>
        <p className="mt-4 leading-7 text-ink-700">{zh.seo.bot.description}</p>
        <ul className="mt-6 list-disc space-y-2 pl-5 text-ink-700">
          <li>
            <a href="/llms.txt">/llms.txt</a>
          </li>
          <li>
            <a href="/sitemap.xml">/sitemap.xml</a>
          </li>
          <li>
            <a href="/guides.xml">/guides.xml</a>
          </li>
        </ul>
      </article>
    </PageLayout>
  );
}
