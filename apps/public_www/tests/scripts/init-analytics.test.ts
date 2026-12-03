import { readFileSync } from 'node:fs';
import path from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  ANALYTICS_CONSENT_STORAGE_KEY,
  ANALYTICS_TRACK_EVENT,
} from '@/lib/analytics/consent';

const ROOT = path.resolve(__dirname, '../..');
const INIT_GTM = readFileSync(
  path.join(ROOT, 'public/scripts/init-gtm.js'),
  'utf8',
);
const INIT_PIXEL = readFileSync(
  path.join(ROOT, 'public/scripts/init-meta-pixel.js'),
  'utf8',
);
const nativePushState = history.pushState.bind(history);
const nativeReplaceState = history.replaceState.bind(history);

function setHostname(hostname: string): void {
  Object.defineProperty(window, 'location', {
    configurable: true,
    value: { hostname, href: `https://${hostname}/` },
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

function fbqCalls(): unknown[][] {
  const fbq = (
    window as Window & {
      fbq?: { queue?: ArrayLike<ArrayLike<unknown>> };
    }
  ).fbq;
  if (!fbq?.queue) {
    return [];
  }
  return Array.from(fbq.queue).map((args) => Array.from(args));
}

function fbqCallsWithoutEventId(): unknown[][] {
  return fbqCalls().map((call) => {
    const options = call[call.length - 1];
    if (
      !options
      || typeof options !== 'object'
      || !('eventID' in options)
    ) {
      return call;
    }
    const eventId = (options as { eventID: unknown }).eventID;
    expect(typeof eventId).toBe('string');
    expect(String(eventId).length).toBeGreaterThan(8);
    return call.slice(0, -1);
  });
}

function loadPixel(entries: Array<Record<string, unknown>> = []): void {
  setHostname('siutindei.com');
  setHtmlAttributes({
    'data-meta-pixel-id': '1234567890',
    'data-meta-pixel-allowed-hosts': 'siutindei.com',
  });
  window.localStorage.setItem(ANALYTICS_CONSENT_STORAGE_KEY, 'granted');
  window.dataLayer = entries;
  new Function(INIT_PIXEL)();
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
    history.pushState = nativePushState;
    history.replaceState = nativeReplaceState;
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

  it('forwards a listing view already on the dataLayer as ViewContent', () => {
    loadPixel([
      { event: 'gtm.js' },
      {
        event: 'view_item',
        item_id: 'act-1',
        item_name: 'Kowloon art',
        item_brand: 'Studio',
        price: 180,
        currency: 'HKD',
      },
    ]);

    expect(fbqCallsWithoutEventId()).toEqual([
      ['init', '1234567890'],
      ['track', 'PageView', {}],
      [
        'track',
        'ViewContent',
        {
          content_ids: ['act-1'],
          content_name: 'Kowloon art',
          value: 180,
          currency: 'HKD',
        },
      ],
    ]);
  });

  it('forwards a later lead and does not send the same entry twice', () => {
    const entry = {
      event: 'generate_lead',
      lead_type: 'whatsapp_activity',
      item_id: 'act-1',
      item_name: 'Kowloon art',
      price: 180,
      currency: 'HKD',
    };
    loadPixel([entry]);
    window.dispatchEvent(
      new CustomEvent(ANALYTICS_TRACK_EVENT, { detail: entry }),
    );

    expect(fbqCallsWithoutEventId().filter((call) => call[1] === 'Lead')).toEqual([
      [
        'track',
        'Lead',
        {
          content_ids: ['act-1'],
          content_name: 'Kowloon art',
          lead_type: 'whatsapp_activity',
        },
      ],
    ]);
  });

  it('uses the shared analytics event name', () => {
    expect(INIT_PIXEL).toContain(ANALYTICS_TRACK_EVENT);
  });

  it('forwards a search category and drops the query text', () => {
    loadPixel();
    window.dispatchEvent(
      new CustomEvent(ANALYTICS_TRACK_EVENT, {
        detail: {
          event: 'search',
          search_term: 'pottery',
          category_id: 'c1,c2',
          age: 4,
          area_id: 'a1',
        },
      }),
    );

    expect(fbqCallsWithoutEventId()).toEqual([
      ['init', '1234567890'],
      ['track', 'PageView', {}],
      ['track', 'Search', { content_category: 'c1,c2' }],
    ]);
  });

  it('sends a footer lead with only its lead type', () => {
    loadPixel();
    window.dispatchEvent(
      new CustomEvent(ANALYTICS_TRACK_EVENT, {
        detail: { event: 'generate_lead', lead_type: 'whatsapp_footer' },
      }),
    );

    expect(fbqCallsWithoutEventId()[2]).toEqual([
      'track',
      'Lead',
      { lead_type: 'whatsapp_footer' },
    ]);
  });

  it('sends another PageView when the URL changes without a reload', () => {
    history.pushState = (_state, _title, url) => {
      if (url) {
        (window.location as { href: string }).href = new URL(
          String(url),
          'https://siutindei.com',
        ).href;
      }
    };
    history.replaceState = history.pushState;
    loadPixel();

    const pageViews = () =>
      fbqCallsWithoutEventId().filter((call) => call[1] === 'PageView');
    expect(pageViews()).toHaveLength(1);

    history.pushState({}, '', '/en/about/');
    expect(pageViews()).toHaveLength(2);

    history.pushState({}, '', '/en/about/');
    expect(pageViews()).toHaveLength(2);

    history.replaceState({}, '', '/en/search/');
    expect(pageViews()).toHaveLength(3);

    (window.location as { href: string }).href = 'https://siutindei.com/en/';
    window.dispatchEvent(new PopStateEvent('popstate'));
    expect(pageViews()).toHaveLength(4);
  });
});
