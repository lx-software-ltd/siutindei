import buildDefaults from '../../build-env.defaults.json';

/** Company named in the public footer, and the site that name links to. */
export const LX_SOFTWARE_NAME = 'LX Software';
export const LX_SOFTWARE_URL = 'https://www.lx-software.com';

/**
 * One-way WhatsApp Channel. The two-way chat stays on `contact.whatsappUrl`.
 * The query string is the footer campaign, so both locales share this href.
 */
export const WHATSAPP_CHANNEL_URL =
  'https://whatsapp.com/channel/0029Vb9SOZPI1rcqDrHawb0k?utm_source=website&utm_medium=footer&utm_campaign=channel';

interface SiteContact {
  readonly email: string;
  readonly whatsappUrl: string;
  readonly whatsappDisplay: string;
  readonly instagramUrl: string;
  readonly facebookUrl: string;
}

export interface SearchConfig {
  readonly stagingSearchDataEnabled: boolean;
  readonly stagingSearchFixtureUrl: string;
  readonly apiBaseUrl: string;
  readonly apiKey: string;
  readonly attestationToken: string;
  readonly searchAreaScope: string;
}

export interface SiteConfig {
  readonly siteOrigin: string;
  readonly siteName: string;
  readonly siteTagline: string;
  readonly stagingBadgeEnabled: boolean;
  readonly contact: SiteContact;
  readonly search: SearchConfig;
}

export interface PublicSiteConfig {
  readonly whatsappUrl?: string;
  readonly whatsappDisplay?: string;
  readonly contactEmail?: string;
  readonly instagramUrl?: string;
  readonly facebookUrl?: string;
}

function trimEnv(value: string | undefined): string {
  return (value ?? '').trim();
}

function contactValue(
  envValue: string | undefined,
  fallback: string,
): string {
  return trimEnv(envValue) || fallback;
}

function readBooleanEnv(value: string | undefined): boolean {
  const raw = trimEnv(value).toLowerCase();
  return raw === 'true' || raw === '1' || raw === 'yes';
}

export function getSiteConfig(): SiteConfig {
  return {
    siteOrigin: trimEnv(process.env.NEXT_PUBLIC_SITE_ORIGIN),
    siteName: trimEnv(process.env.NEXT_PUBLIC_SITE_NAME),
    siteTagline: trimEnv(process.env.NEXT_PUBLIC_SITE_TAGLINE),
    stagingBadgeEnabled: readBooleanEnv(
      process.env.NEXT_PUBLIC_STAGING_BADGE_ENABLED,
    ),
    contact: {
      email: contactValue(
        process.env.NEXT_PUBLIC_EMAIL,
        buildDefaults.contactEmail,
      ),
      whatsappUrl: contactValue(
        process.env.NEXT_PUBLIC_WHATSAPP_URL,
        buildDefaults.whatsappUrl,
      ),
      whatsappDisplay: buildDefaults.whatsappDisplay,
      instagramUrl: trimEnv(process.env.NEXT_PUBLIC_INSTAGRAM_URL),
      facebookUrl: trimEnv(process.env.NEXT_PUBLIC_FACEBOOK_URL),
    },
    search: getSearchConfig(),
  };
}

export function getSearchConfig(): SearchConfig {
  const stagingSearchDataEnabled = readBooleanEnv(
    process.env.NEXT_PUBLIC_STAGING_SEARCH_DATA_ENABLED,
  );
  const siteOrigin = trimEnv(process.env.NEXT_PUBLIC_SITE_ORIGIN).replace(
    /\/$/,
    '',
  );
  const explicitFixtureUrl = trimEnv(
    process.env.NEXT_PUBLIC_STAGING_SEARCH_FIXTURE_URL,
  );
  const stagingSearchFixtureUrl =
    explicitFixtureUrl
    || (stagingSearchDataEnabled && siteOrigin
      ? `${siteOrigin}/fixtures/activity_search_staging.json`
      : '');
  const explicitApiBaseUrl = trimEnv(process.env.NEXT_PUBLIC_SEARCH_API_BASE_URL);

  return {
    stagingSearchDataEnabled,
    stagingSearchFixtureUrl,
    apiBaseUrl: explicitApiBaseUrl || siteOrigin,
    apiKey: trimEnv(process.env.NEXT_PUBLIC_SEARCH_API_KEY),
    attestationToken: trimEnv(process.env.NEXT_PUBLIC_DEVICE_ATTESTATION_TOKEN),
    searchAreaScope: trimEnv(process.env.NEXT_PUBLIC_SEARCH_AREA_SCOPE),
  };
}

export function getCopyrightYear(): number {
  const raw = trimEnv(process.env.NEXT_PUBLIC_BUILD_YEAR);
  const parsed = Number.parseInt(raw, 10);
  if (Number.isFinite(parsed) && parsed >= 2000 && parsed <= 2100) {
    return parsed;
  }

  return new Date().getFullYear();
}

export function getGoogleMapsApiKey(): string {
  return trimEnv(process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY);
}

export function getGtmId(): string {
  return trimEnv(process.env.NEXT_PUBLIC_GTM_ID);
}

export function getGtmAllowedHosts(): string {
  return trimEnv(process.env.NEXT_PUBLIC_GTM_ALLOWED_HOSTS);
}

export function getMetaPixelId(): string {
  return trimEnv(process.env.NEXT_PUBLIC_META_PIXEL_ID);
}

export function getMetaPixelAllowedHosts(): string {
  return trimEnv(process.env.NEXT_PUBLIC_META_PIXEL_ALLOWED_HOSTS);
}

function normalizeHostList(configuredHosts: string): string[] {
  const seen = new Set<string>();
  const hosts: string[] = [];
  for (const part of configuredHosts.split(',')) {
    const host = part.trim().toLowerCase();
    if (host === '' || seen.has(host)) {
      continue;
    }
    seen.add(host);
    hosts.push(host);
  }
  return hosts;
}

function isLocalOrStagingHost(host: string): boolean {
  return (
    host === 'localhost'
    || host === '127.0.0.1'
    || host === '::1'
    || host.endsWith('.localhost')
    || host.includes('staging')
  );
}

function siteHostFromEnv(): string {
  const raw = trimEnv(process.env.NEXT_PUBLIC_SITE_ORIGIN);
  if (raw === '') {
    return '';
  }
  try {
    return new URL(raw).hostname.toLowerCase();
  } catch {
    return '';
  }
}

/** Allow-list with local and staging names removed. */
export function productionAnalyticsHosts(configuredHosts: string): string {
  return normalizeHostList(configuredHosts)
    .filter((host) => !isLocalOrStagingHost(host))
    .join(',');
}

/**
 * True only when this build is the production site and its host is on the
 * allow-list. Staging and local builds do not load Google or Meta tags.
 */
export function isProductionAnalyticsBuild(configuredHosts: string): boolean {
  if (readBooleanEnv(process.env.NEXT_PUBLIC_STAGING_BADGE_ENABLED)) {
    return false;
  }
  const siteHost = siteHostFromEnv();
  if (siteHost === '' || isLocalOrStagingHost(siteHost)) {
    return false;
  }
  return productionAnalyticsHosts(configuredHosts)
    .split(',')
    .includes(siteHost);
}

export function resolvePublicSiteConfig(): PublicSiteConfig {
  const { email, whatsappUrl, whatsappDisplay, instagramUrl, facebookUrl } =
    getSiteConfig().contact;

  return {
    ...(whatsappUrl ? { whatsappUrl } : {}),
    ...(whatsappDisplay ? { whatsappDisplay } : {}),
    ...(email ? { contactEmail: email } : {}),
    ...(instagramUrl ? { instagramUrl } : {}),
    ...(facebookUrl ? { facebookUrl } : {}),
  };
}
