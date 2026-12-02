import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { render, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ActivityGoogleMap } from '@/components/shared/maps/activity-google-map';
import type { ActivityListing } from '@/lib/activities/types';
import {
  PIN_HEIGHT_PX,
  PIN_WIDTH_PX,
  SELECTED_PIN_HEIGHT_PX,
  SELECTED_PIN_WIDTH_PX,
} from '@/lib/google-maps/organization-pin';

const mapConstructors: unknown[] = [];
const mapOptions: google.maps.MapOptions[] = [];
const mapOptionUpdates: google.maps.MapOptions[] = [];
const mapIdleListeners: (() => void)[] = [];
const panCalls: unknown[][] = [];
let overlayPane: HTMLDivElement | null = null;

vi.mock('@/lib/google-maps/config', () => ({
  getGoogleMapsConfig: () => ({ apiKey: 'test-key' }),
}));

vi.mock('@/lib/google-maps/load-script', () => ({
  loadGoogleMapsScript: vi.fn().mockResolvedValue(undefined),
}));

function buildListing(id = 'act-1', logoMediaUrl: string | null = null): ActivityListing {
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
      logoMediaUrl,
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

function pins(): HTMLButtonElement[] {
  return [...(overlayPane?.querySelectorAll<HTMLButtonElement>('.map-pin') ?? [])];
}

function installGoogleMaps(): void {
  overlayPane?.remove();
  overlayPane = document.createElement('div');
  document.body.appendChild(overlayPane);
  mapConstructors.length = 0;
  mapOptions.length = 0;
  mapOptionUpdates.length = 0;
  mapIdleListeners.length = 0;
  panCalls.length = 0;
  const pane = overlayPane;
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
        panTo(...args: unknown[]): void {
          panCalls.push(args);
        }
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
      OverlayView: class {
        setMap(map: google.maps.Map | null): void {
          if (map) {
            this.onAdd();
            this.draw();
          } else {
            this.onRemove();
          }
        }
        getPanes(): google.maps.MapPanes {
          return { overlayMouseTarget: pane };
        }
        getProjection(): google.maps.MapCanvasProjection {
          return {
            fromLatLngToDivPixel: () => ({ x: 100, y: 200 }),
          };
        }
        onAdd(): void {}
        draw(): void {}
        onRemove(): void {}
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
    overlayPane?.remove();
    overlayPane = null;
    Reflect.deleteProperty(window, 'google');
    vi.unstubAllGlobals();
  });

  it('uses a brand-yellow pin, half again as large when selected', async () => {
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
      expect(pins()).toHaveLength(1);
    });

    const pin = pins()[0];
    expect(pin).toHaveClass('map-pin--selected');
    expect(pin).toHaveStyle({
      width: `${SELECTED_PIN_WIDTH_PX}px`,
      height: `${SELECTED_PIN_HEIGHT_PX}px`,
    });
    expect(SELECTED_PIN_WIDTH_PX).toBe(44 * 1.5);
    expect(SELECTED_PIN_HEIGHT_PX).toBe(55 * 1.5);
    expect(pin?.title).toBe('Studio');
    expect(pin?.querySelector('img')).toBeNull();
    expect(pin?.getAttribute('aria-pressed')).toBe('true');
  });

  it('draws the organisation logo in the pin and grows it when selected', async () => {
    const logo = 'https://images.example.com/logo.png';
    const { rerender } = render(
      <ActivityGoogleMap
        locale="en"
        listings={[buildListing('act-1', logo)]}
        selectedId={null}
        onSelect={() => undefined}
        ariaLabel="Activity map"
      />,
    );

    await waitFor(() => {
      expect(pins()).toHaveLength(1);
    });

    const pin = pins()[0];
    expect(pin).not.toHaveClass('map-pin--selected');
    expect(pin).toHaveStyle({
      width: `${PIN_WIDTH_PX}px`,
      height: `${PIN_HEIGHT_PX}px`,
    });
    expect(pin?.querySelector('img')).toHaveAttribute('src', logo);
    expect(pin?.getAttribute('aria-pressed')).toBe('false');

    rerender(
      <ActivityGoogleMap
        locale="en"
        listings={[buildListing('act-1', logo)]}
        selectedId="act-1"
        onSelect={() => undefined}
        ariaLabel="Activity map"
      />,
    );

    await waitFor(() => {
      expect(pins()[0]).toHaveStyle({
        width: `${SELECTED_PIN_WIDTH_PX}px`,
        height: `${SELECTED_PIN_HEIGHT_PX}px`,
      });
    });
    expect(pins()[0]).toHaveClass('map-pin--selected');
    expect(pins()[0]?.querySelector('img')).toHaveAttribute('src', logo);
  });

  it('drops a logo that fails to load', async () => {
    render(
      <ActivityGoogleMap
        locale="en"
        listings={[buildListing('act-1', 'https://images.example.com/missing.png')]}
        selectedId="act-1"
        onSelect={() => undefined}
        ariaLabel="Activity map"
      />,
    );

    await waitFor(() => {
      expect(pins()[0]?.querySelector('img')).not.toBeNull();
    });
    pins()[0]?.querySelector('img')?.dispatchEvent(new Event('error'));
    expect(pins()[0]?.querySelector('img')).toBeNull();
  });

  it('paints a hovered organisation like the selected pin and leaves the camera', async () => {
    const first = buildListing('act-1');
    const second = {
      ...buildListing('act-2'),
      organization: { ...first.organization, id: 'org-2', name: 'Harbour hall' },
      location: { ...first.location, id: 'loc-2', lat: 22.28 },
    };
    const rows = [first, second];
    const { rerender } = render(
      <ActivityGoogleMap
        locale="en"
        listings={rows}
        selectedId="act-1"
        highlightedId={null}
        onSelect={() => undefined}
        ariaLabel="Activity map"
      />,
    );

    await waitFor(() => {
      expect(pins()).toHaveLength(2);
    });

    rerender(
      <ActivityGoogleMap
        locale="en"
        listings={rows}
        selectedId="act-2"
        highlightedId={null}
        onSelect={() => undefined}
        ariaLabel="Activity map"
      />,
    );
    await waitFor(() => {
      expect(pins().find((pin) => pin.getAttribute('aria-label') === 'Harbour hall')).toHaveAttribute(
        'aria-pressed',
        'true',
      );
    });
    const pansAfterSelect = panCalls.length;
    expect(pansAfterSelect).toBeGreaterThan(0);

    rerender(
      <ActivityGoogleMap
        locale="en"
        listings={rows}
        selectedId="act-2"
        highlightedId="act-1"
        onSelect={() => undefined}
        ariaLabel="Activity map"
      />,
    );

    await waitFor(() => {
      const studio = pins().find((pin) => pin.getAttribute('aria-label') === 'Studio');
      expect(studio).toHaveClass('map-pin--selected');
      expect(studio).toHaveAttribute('aria-pressed', 'false');
      expect(studio).toHaveStyle({
        width: `${SELECTED_PIN_WIDTH_PX}px`,
        height: `${SELECTED_PIN_HEIGHT_PX}px`,
      });
    });
    expect(panCalls).toHaveLength(pansAfterSelect);
    expect(pins().find((pin) => pin.getAttribute('aria-label') === 'Harbour hall')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('points the pin artwork at the brand-yellow marker files', () => {
    const css = readFileSync(resolve(__dirname, '../../src/app/globals.css'), 'utf8');
    expect(css).toContain("url('/images/markers/pin.svg')");
    expect(css).toContain("url('/images/markers/pin-selected.svg')");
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
      expect(pins()).toHaveLength(1);
    });
    expect(pins()[0]).toHaveClass('map-pin--selected');
    expect(pins()[0]?.title).toBe('Studio. 2 activities here. Tap again for the next.');

    pins()[0]?.click();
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
      expect(pins()).toHaveLength(2);
    });
    expect(pins().map((pin) => pin.title)).toEqual(['Studio', 'Harbour hall']);
    expect(pins()[0]).toHaveStyle({ width: `${SELECTED_PIN_WIDTH_PX}px`, left: '94px' });
    expect(pins()[1]).toHaveStyle({ width: `${PIN_WIDTH_PX}px`, left: '106px' });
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
      expect(pins()).toHaveLength(1);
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
