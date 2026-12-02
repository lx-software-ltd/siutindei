import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { AnalyticsResourceHints } from '@/components/shared/analytics-resource-hints';
import { GoogleTagManager } from '@/components/shared/google-tag-manager';
import { MetaPixel } from '@/components/shared/meta-pixel';

const ENV_KEYS = [
  'NEXT_PUBLIC_SITE_ORIGIN',
  'NEXT_PUBLIC_STAGING_BADGE_ENABLED',
  'NEXT_PUBLIC_GTM_ID',
  'NEXT_PUBLIC_GTM_ALLOWED_HOSTS',
  'NEXT_PUBLIC_META_PIXEL_ID',
  'NEXT_PUBLIC_META_PIXEL_ALLOWED_HOSTS',
] as const;

describe('analytics tags', () => {
  const original: Record<string, string | undefined> = {};

  afterEach(() => {
    cleanup();
    document
      .querySelectorAll(
        'script[src^="/scripts/init-"], link[rel="preconnect"]',
      )
      .forEach((node) => node.remove());
    for (const key of ENV_KEYS) {
      if (original[key] === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = original[key];
      }
    }
  });

  function rememberEnv(): void {
    for (const key of ENV_KEYS) {
      original[key] = process.env[key];
    }
  }

  function useProduction(): void {
    rememberEnv();
    process.env.NEXT_PUBLIC_SITE_ORIGIN = 'https://siutindei.com';
    process.env.NEXT_PUBLIC_STAGING_BADGE_ENABLED = 'false';
    process.env.NEXT_PUBLIC_GTM_ID = 'GTM-TEST123';
    process.env.NEXT_PUBLIC_GTM_ALLOWED_HOSTS =
      'siutindei.com,www.siutindei.com';
    process.env.NEXT_PUBLIC_META_PIXEL_ID = '1234567890';
    process.env.NEXT_PUBLIC_META_PIXEL_ALLOWED_HOSTS = 'siutindei.com';
  }

  it('renders the vendor scripts on the production origin', () => {
    useProduction();

    render(<GoogleTagManager />);
    render(<MetaPixel />);
    render(<AnalyticsResourceHints />);

    expect(
      document.querySelector('script[src="/scripts/init-gtm.js"]'),
    ).not.toBeNull();
    expect(
      document.querySelector('script[src="/scripts/init-meta-pixel.js"]'),
    ).not.toBeNull();
    expect(document.querySelectorAll('link[rel="preconnect"]')).toHaveLength(2);
  });

  it('renders nothing on staging', () => {
    useProduction();
    process.env.NEXT_PUBLIC_SITE_ORIGIN = 'https://www-staging.siutindei.com';
    process.env.NEXT_PUBLIC_STAGING_BADGE_ENABLED = 'true';
    process.env.NEXT_PUBLIC_GTM_ALLOWED_HOSTS =
      'siutindei.com,www-staging.siutindei.com';

    expect(render(<GoogleTagManager />).container).toBeEmptyDOMElement();
    expect(render(<MetaPixel />).container).toBeEmptyDOMElement();
    expect(render(<AnalyticsResourceHints />).container).toBeEmptyDOMElement();
    expect(document.querySelector('script[src="/scripts/init-gtm.js"]')).toBeNull();
    expect(
      document.querySelector('script[src="/scripts/init-meta-pixel.js"]'),
    ).toBeNull();
  });

  it('renders nothing on localhost', () => {
    useProduction();
    process.env.NEXT_PUBLIC_SITE_ORIGIN = 'http://localhost:3100';
    delete process.env.NEXT_PUBLIC_STAGING_BADGE_ENABLED;

    expect(render(<GoogleTagManager />).container).toBeEmptyDOMElement();
    expect(render(<MetaPixel />).container).toBeEmptyDOMElement();
    expect(document.querySelector('script[src="/scripts/init-gtm.js"]')).toBeNull();
  });
});
