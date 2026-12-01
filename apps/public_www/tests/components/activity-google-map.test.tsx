import { render, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ActivityGoogleMap } from '@/components/shared/maps/activity-google-map';
import type { ActivityListing } from '@/lib/activities/types';

const markerOptions: google.maps.MarkerOptions[] = [];
const markerLabels: (google.maps.MarkerLabel | string | null)[] = [];
const markerClicks: (() => void)[] = [];
const mapConstructors: unknown[] = [];
const mapOptions: google.maps.MapOptions[] = [];
const mapOptionUpdates: google.maps.MapOptions[] = [];
const mapIdleListeners: (() => void)[] = [];

vi.mock('@/lib/google-maps/config', () => ({
  getGoogleMapsConfig: () => ({ apiKey: 'test-key' }),
}));

vi.mock('@/lib/google-maps/load-script', () => ({
  loadGoogleMapsScript: vi.fn().mockResolvedValue(undefined),
}));

function buildListing(id = 'act-1'): ActivityListing {
  return {
    activity: {
      id,
      name: 'Kowloon art',
      description: null,
      nameTranslations: {},
      descriptionTranslations: {},
      ageMin: null,
      ageMax: null,
      categoryId: 'c1111111-1111-1111-1111-111111111301',
      kind: 'class',
      facts: {},
      categoryRootId: 'c1111111-1111-1111-1111-111111111301',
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

function installGoogleMaps(): void {
  markerOptions.length = 0;
  markerLabels.length = 0;
  markerClicks.length = 0;
  mapConstructors.length = 0;
  mapOptions.length = 0;
  mapOptionUpdates.length = 0;
  mapIdleListeners.length = 0;
  window.google = {
    maps: {
      LatLng: class {
        constructor(
          readonly lat: number,
          readonly lng: number,
        ) {}
      },
      LatLngBounds: class {
        extend(): void {}
      },
      Size: class {
        constructor(
          readonly width: number,
          readonly height: number,
        ) {}
      },
      Point: class {
        constructor(
          readonly x: number,
          readonly y: number,
        ) {}
      },
      Map: class {
        constructor(_element: HTMLElement, options?: google.maps.MapOptions) {
          mapConstructors.push(this);
          if (options) {
            mapOptions.push(options);
          }
        }
        setOptions(options: google.maps.MapOptions): void {
          mapOptionUpdates.push(options);
        }
        fitBounds(): void {}
        panTo(): void {}
        setCenter(): void {}
        setZoom(): void {}
        getBounds() {
          return {
            getNorthEast: () => ({ lat: () => 22.4, lng: () => 114.2 }),
            getSouthWest: () => ({ lat: () => 22.2, lng: () => 114.0 }),
          };
        }
        addListener(eventName: string, handler: () => void): void {
          if (eventName === 'idle') {
            mapIdleListeners.push(handler);
          }
        }
      },
      Marker: class {
        constructor(options?: google.maps.MarkerOptions) {
          if (options) {
            markerOptions.push(options);
          }
        }
        setMap(): void {}
        setIcon(): void {}
        setPosition(): void {}
        setTitle(): void {}
        setLabel(label: google.maps.MarkerLabel | string | null): void {
          markerLabels.push(label);
        }
        setZIndex(): void {}
        addListener(_event: string, handler: () => void): void {
          markerClicks.push(handler);
        }
      },
      event: {
        trigger(): void {},
      },
      importLibrary: vi.fn().mockResolvedValue({}),
    } as unknown as typeof google.maps,
  };
}

describe('ActivityGoogleMap', () => {
  beforeEach(() => {
    Object.defineProperty(HTMLElement.prototype, 'clientWidth', {
      configurable: true,
      get: () => 800,
    });
    Object.defineProperty(HTMLElement.prototype, 'clientHeight', {
      configurable: true,
      get: () => 600,
    });
    installGoogleMaps();
  });

  afterEach(() => {
    Reflect.deleteProperty(window, 'google');
    vi.unstubAllGlobals();
  });

  it('uses a backed activity-type pin, highlighted when selected', async () => {
    render(
      <ActivityGoogleMap
        locale="en"
        listings={[buildListing()]}
        selectedId="act-1"
        onSelect={() => undefined}
        ariaLabel="Activity map"
      />,
    );

    await waitFor(() => {
      expect(markerOptions).toHaveLength(1);
    });

    const icon = markerOptions[0]?.icon;
    expect(icon).toMatchObject({
      url: expect.stringContaining('/images/markers/early-years-selected.svg'),
    });
    expect(markerOptions[0]?.title).toBe('Studio');
    expect(markerLabels).toEqual([]);
  });

  it('shares one organisation pin between its activities at the same place', async () => {
    const onSelect = vi.fn();
    render(
      <ActivityGoogleMap
        locale="en"
        listings={[buildListing('act-1'), buildListing('act-2')]}
        selectedId="act-1"
        onSelect={onSelect}
        ariaLabel="Activity map"
        manyActivitiesLabel="{name}. {count} activities here. Tap again for the next."
      />,
    );

    await waitFor(() => {
      expect(markerOptions).toHaveLength(1);
    });
    expect(markerOptions[0]).toMatchObject({
      title: 'Studio. 2 activities here. Tap again for the next.',
      icon: { url: expect.stringContaining('/images/markers/early-years-selected.svg') },
    });
    expect(markerLabels).toEqual([]);

    markerClicks[0]();
    expect(onSelect).toHaveBeenCalledWith('act-2', 'loc-1');
  });

  it('gives each organisation at one place its own pin', async () => {
    const first = buildListing('act-1');
    const second = {
      ...buildListing('act-2'),
      organization: { ...first.organization, id: 'org-2', name: 'Harbour hall' },
    };
    render(
      <ActivityGoogleMap
        locale="en"
        listings={[first, second]}
        selectedId="act-1"
        onSelect={() => undefined}
        ariaLabel="Activity map"
      />,
    );

    await waitFor(() => {
      expect(markerOptions).toHaveLength(2);
    });
    expect(markerOptions.map((options) => options.title)).toEqual(['Studio', 'Harbour hall']);
    const anchors = markerOptions.map((options) => {
      const icon = options.icon as google.maps.Icon;
      return icon.anchor;
    });
    expect(anchors[0]).toMatchObject({ x: 28, y: 55 });
    expect(anchors[1]).toMatchObject({ x: 10, y: 40 });
  });

  it('creates the map on first mount before listings arrive', async () => {
    const { rerender } = render(
      <ActivityGoogleMap
        locale="en"
        listings={[]}
        selectedId={null}
        onSelect={() => undefined}
        ariaLabel="Activity map"
      />,
    );

    await waitFor(() => {
      expect(mapConstructors).toHaveLength(1);
    });

    rerender(
      <ActivityGoogleMap
        locale="en"
        listings={[buildListing()]}
        selectedId="act-1"
        onSelect={() => undefined}
        ariaLabel="Activity map"
      />,
    );

    await waitFor(() => {
      expect(markerOptions).toHaveLength(1);
    });
    expect(mapConstructors).toHaveLength(1);
  });

  it('leaves the gestures to Google Maps unless a one-finger layout is named', async () => {
    render(
      <ActivityGoogleMap
        locale="en"
        listings={[buildListing()]}
        selectedId="act-1"
        onSelect={() => undefined}
        ariaLabel="Activity map"
      />,
    );

    await waitFor(() => {
      expect(mapOptions).toHaveLength(1);
    });
    expect(mapOptions[0]?.gestureHandling).toBe('auto');
  });

  it('pans with one finger while the named layout matches, and follows a rotation', async () => {
    const PHONE = '(max-width: 767px)';
    let matches = true;
    const listeners: (() => void)[] = [];
    vi.stubGlobal(
      'matchMedia',
      vi.fn((query: string) => ({
        media: query,
        get matches() {
          return query === PHONE && matches;
        },
        addEventListener: (_event: string, listener: () => void) => {
          listeners.push(listener);
        },
        removeEventListener: () => undefined,
      })),
    );

    render(
      <ActivityGoogleMap
        locale="en"
        listings={[buildListing()]}
        selectedId="act-1"
        onSelect={() => undefined}
        ariaLabel="Activity map"
        oneFingerPanQuery={PHONE}
      />,
    );

    await waitFor(() => {
      expect(mapOptions).toHaveLength(1);
    });
    expect(mapOptions[0]?.gestureHandling).toBe('greedy');

    matches = false;
    for (const listener of listeners) {
      listener();
    }
    expect(mapOptionUpdates).toEqual([{ gestureHandling: 'auto' }]);
  });

  it('reports the visible area once the map settles', async () => {
    const onBoundsChange = vi.fn();
    render(
      <ActivityGoogleMap
        locale="en"
        listings={[buildListing()]}
        selectedId="act-1"
        onSelect={() => undefined}
        onBoundsChange={onBoundsChange}
        ariaLabel="Activity map"
      />,
    );

    await waitFor(() => {
      expect(mapIdleListeners).toHaveLength(1);
    });
    mapIdleListeners[0]?.();
    expect(onBoundsChange).toHaveBeenCalledWith({
      north: 22.4,
      south: 22.2,
      east: 114.2,
      west: 114.0,
    });
  });
});
