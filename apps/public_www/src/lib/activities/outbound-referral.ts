import type { Locale } from '@/content/locales';

/** Query values an organiser's analytics reads as a visit from this site. */
const SOURCE = 'siutindei';
const MEDIUM = 'referral';

/**
 * Hosts where an extra query string does not reach the organiser and can
 * stop the app from opening the profile. The browser referrer still names
 * the site. `wa.me` is listed so a non-chat URL is left intact; chat links
 * are handled before this list.
 */
const QUERY_FREE_SUFFIXES = [
  'instagram.com',
  'facebook.com',
  'fb.com',
  'fb.me',
  'messenger.com',
  'tiktok.com',
  'twitter.com',
  'x.com',
  't.co',
  'xiaohongshu.com',
  'xhslink.com',
  'whatsapp.com',
  'wa.me',
  'weixin.qq.com',
  'wechat.com',
  'youtube.com',
  'youtu.be',
  'threads.net',
  'linkedin.com',
  'siutindei.com',
] as const;

const WHATSAPP_CHAT_HOSTS = new Set(['wa.me', 'api.whatsapp.com']);

const SITE_LABELS = ['siutindei', 'com'] as const;

const WHATSAPP_INTRO: Record<Locale, string> = {
  en: 'Hi, I found you on Siu Tin Dei (siutindei.com).',
  'zh-HK': '你好，我在小天地 Siu Tin Dei（siutindei.com）看到你們。',
};

const EMAIL_SUBJECT: Record<Locale, string> = {
  en: 'From Siu Tin Dei (siutindei.com)',
  'zh-HK': '來自小天地 Siu Tin Dei（siutindei.com）',
};

function bareHost(hostname: string): string {
  return hostname.toLowerCase().replace(/\.$/, '');
}

function hostIs(hostname: string, suffix: string): boolean {
  return hostname === suffix || hostname.endsWith(`.${suffix}`);
}

function leavesQueryAlone(hostname: string): boolean {
  return QUERY_FREE_SUFFIXES.some((suffix) => hostIs(hostname, suffix));
}

function hasParam(url: URL, name: string): boolean {
  const target = name.toLowerCase();
  for (const key of url.searchParams.keys()) {
    if (key.toLowerCase() === target) {
      return true;
    }
  }
  return false;
}

/** A signed query breaks if we append parameters, so the referrer is the only signal. */
function looksSigned(url: URL): boolean {
  for (const key of url.searchParams.keys()) {
    const name = key.toLowerCase();
    if (
      name === 'signature' ||
      name === 'sig' ||
      name === 'md5' ||
      name.startsWith('x-amz-')
    ) {
      return true;
    }
  }
  return false;
}

function withQuery(url: URL): string {
  const query = url.searchParams.toString().replace(/\+/g, '%20');
  return `${url.origin}${url.pathname}${query ? `?${query}` : ''}${url.hash}`;
}

function withWebsiteReferral(href: string): string {
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return href;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return href;
  }
  if (leavesQueryAlone(bareHost(url.hostname)) || hasParam(url, 'utm_source') || looksSigned(url)) {
    return href;
  }
  url.searchParams.set('utm_source', SOURCE);
  url.searchParams.set('utm_medium', MEDIUM);
  return withQuery(url);
}

function hostIsOurs(hostname: string): boolean {
  const labels = hostname.toLowerCase().split('.').filter((label) => label.length > 0);
  if (labels.length < SITE_LABELS.length) {
    return false;
  }
  const start = labels.length - SITE_LABELS.length;
  return SITE_LABELS.every((label, index) => labels[start + index] === label);
}

/** True when the message already names this site, and not a lookalike host. */
function alreadyNamesSite(text: string): boolean {
  const pieces = text.split(/[^A-Za-z0-9.-]+/);
  for (const piece of pieces) {
    const candidate = piece.replace(/^\.+|\.+$/g, '');
    if (!candidate.includes('.')) {
      continue;
    }
    try {
      if (hostIsOurs(new URL(`https://${candidate}`).hostname)) {
        return true;
      }
    } catch {
      // A token that is not a host does not name the site.
    }
  }
  return false;
}

function withWhatsappReferral(href: string, locale: Locale): string {
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return href;
  }
  if (!WHATSAPP_CHAT_HOSTS.has(bareHost(url.hostname))) {
    return href;
  }
  const existing = url.searchParams.get('text') ?? '';
  if (alreadyNamesSite(existing)) {
    return href;
  }
  const intro = WHATSAPP_INTRO[locale];
  const kept = existing.trim();
  url.searchParams.set('text', kept ? `${intro}\n${kept}` : intro);
  return withQuery(url);
}

function withEmailReferral(href: string, locale: Locale): string {
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return href;
  }
  if (url.protocol !== 'mailto:') {
    return href;
  }
  if (hasParam(url, 'subject')) {
    return href;
  }
  url.searchParams.set('subject', EMAIL_SUBJECT[locale]);
  const query = url.searchParams.toString().replace(/\+/g, '%20');
  return query ? `mailto:${url.pathname}?${query}` : `mailto:${url.pathname}`;
}

/** The href an organiser opens, with a source that organiser can see. */
export function referOutboundHref(href: string, locale: Locale): string {
  if (href.startsWith('mailto:')) {
    return withEmailReferral(href, locale);
  }
  try {
    const host = bareHost(new URL(href).hostname);
    if (WHATSAPP_CHAT_HOSTS.has(host)) {
      return withWhatsappReferral(href, locale);
    }
  } catch {
    return href;
  }
  return withWebsiteReferral(href);
}

/** Sends the site origin on a cross-origin navigation, and not the activity path. */
export function externalAnchorProps(href: string): {
  readonly target: '_blank';
  readonly rel: 'noopener nofollow';
  readonly referrerPolicy: 'strict-origin-when-cross-origin';
} | Record<string, never> {
  if (!/^https?:\/\//i.test(href)) {
    return {};
  }
  return {
    target: '_blank',
    rel: 'noopener nofollow',
    referrerPolicy: 'strict-origin-when-cross-origin',
  };
}
