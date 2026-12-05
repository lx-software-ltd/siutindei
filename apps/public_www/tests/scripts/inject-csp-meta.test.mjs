import { afterEach, describe, expect, it } from 'vitest';

import {
  buildCspDirectives,
  cspDirectiveNames,
  ignoredMetaDirectives,
} from '../../scripts/inject-csp-meta.mjs';

const envKeys = [
  'NEXT_PUBLIC_SITE_ORIGIN',
  'NEXT_PUBLIC_SEARCH_API_BASE_URL',
  'NEXT_PUBLIC_GTM_ID',
  'NEXT_PUBLIC_META_PIXEL_ID',
  'NEXT_PUBLIC_GOOGLE_MAPS_API_KEY',
];

describe('ignoredMetaDirectives', () => {
  it('flags frame-ancestors, report-uri, and sandbox', () => {
    expect(
      ignoredMetaDirectives(
        "default-src 'self'; report-uri /csp; sandbox allow-scripts",
      ),
    ).toEqual(['report-uri', 'sandbox']);
    expect(
      ignoredMetaDirectives("default-src 'self'; frame-ancestors 'none'"),
    ).toEqual(['frame-ancestors']);
  });

  it('matches directive names without regard to case', () => {
    expect(
      ignoredMetaDirectives("Default-Src 'self'; Frame-Ancestors 'none'"),
    ).toEqual(['frame-ancestors']);
  });

  it('ignores a trailing semicolon', () => {
    expect(
      ignoredMetaDirectives("default-src 'self'; frame-ancestors 'none';"),
    ).toEqual(['frame-ancestors']);
  });

  it('accepts a meta policy that omits header-only directives', () => {
    expect(
      ignoredMetaDirectives("default-src 'self'; base-uri 'self'; object-src 'none'"),
    ).toEqual([]);
  });
});

describe('buildCspDirectives search override', () => {
  const original = {};

  afterEach(() => {
    for (const key of envKeys) {
      if (original[key] === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = original[key];
      }
    }
  });

  function rememberEnv() {
    for (const key of envKeys) {
      original[key] = process.env[key];
      delete process.env[key];
    }
  }

  it('keeps connect-src self when search uses the site origin', () => {
    rememberEnv();
    process.env.NEXT_PUBLIC_SITE_ORIGIN = 'https://example.com';

    const policy = buildCspDirectives([]);
    expect(policy).toContain("connect-src 'self' https://api.lx-software.com");
    expect(policy).not.toContain('https://example.com');
  });

  it('allows a different local search origin', () => {
    rememberEnv();
    process.env.NEXT_PUBLIC_SITE_ORIGIN = 'http://localhost:3100';
    process.env.NEXT_PUBLIC_SEARCH_API_BASE_URL =
      'https://www-staging.example.com/';

    expect(buildCspDirectives([])).toContain(
      "connect-src 'self' https://www-staging.example.com https://api.lx-software.com",
    );
  });

  it('omits directives a meta element cannot deliver', () => {
    rememberEnv();

    const policy = buildCspDirectives([]);
    const names = cspDirectiveNames(policy);

    expect(ignoredMetaDirectives(policy)).toEqual([]);
    expect(names).not.toContain('frame-ancestors');
    expect(names).not.toContain('report-uri');
    expect(names).not.toContain('sandbox');
    expect(names).toContain('base-uri');
    expect(names).toContain('object-src');
  });

  it('adds Google Analytics and Meta Pixel origins when IDs are set', () => {
    rememberEnv();
    process.env.NEXT_PUBLIC_GTM_ID = 'GTM-TEST123';
    process.env.NEXT_PUBLIC_META_PIXEL_ID = '1234567890';

    const policy = buildCspDirectives([]);
    expect(policy).toContain('https://www.googletagmanager.com');
    expect(policy).toContain('https://www.google-analytics.com');
    expect(policy).toContain('https://connect.facebook.net');
    expect(policy).toContain('https://www.facebook.com');
  });
});
