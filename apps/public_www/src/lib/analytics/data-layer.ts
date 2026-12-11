import {
  ANALYTICS_CONSENT_DENIED_EVENT,
  ANALYTICS_CONSENT_GRANTED_EVENT,
  ANALYTICS_CONSENT_STORAGE_KEY,
  ANALYTICS_TRACK_EVENT,
  hasAnalyticsConsent,
} from '@/lib/analytics/consent';
import {
  ingestListingEvents,
  type ListingEventPayload,
} from '@/lib/analytics/listing-events-ingest';
import {
  listingOrgName,
  listingTitle,
} from '@/lib/activities/listing-utils';
import {
  filtersToApiParams,
  searchAgeForGroup,
  type SearchFiltersState,
} from '@/lib/activities/search-params';
import type { ActivityListing } from '@/lib/activities/types';
import type { Locale } from '@/content/locales';
export type LeadType =
  | 'whatsapp_activity'
  | 'whatsapp_footer'
  | 'whatsapp_partner'
  | 'share_activity';

export interface AnalyticsItemFields {
  readonly item_id: string;
  readonly item_name: string;
  readonly item_brand: string;
  readonly price?: number;
  readonly currency?: string;
}

export interface AnalyticsSearchFields {
  readonly search_term?: string;
  readonly area_id?: string;
  readonly age?: number;
  readonly category_id?: string;
}

export interface GenerateLeadFields extends Partial<AnalyticsItemFields> {
  readonly lead_type: LeadType;
}

export type DataLayerEvent =
  | ({ readonly event: 'view_item' } & AnalyticsItemFields)
  | ({ readonly event: 'generate_lead' } & GenerateLeadFields)
  | ({ readonly event: 'search' } & AnalyticsSearchFields);

declare global {
  interface Window {
    dataLayer?: Array<Record<string, unknown>>;
  }
}

const MAX_PENDING_EVENTS = 20;
const pendingEvents: DataLayerEvent[] = [];
let fallbackEventSeq = 0;

function omitEmpty(
  params: Record<string, unknown>,
): Record<string, unknown> {
  const compact: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') {
      compact[key] = value;
    }
  }
  return compact;
}

function newEventId(): string {
  if (
    typeof crypto !== 'undefined'
    && typeof crypto.randomUUID === 'function'
  ) {
    return crypto.randomUUID();
  }
  fallbackEventSeq += 1;
  return `evt-${Date.now()}-${fallbackEventSeq}`;
}

function readStoredConsent(): 'granted' | 'denied' | null {
  try {
    const value = window.localStorage.getItem(ANALYTICS_CONSENT_STORAGE_KEY);
    if (value === 'granted' || value === 'denied') {
      return value;
    }
  } catch {
    return null;
  }
  return null;
}

function emitAnalyticsEvent(payload: DataLayerEvent): void {
  const entry = omitEmpty({ ...payload, event_id: newEventId() });
  window.dataLayer = window.dataLayer || [];
  window.dataLayer.push(entry);
  window.dispatchEvent(
    new CustomEvent(ANALYTICS_TRACK_EVENT, { detail: entry }),
  );
}

function flushPendingAnalytics(): void {
  if (readStoredConsent() !== 'granted') {
    return;
  }
  const batch = pendingEvents.splice(0, pendingEvents.length);
  for (const payload of batch) {
    emitAnalyticsEvent(payload);
  }
}

function dropPendingAnalytics(): void {
  pendingEvents.length = 0;
}

if (typeof window !== 'undefined') {
  window.addEventListener(
    ANALYTICS_CONSENT_GRANTED_EVENT,
    flushPendingAnalytics,
  );
  window.addEventListener(
    ANALYTICS_CONSENT_DENIED_EVENT,
    dropPendingAnalytics,
  );
}

export function pushDataLayerEvent(payload: DataLayerEvent): void {
  if (typeof window === 'undefined') {
    return;
  }
  const consent = readStoredConsent();
  if (consent === 'denied') {
    return;
  }
  if (consent !== 'granted') {
    pendingEvents.push(payload);
    if (pendingEvents.length > MAX_PENDING_EVENTS) {
      pendingEvents.shift();
    }
    return;
  }
  emitAnalyticsEvent(payload);
}

export function itemFieldsFromListing(
  locale: Locale,
  listing: ActivityListing,
): AnalyticsItemFields {
  return {
    item_id: listing.activity.id,
    item_name: listingTitle(locale, listing),
    item_brand: listingOrgName(locale, listing),
    ...(listing.pricing
      ? {
          price: listing.pricing.amount,
          currency: listing.pricing.currency.toUpperCase(),
        }
      : {}),
  };
}

export function searchFieldsFromFilters(
  filters: SearchFiltersState,
): AnalyticsSearchFields {
  const apiParams = filtersToApiParams(filters);
  const age = searchAgeForGroup(filters.ageGroupId);
  const searchTerm = filters.textQuery.trim();
  return {
    ...(searchTerm ? { search_term: searchTerm } : {}),
    ...(apiParams.areaId ? { area_id: apiParams.areaId } : {}),
    ...(age !== undefined ? { age } : {}),
    ...(apiParams.categoryIds.length > 0
      ? { category_id: apiParams.categoryIds.join(',') }
      : {}),
  };
}

export interface ListingIds {
  readonly locationId?: string;
  readonly activityId?: string;
}

export function trackViewItem(
  locale: Locale,
  listing: ActivityListing,
): void {
  pushDataLayerEvent({
    event: 'view_item',
    ...itemFieldsFromListing(locale, listing),
  });
  if (!hasAnalyticsConsent()) {
    return;
  }
  void ingestListingEvents([
    {
      event_type: 'listing_view',
      location_id: listing.location.id,
      activity_id: listing.activity.id,
    },
  ]);
}

export function trackGenerateLead(
  leadType: LeadType,
  item?: AnalyticsItemFields,
  listingIds?: ListingIds,
): void {
  pushDataLayerEvent({
    event: 'generate_lead',
    lead_type: leadType,
    ...item,
  });
  if (!hasAnalyticsConsent()) {
    return;
  }
  const shared = {
    ...(listingIds?.locationId
      ? { location_id: listingIds.locationId }
      : {}),
    ...(listingIds?.activityId
      ? { activity_id: listingIds.activityId }
      : {}),
  };
  const events: ListingEventPayload[] = [
    { event_type: 'cta_tap', ...shared },
  ];
  if (leadType === 'whatsapp_activity') {
    events.push({ event_type: 'lead_relayed', ...shared });
  }
  void ingestListingEvents(events);
}

export function trackSearch(filters: SearchFiltersState): void {
  pushDataLayerEvent({
    event: 'search',
    ...searchFieldsFromFilters(filters),
  });
  if (!hasAnalyticsConsent()) {
    return;
  }
  void ingestListingEvents([{ event_type: 'search' }]);
}
