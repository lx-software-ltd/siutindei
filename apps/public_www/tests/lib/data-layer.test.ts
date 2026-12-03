import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  ANALYTICS_CONSENT_DENIED_EVENT,
  ANALYTICS_CONSENT_GRANTED_EVENT,
  ANALYTICS_CONSENT_STORAGE_KEY,
  ANALYTICS_TRACK_EVENT,
} from '@/lib/analytics/consent';
import {
  itemFieldsFromListing,
  pushDataLayerEvent,
  searchFieldsFromFilters,
  trackGenerateLead,
  trackSearch,
  trackViewItem,
} from '@/lib/analytics/data-layer';
import type { ActivityListing } from '@/lib/activities/types';
import { DEFAULT_SEARCH_FILTERS } from '@/lib/activities/search-params';

function buildListing(): ActivityListing {
  return {
    activity: {
      id: 'act-1',
      name: 'Kowloon art',
      description: null,
      nameTranslations: { 'zh-HK': '九龍藝術' },
      descriptionTranslations: {},
      ageMin: null,
      ageMax: null,
      categoryId: 'c1111111-1111-1111-1111-111111111101',
      kind: 'class',
      facts: {},
      categoryRootId: 'c1111111-1111-1111-1111-111111111101',
      categoryName: null,
      categoryNameTranslations: {},
    },
    organization: {
      id: 'org-1',
      name: 'Studio',
      description: null,
      nameTranslations: {},
      mediaUrls: [],
      logoMediaUrl: null,
    },
    location: {
      id: 'loc-1',
      areaId: 'a1111111-1111-1111-1111-111111111102',
      regionAreaId: 'a1111111-1111-1111-1111-111111111102',
      address: null,
      lat: 22.3193,
      lng: 114.1694,
    },
    pricing: {
      pricingType: 'per_class',
      amount: 180,
      currency: 'hkd',
      sessionsCount: null,
      freeTrialClassOffered: false,
    },
    schedule: {
      scheduleType: 'weekly',
      weeklyEntries: [],
      languages: ['en'],
    },
  };
}

function publishedEvents(): Array<Record<string, unknown>> {
  return (window.dataLayer ?? []).map((entry) => {
    expect(entry.event_id).toEqual(expect.any(String));
    expect(String(entry.event_id).length).toBeGreaterThan(8);
    const { event_id: _eventId, ...rest } = entry;
    return rest;
  });
}

describe('dataLayer helpers', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.dataLayer = [];
    window.dispatchEvent(new Event(ANALYTICS_CONSENT_DENIED_EVENT));
  });

  afterEach(() => {
    window.localStorage.clear();
    delete window.dataLayer;
  });

  it('does not push when analytics consent is missing', () => {
    pushDataLayerEvent({
      event: 'generate_lead',
      lead_type: 'whatsapp_footer',
    });

    expect(window.dataLayer).toEqual([]);
  });

  it('does not push when analytics consent is denied', () => {
    window.localStorage.setItem(ANALYTICS_CONSENT_STORAGE_KEY, 'denied');

    trackGenerateLead('whatsapp_footer');

    expect(window.dataLayer).toEqual([]);
  });

  it('pushes generate_lead after consent is granted', () => {
    window.localStorage.setItem(ANALYTICS_CONSENT_STORAGE_KEY, 'granted');
    const received: unknown[] = [];
    window.addEventListener(ANALYTICS_TRACK_EVENT, (event) => {
      received.push((event as CustomEvent<unknown>).detail);
    });

    trackGenerateLead('whatsapp_footer');

    expect(publishedEvents()).toEqual([
      { event: 'generate_lead', lead_type: 'whatsapp_footer' },
    ]);
    expect(received).toEqual(window.dataLayer);
  });

  it('sends a held page event once consent is granted', () => {
    pushDataLayerEvent({
      event: 'view_item',
      item_id: 'act-1',
      item_name: 'Kowloon art',
      item_brand: 'Studio',
    });
    expect(window.dataLayer).toEqual([]);

    window.localStorage.setItem(ANALYTICS_CONSENT_STORAGE_KEY, 'granted');
    window.dispatchEvent(new Event(ANALYTICS_CONSENT_GRANTED_EVENT));

    expect(publishedEvents()).toEqual([
      {
        event: 'view_item',
        item_id: 'act-1',
        item_name: 'Kowloon art',
        item_brand: 'Studio',
      },
    ]);
  });

  it('drops held events when consent is declined', () => {
    pushDataLayerEvent({
      event: 'generate_lead',
      lead_type: 'whatsapp_footer',
    });
    window.dispatchEvent(new Event(ANALYTICS_CONSENT_DENIED_EVENT));
    window.localStorage.setItem(ANALYTICS_CONSENT_STORAGE_KEY, 'granted');
    window.dispatchEvent(new Event(ANALYTICS_CONSENT_GRANTED_EVENT));

    expect(window.dataLayer).toEqual([]);
  });

  it('does not notify Meta when analytics consent is denied', () => {
    window.localStorage.setItem(ANALYTICS_CONSENT_STORAGE_KEY, 'denied');
    const received: unknown[] = [];
    window.addEventListener(ANALYTICS_TRACK_EVENT, () => {
      received.push(true);
    });

    trackSearch(DEFAULT_SEARCH_FILTERS);

    expect(received).toEqual([]);
  });

  it('maps listing fields for view_item including uppercase currency', () => {
    const listing = buildListing();
    expect(itemFieldsFromListing('en', listing)).toEqual({
      item_id: 'act-1',
      item_name: 'Kowloon art',
      item_brand: 'Studio',
      price: 180,
      currency: 'HKD',
    });
    expect(itemFieldsFromListing('zh-HK', listing).item_name).toBe(
      '九龍藝術',
    );

    window.localStorage.setItem(ANALYTICS_CONSENT_STORAGE_KEY, 'granted');
    trackViewItem('en', listing);

    expect(publishedEvents()).toEqual([
      {
        event: 'view_item',
        item_id: 'act-1',
        item_name: 'Kowloon art',
        item_brand: 'Studio',
        price: 180,
        currency: 'HKD',
      },
    ]);
  });

  it('includes item fields on the activity WhatsApp lead', () => {
    window.localStorage.setItem(ANALYTICS_CONSENT_STORAGE_KEY, 'granted');
    const item = itemFieldsFromListing('en', buildListing());

    trackGenerateLead('whatsapp_activity', item);

    expect(publishedEvents()).toEqual([
      {
        event: 'generate_lead',
        lead_type: 'whatsapp_activity',
        ...item,
      },
    ]);
  });

  it('maps available search filters and omits empty ones', () => {
    expect(searchFieldsFromFilters(DEFAULT_SEARCH_FILTERS)).toEqual({});
    expect(
      searchFieldsFromFilters({
        ageGroupId: '3-5',
        regionId: 'kowloon',
        neighbourhoodId: null,
        activityTypeIds: ['art', 'stem'],
        textQuery: '  pottery  ',
      }),
    ).toEqual({
      search_term: 'pottery',
      area_id: 'a1111111-1111-1111-1111-111111111102',
      age: 4,
      category_id:
        'c1111111-1111-1111-1111-111111111304,c1111111-1111-1111-1111-111111111307',
    });
  });

  it('pushes search after consent is granted', () => {
    window.localStorage.setItem(ANALYTICS_CONSENT_STORAGE_KEY, 'granted');

    trackSearch({
      ageGroupId: '6-11',
      regionId: null,
      neighbourhoodId: null,
      activityTypeIds: [],
      textQuery: '',
    });

    expect(publishedEvents()).toEqual([{ event: 'search', age: 8 }]);
  });
});
