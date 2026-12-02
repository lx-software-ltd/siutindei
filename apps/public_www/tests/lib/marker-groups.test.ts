import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import {
  fanShiftPx,
  fanShifts,
  groupMarkers,
  markerIconSrc,
  nextIdInGroup,
} from '@/lib/google-maps/marker-groups';

import { buildListing } from '../helpers/listing-fixture';

describe('groupMarkers', () => {
  it('pins each organisation at a place and skips listings without coordinates', () => {
    const groups = groupMarkers([
      buildListing({
        activity: { id: 'a' },
        organization: { id: 'org-a' },
        location: { lat: 22.31931, lng: 114.16941 },
      }),
      buildListing({
        activity: { id: 'b' },
        organization: { id: 'org-a' },
        location: { lat: 22.31929, lng: 114.16939 },
      }),
      buildListing({
        activity: { id: 'c' },
        organization: { id: 'org-b' },
        location: { lat: 22.3193, lng: 114.1694 },
      }),
      buildListing({
        activity: { id: 'd' },
        organization: { id: 'org-a' },
        location: { lat: 22.3, lng: 114.2 },
      }),
      buildListing({ activity: { id: 'e' }, location: { lat: null, lng: null } }),
    ]);

    expect(groups.map((group) => [group.organizationId, group.ids])).toEqual([
      ['org-a', ['a', 'b']],
      ['org-b', ['c']],
      ['org-a', ['d']],
    ]);
    expect(markerIconSrc(false)).toBe('/images/markers/pin.svg');
    expect(markerIconSrc(true)).toBe('/images/markers/pin-selected.svg');
    expect(fanShiftPx(0, 1)).toBe(0);
    expect(fanShiftPx(0, 2)).toBe(-6);
    expect(fanShiftPx(1, 2)).toBe(6);
    // Ten pins stay inside a 48px span instead of walking away from the place.
    expect(fanShiftPx(9, 10) - fanShiftPx(0, 10)).toBe(48);
  });

  it('draws a brand-yellow pin with no glyph inside', () => {
    for (const name of ['pin.svg', 'pin-selected.svg']) {
      const svg = readFileSync(resolve(__dirname, '../../public/images/markers', name), 'utf8');
      expect(svg).toContain('fill="#F5C51B"');
      expect(svg).not.toMatch(/<(?:circle|g|image|use)\b/);
    }
  });

  it('spreads nearby organisations in id order, including across a grid line', () => {
    const groups = groupMarkers([
      buildListing({
        activity: { id: 'late' },
        organization: { id: 'org-z' },
        location: { lat: 22.31935, lng: 114.2 },
      }),
      buildListing({
        activity: { id: 'early' },
        organization: { id: 'org-a' },
        location: { lat: 22.31934, lng: 114.2 },
      }),
      buildListing({
        activity: { id: 'far' },
        organization: { id: 'org-far' },
        location: { lat: 22.32, lng: 114.2 },
      }),
    ]);

    const shifts = fanShifts(groups);
    const nearA = groups.find((group) => group.organizationId === 'org-a');
    const nearZ = groups.find((group) => group.organizationId === 'org-z');
    const far = groups.find((group) => group.organizationId === 'org-far');
    expect(nearA && nearZ && far).toBeTruthy();
    expect(shifts.get(nearA?.key ?? '')).toBe(-6);
    expect(shifts.get(nearZ?.key ?? '')).toBe(6);
    expect(shifts.get(far?.key ?? '')).toBe(0);
  });

  it('cycles through the activities that share a pin', () => {
    const [group] = groupMarkers([
      buildListing({ activity: { id: 'a' } }),
      buildListing({ activity: { id: 'b' } }),
    ]);

    expect(nextIdInGroup(group, null)).toBe('a');
    expect(nextIdInGroup(group, 'a')).toBe('b');
    expect(nextIdInGroup(group, 'b')).toBe('a');
    expect(group.locationIds).toEqual(['loc-1', 'loc-1']);
  });

  it('keeps the first organisation logo for the shared pin', () => {
    const [group] = groupMarkers([
      buildListing({ activity: { id: 'a' }, organization: { logoMediaUrl: null } }),
      buildListing({
        activity: { id: 'b' },
        organization: { logoMediaUrl: 'https://images.example.com/mark.png' },
      }),
      buildListing({
        activity: { id: 'c' },
        organization: { logoMediaUrl: 'https://images.example.com/other.png' },
      }),
    ]);

    expect(group.logoUrl).toBe('https://images.example.com/mark.png');
  });
});
