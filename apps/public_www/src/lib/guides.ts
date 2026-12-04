import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { SUPPORTED_LOCALES, type Locale } from '@/content/locales';
import { localizePath } from '@/lib/locale-routing';
import { ROUTES } from '@/lib/routes';

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const LINK_LINE = /^\[([^\]]+)\]\(([^)]+)\)$/;

export interface GuideSection {
  readonly id: string;
  readonly heading: string;
  readonly paragraphs: readonly string[];
  readonly bullets?: readonly string[];
  readonly links?: readonly { readonly href: string; readonly label: string }[];
}

export interface GuideDocument {
  readonly slug: string;
  readonly locale: Locale;
  readonly title: string;
  readonly intro: readonly string[];
  readonly sections: readonly GuideSection[];
}

function guidesRoot(): string {
  const candidates = [
    join(process.cwd(), 'content/guides'),
    join(process.cwd(), '../../content/guides'),
  ];
  return candidates.find((dir) => existsSync(dir)) ?? candidates[0];
}

function sectionId(heading: string, used: Set<string>): string {
  const base = heading
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fff]+/gi, '-')
    .replace(/^-|-$/g, '') || 'section';
  let id = base;
  let n = 2;
  while (used.has(id)) {
    id = `${base}-${n}`;
    n += 1;
  }
  used.add(id);
  return id;
}

/** A small subset: a title, intro paragraphs, then `##` sections with paragraphs, bullets and links. */
export function parseGuideMarkdown(slug: string, locale: Locale, markdown: string): GuideDocument {
  const lines = markdown.replace(/^\uFEFF/, '').split(/\r?\n/);
  let title = slug;
  const intro: string[] = [];
  const sections: GuideSection[] = [];
  const usedIds = new Set<string>();
  let mode: 'intro' | 'section' = 'intro';
  let current: {
    id: string;
    heading: string;
    paragraphs: string[];
    bullets: string[];
    links: { href: string; label: string }[];
  } | null = null;

  function flush() {
    if (!current) {
      return;
    }
    sections.push({
      id: current.id,
      heading: current.heading,
      paragraphs: current.paragraphs,
      ...(current.bullets.length > 0 ? { bullets: current.bullets } : {}),
      ...(current.links.length > 0 ? { links: current.links } : {}),
    });
    current = null;
  }

  for (const raw of lines) {
    const line = raw.trim();
    if (line.startsWith('# ')) {
      title = line.slice(2).trim();
      continue;
    }
    if (line.startsWith('## ')) {
      flush();
      mode = 'section';
      const heading = line.slice(3).trim();
      current = {
        id: sectionId(heading, usedIds),
        heading,
        paragraphs: [],
        bullets: [],
        links: [],
      };
      continue;
    }
    if (line === '') {
      continue;
    }
    const link = LINK_LINE.exec(line);
    if (mode === 'section' && current && link) {
      current.links.push({ label: link[1], href: link[2] });
      continue;
    }
    if (mode === 'section' && current && line.startsWith('- ')) {
      current.bullets.push(line.slice(2).trim());
      continue;
    }
    if (mode === 'section' && current) {
      current.paragraphs.push(line);
      continue;
    }
    intro.push(line);
  }
  flush();

  return { slug, locale, title, intro, sections };
}

export function listGuides(locale: Locale): readonly GuideDocument[] {
  const dir = join(guidesRoot(), locale);
  if (!existsSync(dir)) {
    return [];
  }
  return readdirSync(dir)
    .filter((name) => name.endsWith('.md') && SLUG.test(name.slice(0, -3)))
    .sort()
    .map((name) => {
      const slug = name.slice(0, -3);
      return parseGuideMarkdown(slug, locale, readFileSync(join(dir, name), 'utf8'));
    });
}

export function guideBySlug(locale: Locale, slug: string): GuideDocument | null {
  return listGuides(locale).find((guide) => guide.slug === slug) ?? null;
}

/** A guide link. A slug that is not a filename segment stays on the index. */
export function guidePath(locale: Locale, slug: string): string {
  if (!SLUG.test(slug)) {
    return localizePath(ROUTES.guides, locale);
  }
  return localizePath(`${ROUTES.guides}/${encodeURIComponent(slug)}`, locale);
}

export function guideParams(): Array<{ locale: Locale; slug: string }> {
  const params = SUPPORTED_LOCALES.flatMap((locale) =>
    listGuides(locale).map((guide) => ({ locale, slug: guide.slug })),
  );
  return params;
}
