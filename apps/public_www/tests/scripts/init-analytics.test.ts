import { readFileSync } from 'node:fs';
import path from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { ANALYTICS_CONSENT_STORAGE_KEY } from '@/lib/analytics/consent';

const ROOT = path.resolve(__dirname, '../..');
const INIT_GTM = readFileSync(
  path.join(ROOT, 'public/scripts/init-gtm.js'),
  'utf8',
);
const INIT_PIXEL = readFileSync(
  path.join(ROOT, 'public/scripts/init-meta-pixel.js'),
  'utf8',
);

function setHostname(hostname: string): void {
  Object.defineProperty(window, 'location', {
    configurable: true,
    value: { hostname },
  });
}

function setHtmlAttributes(attrs: Record<string, string>): void {
  const html = document.documentElement;
  for (const name of [...html.getAttributeNames()]) {
    html.removeAttribute(name);
  }
  for (const [name, value] of Object.entries(attrs)) {
    html.setAttribute(name, value);
  }
}

function vendorScripts(): string[] {
  return [...document.querySelectorAll('script')]
    .map((script) => script.getAttribute('src') ?? '')
    .filter((src) => {
      try {
        const url = new URL(src);
        const host = url.hostname.toLowerCase();
        return (
          host === 'www.googletagmanager.com'
          || (host === 'connect.facebook.net'
            && url.pathname.endsWith('/fbevents.js'))
        );
      } catch {
        return false;
      }
    });
}

describe('init analytics scripts', () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.head.replaceChildren();
    document.body.replaceChildren();
    const bootstrap = document.createElement('script');
    document.head.appendChild(bootstrap);
    Reflect.deleteProperty(window, 'dataLayer');
    Reflect.deleteProperty(window, 'fbq');
    Reflect.deleteProperty(window, '_fbq');
  });

  afterEach(() => {
    window.localStorage.clear();
  });

  it('loads gtm.js on an allow-listed host after consent', () => {
    setHostname('siutindei.com');
    setHtmlAttributes({
      'data-gtm-id': 'GTM-TEST123',
      'data-gtm-allowed-hosts': 'siutindei.com,www.siutindei.com',
    });
    window.localStorage.setItem(ANALYTICS_CONSENT_STORAGE_KEY, 'granted');

    new Function(INIT_GTM)();

    expect(vendorScripts()).toEqual([
      'https://www.googletagmanager.com/gtm.js?id=GTM-TEST123',
    ]);
    expect(window.dataLayer?.[0]).toMatchObject({ event: 'gtm.js' });
  });

  it('does not load gtm.js when the current host is not allow-listed', () => {
    setHostname('www-staging.siutindei.com');
    setHtmlAttributes({
      'data-gtm-id': 'GTM-TEST123',
      'data-gtm-allowed-hosts': 'siutindei.com,www.siutindei.com',
    });
    window.localStorage.setItem(ANALYTICS_CONSENT_STORAGE_KEY, 'granted');

    new Function(INIT_GTM)();

    expect(vendorScripts()).toEqual([]);
  });

  it('loads gtm.js on staging when the allow-list includes the site host', () => {
    setHostname('www-staging.siutindei.com');
    setHtmlAttributes({
      'data-gtm-id': 'GTM-TEST123',
      'data-gtm-allowed-hosts':
        'siutindei.com,www.siutindei.com,www-staging.siutindei.com',
    });
    window.localStorage.setItem(ANALYTICS_CONSENT_STORAGE_KEY, 'granted');

    new Function(INIT_GTM)();

    expect(vendorScripts()).toEqual([
      'https://www.googletagmanager.com/gtm.js?id=GTM-TEST123',
    ]);
  });

  it('loads the Meta Pixel on an allow-listed host after consent', () => {
    setHostname('siutindei.com');
    setHtmlAttributes({
      'data-meta-pixel-id': '1234567890',
      'data-meta-pixel-allowed-hosts': 'siutindei.com',
    });
    window.localStorage.setItem(ANALYTICS_CONSENT_STORAGE_KEY, 'granted');

    new Function(INIT_PIXEL)();

    expect(vendorScripts()).toEqual([
      'https://connect.facebook.net/en_US/fbevents.js',
    ]);
    expect(typeof (window as Window & { fbq?: unknown }).fbq).toBe(
      'function',
    );
  });

  it('does not load vendor scripts until consent is granted', () => {
    setHostname('siutindei.com');
    setHtmlAttributes({
      'data-gtm-id': 'GTM-TEST123',
      'data-gtm-allowed-hosts': 'siutindei.com',
      'data-meta-pixel-id': '1234567890',
      'data-meta-pixel-allowed-hosts': 'siutindei.com',
    });

    new Function(INIT_GTM)();
    new Function(INIT_PIXEL)();
    expect(vendorScripts()).toEqual([]);

    window.dispatchEvent(new Event('siutindei-analytics-consent-granted'));
    expect(vendorScripts().sort()).toEqual([
      'https://connect.facebook.net/en_US/fbevents.js',
      'https://www.googletagmanager.com/gtm.js?id=GTM-TEST123',
    ]);
  });
});
