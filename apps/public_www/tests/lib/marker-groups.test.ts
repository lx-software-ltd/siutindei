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
    expect(markerIconSrc(groups[0], false)).toMatch(/^\/images\/markers\/[a-z-]+\.svg$/);
    expect(markerIconSrc(groups[0], false)).not.toContain('group');
    expect(markerIconSrc(groups[2], true)).toMatch(/-selected\.svg$/);
    expect(fanShiftPx(0, 1)).toBe(0);
    expect(fanShiftPx(0, 2)).toBe(-6);
    expect(fanShiftPx(1, 2)).toBe(6);
    // Ten pins stay inside a 48px span instead of walking away from the place.
    expect(fanShiftPx(9, 10) - fanShiftPx(0, 10)).toBe(48);
  });

  it('uses the most common icon, and the earliest activity when the counts tie', () => {
    const place = { lat: 22.28, lng: 114.15 };
    const unknown = { categoryId: null, categoryRootId: null };
    const groups = groupMarkers([
      buildListing({
        activity: { id: 'class-first', kind: 'class', ...unknown },
        organization: { id: 'org' },
        location: place,
      }),
      buildListing({
        activity: { id: 'place-a', kind: 'place', ...unknown },
        organization: { id: 'org' },
        location: place,
      }),
      buildListing({
        activity: { id: 'place-b', kind: 'place', ...unknown },
        organization: { id: 'org' },
        location: place,
      }),
    ]);
    expect(groups[0]?.iconSrc).toBe('/images/categories/outdoor.svg');

    const tied = groupMarkers([
      buildListing({
        activity: { id: 'b', kind: 'place', ...unknown },
        organization: { id: 'org' },
        location: { lat: 22.4, lng: 114.2 },
      }),
      buildListing({
        activity: { id: 'a', kind: 'class', ...unknown },
        organization: { id: 'org' },
        location: { lat: 22.4, lng: 114.2 },
      }),
    ]);
    expect(tied[0]?.iconSrc).toBe('/images/categories/class.svg');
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
});
