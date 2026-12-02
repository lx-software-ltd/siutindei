import { afterEach, describe, expect, it } from 'vitest';

import {
  getCopyrightYear,
  getSearchConfig,
  getSiteConfig,
  isProductionAnalyticsBuild,
  productionAnalyticsHosts,
} from '@/lib/site-config';

describe('getCopyrightYear', () => {
  const originalYear = process.env.NEXT_PUBLIC_BUILD_YEAR;

  afterEach(() => {
    if (originalYear === undefined) {
      delete process.env.NEXT_PUBLIC_BUILD_YEAR;
    } else {
      process.env.NEXT_PUBLIC_BUILD_YEAR = originalYear;
    }
  });

  it('uses NEXT_PUBLIC_BUILD_YEAR when valid', () => {
    process.env.NEXT_PUBLIC_BUILD_YEAR = '2030';
    expect(getCopyrightYear()).toBe(2030);
  });

  it('falls back when env is missing or invalid', () => {
    delete process.env.NEXT_PUBLIC_BUILD_YEAR;
    expect(getCopyrightYear()).toBe(new Date().getFullYear());
  });
});

describe('public contacts', () => {
  const envKeys = [
    'NEXT_PUBLIC_EMAIL',
    'NEXT_PUBLIC_WHATSAPP_URL',
    'NEXT_PUBLIC_INSTAGRAM_URL',
    'NEXT_PUBLIC_FACEBOOK_URL',
  ] as const;
  const original: Record<string, string | undefined> = {};

  afterEach(() => {
    for (const key of envKeys) {
      if (original[key] === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = original[key];
      }
    }
  });

  it('uses the shared defaults when env is unset', () => {
    for (const key of envKeys) {
      original[key] = process.env[key];
      delete process.env[key];
    }

    expect(getSiteConfig().contact).toMatchObject({
      email: 'hello@siutindei.com',
      whatsappUrl: 'https://wa.me/85294460861',
      whatsappDisplay: '+852 9446 0861',
      instagramUrl: '',
      facebookUrl: '',
    });
  });

  it('reads optional Instagram and Facebook profile URLs', () => {
    for (const key of envKeys) {
      original[key] = process.env[key];
    }
    process.env.NEXT_PUBLIC_INSTAGRAM_URL =
      ' https://www.instagram.com/studio_example ';
    process.env.NEXT_PUBLIC_FACEBOOK_URL =
      ' https://www.facebook.com/studio_example ';

    expect(getSiteConfig().contact.instagramUrl).toBe(
      'https://www.instagram.com/studio_example',
    );
    expect(getSiteConfig().contact.facebookUrl).toBe(
      'https://www.facebook.com/studio_example',
    );
  });

  it('lets NEXT_PUBLIC_EMAIL and NEXT_PUBLIC_WHATSAPP_URL override', () => {
    for (const key of envKeys) {
      original[key] = process.env[key];
    }
    process.env.NEXT_PUBLIC_EMAIL = 'hello@example.com';
    process.env.NEXT_PUBLIC_WHATSAPP_URL = 'https://wa.me/85200000000';

    expect(getSiteConfig().contact).toMatchObject({
      email: 'hello@example.com',
      whatsappUrl: 'https://wa.me/85200000000',
      whatsappDisplay: '+852 9446 0861',
    });
  });
});

describe('production analytics hosts', () => {
  const envKeys = [
    'NEXT_PUBLIC_SITE_ORIGIN',
    'NEXT_PUBLIC_STAGING_BADGE_ENABLED',
  ] as const;
  const original: Record<string, string | undefined> = {};

  afterEach(() => {
    for (const key of envKeys) {
      if (original[key] === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = original[key];
      }
    }
  });

  function rememberEnv(): void {
    for (const key of envKeys) {
      original[key] = process.env[key];
    }
  }

  it('keeps production hosts and drops staging and localhost', () => {
    expect(
      productionAnalyticsHosts(
        ' siutindei.com, www.siutindei.com, www-staging.siutindei.com, localhost ',
      ),
    ).toBe('siutindei.com,www.siutindei.com');
  });

  it('enables analytics only for the production origin', () => {
    rememberEnv();
    process.env.NEXT_PUBLIC_STAGING_BADGE_ENABLED = 'false';
    process.env.NEXT_PUBLIC_SITE_ORIGIN = 'https://siutindei.com';

    expect(
      isProductionAnalyticsBuild('siutindei.com,www.siutindei.com'),
    ).toBe(true);
  });

  it('stays off for staging even when that host is listed', () => {
    rememberEnv();
    process.env.NEXT_PUBLIC_STAGING_BADGE_ENABLED = 'true';
    process.env.NEXT_PUBLIC_SITE_ORIGIN = 'https://www-staging.siutindei.com';

    expect(
      isProductionAnalyticsBuild(
        'siutindei.com,www.siutindei.com,www-staging.siutindei.com',
      ),
    ).toBe(false);
  });

  it('stays off for localhost', () => {
    rememberEnv();
    delete process.env.NEXT_PUBLIC_STAGING_BADGE_ENABLED;
    process.env.NEXT_PUBLIC_SITE_ORIGIN = 'http://localhost:3100';

    expect(
      isProductionAnalyticsBuild('siutindei.com,localhost'),
    ).toBe(false);
  });
});

describe('getSearchConfig', () => {
  const envKeys = [
    'NEXT_PUBLIC_STAGING_SEARCH_DATA_ENABLED',
    'NEXT_PUBLIC_SITE_ORIGIN',
    'NEXT_PUBLIC_STAGING_SEARCH_FIXTURE_URL',
    'NEXT_PUBLIC_SEARCH_API_BASE_URL',
    'NEXT_PUBLIC_SEARCH_API_KEY',
    'NEXT_PUBLIC_DEVICE_ATTESTATION_TOKEN',
  ] as const;

  const original: Record<string, string | undefined> = {};

  afterEach(() => {
    for (const key of envKeys) {
      if (original[key] === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = original[key];
      }
    }
  });

  it('derives staging fixture URL from site origin when enabled', () => {
    for (const key of envKeys) {
      original[key] = process.env[key];
    }
    process.env.NEXT_PUBLIC_STAGING_SEARCH_DATA_ENABLED = 'true';
    process.env.NEXT_PUBLIC_SITE_ORIGIN = 'http://localhost:3000/';
    delete process.env.NEXT_PUBLIC_STAGING_SEARCH_FIXTURE_URL;
    delete process.env.NEXT_PUBLIC_SEARCH_API_BASE_URL;

    expect(getSearchConfig()).toEqual({
      stagingSearchDataEnabled: true,
      stagingSearchFixtureUrl:
        'http://localhost:3000/fixtures/activity_search_staging.json',
      apiBaseUrl: 'http://localhost:3000',
      apiKey: '',
      attestationToken: '',
      searchAreaScope: '',
    });
  });

  it('prefers explicit fixture URL and live API settings', () => {
    for (const key of envKeys) {
      original[key] = process.env[key];
    }
    process.env.NEXT_PUBLIC_STAGING_SEARCH_DATA_ENABLED = 'false';
    process.env.NEXT_PUBLIC_SITE_ORIGIN = 'https://example.com';
    process.env.NEXT_PUBLIC_STAGING_SEARCH_FIXTURE_URL =
      'https://cdn.example.com/fixture.json';
    delete process.env.NEXT_PUBLIC_SEARCH_API_BASE_URL;
    process.env.NEXT_PUBLIC_SEARCH_API_KEY = 'test-key';
    process.env.NEXT_PUBLIC_DEVICE_ATTESTATION_TOKEN = 'test-token';

    expect(getSearchConfig()).toEqual({
      stagingSearchDataEnabled: false,
      stagingSearchFixtureUrl: 'https://cdn.example.com/fixture.json',
      apiBaseUrl: 'https://example.com',
      apiKey: 'test-key',
      attestationToken: 'test-token',
      searchAreaScope: '',
    });
  });

  it('lets a local search base URL override the site origin', () => {
    for (const key of envKeys) {
      original[key] = process.env[key];
    }
    process.env.NEXT_PUBLIC_SITE_ORIGIN = 'http://localhost:3000';
    process.env.NEXT_PUBLIC_SEARCH_API_BASE_URL =
      'https://www-staging.example.com';

    expect(getSearchConfig().apiBaseUrl).toBe('https://www-staging.example.com');
  });
});
