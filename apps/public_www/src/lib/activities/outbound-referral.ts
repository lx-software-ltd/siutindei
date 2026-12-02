/** Query values an organiser's analytics reads as a visit from this site. */
const SOURCE = 'siutindei';
const MEDIUM = 'referral';

/**
 * Hosts where an extra query string does not reach the organiser and can
 * stop the app from opening the profile. The browser referrer still names
 * the site. `wa.me` is listed so a short link such as `wa.me/message/…`
 * is left intact; a phone chat is handled before this list.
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

const SITE_LABELS = ['siutindei', 'com'] as const;

/** The lines the activity page copy supplies. A caller has to pass the locale's own wording. */
export interface ReferralCopy {
  readonly whatsappIntro: string;
  readonly emailSubject: string;
}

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
      name.startsWith('x-amz-') ||
      name.startsWith('x-goog-')
    ) {
      return true;
    }
  }
  return false;
}

/** A phone chat. Business short links (`wa.me/message/…`) already carry the business's own text. */
function isPhoneChat(url: URL): boolean {
  const host = bareHost(url.hostname);
  if (host === 'api.whatsapp.com') {
    return url.pathname.replace(/\/+$/, '') === '/send';
  }
  if (host === 'wa.me') {
    return /^\+?\d+$/.test(url.pathname.replace(/^\/+|\/+$/g, ''));
  }
  return false;
}

/** Appends a query without re-encoding the parameters the organiser already set. */
function appendRawQuery(href: string, extra: string): string {
  const hashAt = href.indexOf('#');
  const hash = hashAt === -1 ? '' : href.slice(hashAt);
  const beforeHash = hashAt === -1 ? href : href.slice(0, hashAt);
  const joiner = beforeHash.includes('?') ? '&' : '?';
  return `${beforeHash}${joiner}${extra}${hash}`;
}

function decodeKey(rawKey: string): string {
  try {
    return decodeURIComponent(rawKey.replace(/\+/g, ' '));
  } catch {
    return rawKey;
  }
}

/** Sets one query parameter and leaves every other parameter's encoding as it was. */
function upsertRawParam(href: string, name: string, value: string): string {
  const hashAt = href.indexOf('#');
  const hash = hashAt === -1 ? '' : href.slice(hashAt);
  const beforeHash = hashAt === -1 ? href : href.slice(0, hashAt);
  const queryAt = beforeHash.indexOf('?');
  const path = queryAt === -1 ? beforeHash : beforeHash.slice(0, queryAt);
  const query = queryAt === -1 ? '' : beforeHash.slice(queryAt + 1);
  const encoded = `${encodeURIComponent(name)}=${encodeURIComponent(value)}`;
  const parts = query === '' ? [] : query.split('&');
  let seen = false;
  const next = parts.flatMap((part) => {
    const eq = part.indexOf('=');
    const rawKey = eq === -1 ? part : part.slice(0, eq);
    if (decodeKey(rawKey).toLowerCase() !== name.toLowerCase()) {
      return [part];
    }
    if (seen) {
      return [];
    }
    seen = true;
    return [encoded];
  });
  if (!seen) {
    next.push(encoded);
  }
  return `${path}?${next.join('&')}${hash}`;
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
  return appendRawQuery(href, `utm_source=${SOURCE}&utm_medium=${MEDIUM}`);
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

function withWhatsappReferral(href: string, intro: string): string {
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return href;
  }
  if (!isPhoneChat(url)) {
    return href;
  }
  const existing = url.searchParams.get('text') ?? '';
  if (alreadyNamesSite(existing)) {
    return href;
  }
  const kept = existing.trim();
  return upsertRawParam(href, 'text', kept ? `${intro}\n${kept}` : intro);
}

function withEmailReferral(href: string, subject: string): string {
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return href;
  }
  if (url.protocol !== 'mailto:' || hasParam(url, 'subject')) {
    return href;
  }
  return upsertRawParam(href, 'subject', subject);
}

/** The href an organiser opens, with a source that organiser can see. */
export function referOutboundHref(href: string, copy: ReferralCopy): string {
  if (href.startsWith('mailto:')) {
    return withEmailReferral(href, copy.emailSubject);
  }
  try {
    const url = new URL(href);
    if (isPhoneChat(url)) {
      return withWhatsappReferral(href, copy.whatsappIntro);
    }
  } catch {
    return href;
  }
  return withWebsiteReferral(href);
}

/**
 * Opens an http(s) link in a new tab without `noreferrer`, which is what
 * lets the browser send a referrer. The site already sends
 * `Referrer-Policy: strict-origin-when-cross-origin`, so the destination
 * receives the origin and not the activity path. The attribute repeats
 * that policy so a stricter page policy cannot drop the origin.
 */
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
