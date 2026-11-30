import { describe, expect, it } from 'vitest';

import {
  fanShiftPx,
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
    expect(fanShiftPx(0, 2)).toBe(-9);
    expect(fanShiftPx(1, 2)).toBe(9);
  });

  it('cycles through the activities that share a pin', () => {
    const [group] = groupMarkers([
      buildListing({ activity: { id: 'a' } }),
      buildListing({ activity: { id: 'b' } }),
    ]);

    expect(nextIdInGroup(group, null)).toBe('a');
    expect(nextIdInGroup(group, 'a')).toBe('b');
    expect(nextIdInGroup(group, 'b')).toBe('a');
  });
});
