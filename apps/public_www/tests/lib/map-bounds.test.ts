import { describe, expect, it } from 'vitest';

import { coordinateInBounds, type MapBounds } from '@/lib/google-maps/coordinates';

const HONG_KONG: MapBounds = {
  north: 22.4,
  south: 22.2,
  east: 114.3,
  west: 114.0,
};

describe('coordinateInBounds', () => {
  it('includes a pin on the edge of the visible map', () => {
    expect(
      coordinateInBounds({ lat: 22.4, lng: 114.0 }, HONG_KONG),
    ).toBe(true);
    expect(
      coordinateInBounds({ lat: 22.3, lng: 114.15 }, HONG_KONG),
    ).toBe(true);
  });

  it('excludes a pin outside the visible map', () => {
    expect(
      coordinateInBounds({ lat: 22.19, lng: 114.15 }, HONG_KONG),
    ).toBe(false);
    expect(
      coordinateInBounds({ lat: 22.3, lng: 114.4 }, HONG_KONG),
    ).toBe(false);
  });

  it('includes a pin when the map crosses the date line', () => {
    const crossed: MapBounds = { north: 10, south: -10, east: -170, west: 170 };
    expect(coordinateInBounds({ lat: 0, lng: 175 }, crossed)).toBe(true);
    expect(coordinateInBounds({ lat: 0, lng: -175 }, crossed)).toBe(true);
    expect(coordinateInBounds({ lat: 0, lng: 0 }, crossed)).toBe(false);
  });
});
