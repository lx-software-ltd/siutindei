import { listGuides } from '@/lib/guides';

export const dynamic = 'force-static';
import { localizePath } from '@/lib/locale-routing';
import { ROUTES } from '@/lib/routes';
import { getSiteOrigin } from '@/lib/seo';

function escapeXml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

/** A feed of the guide pages, one item per locale. */
export function GET(): Response {
  const siteOrigin = getSiteOrigin();
  const items = (['en', 'zh-HK'] as const).flatMap((locale) =>
    listGuides(locale).map((guide) => {
      const url = new URL(localizePath(`${ROUTES.guides}/${guide.slug}`, locale), siteOrigin).toString();
      return [
        '<item>',
        `<title>${escapeXml(guide.title)}</title>`,
        `<link>${escapeXml(url)}</link>`,
        `<guid>${escapeXml(url)}</guid>`,
        `<description>${escapeXml(guide.intro[0] ?? '')}</description>`,
        '</item>',
      ].join('');
    }),
  );
  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0">',
    '<channel>',
    '<title>Siu Tin Dei guides</title>',
    `<link>${escapeXml(new URL(localizePath(ROUTES.guides, 'en'), siteOrigin).toString())}</link>`,
    '<description>Guides written from listings on Siu Tin Dei.</description>',
    ...items,
    '</channel>',
    '</rss>',
  ].join('');
  return new Response(xml, {
    headers: { 'content-type': 'application/rss+xml; charset=utf-8' },
  });
}
