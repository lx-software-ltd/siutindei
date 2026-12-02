import buildDefaults from '../../build-env.defaults.json';

/** Company named in the public footer, and the site that name links to. */
export const LX_SOFTWARE_NAME = 'LX Software';
export const LX_SOFTWARE_URL = 'https://www.lx-software.com';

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

/**
 * Hosts that may load GTM / Meta Pixel. Configured hosts stay first; the
 * build's own site host is always included so staging is not blocked when
 * the GitHub variable lists only production names.
 */
export function resolveAnalyticsAllowedHosts(
  configuredHosts: string,
  siteHost: string,
): string {
  const seen = new Set<string>();
  const hosts: string[] = [];

  function add(value: string): void {
    const host = value.trim().toLowerCase();
    if (host === '' || seen.has(host)) {
      return;
    }
    seen.add(host);
    hosts.push(host);
  }

  for (const part of configuredHosts.split(',')) {
    add(part);
  }
  add(siteHost);
  return hosts.join(',');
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
