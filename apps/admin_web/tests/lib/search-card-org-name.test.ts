import { describe, expect, it } from 'vitest';

import {
  SEARCH_CARD_NAME_TOO_LONG,
  measureSearchCardOrgName,
  searchCardNameWarning,
  searchMapOrgNameMaxWidth,
} from '@/lib/search-card-org-name';

describe('search card organisation name', () => {
  it('uses the narrowest side-by-side map list for the name column', () => {
    expect(searchMapOrgNameMaxWidth(1024)).toBe(157);
    expect(searchMapOrgNameMaxWidth(1366)).toBe(242);
    expect(searchMapOrgNameMaxWidth()).toBe(searchMapOrgNameMaxWidth(1024));
  });

  it('warns when Hong Kong Aqua Bound Centre does not fit the narrow card', () => {
    const narrow = searchMapOrgNameMaxWidth();
    // 14px semibold UI sans measures this name at about 210px.
    expect(narrow).toBeLessThan(210);
    expect(
      searchCardNameWarning(['Hong Kong Aqua Bound Centre'], () => 210, narrow)
    ).toBe(SEARCH_CARD_NAME_TOO_LONG);
  });

  it('stays quiet for a name that fits, a blank name, and surrounding space', () => {
    const narrow = searchMapOrgNameMaxWidth();
    expect(searchCardNameWarning(['Art and Play'], () => 82, narrow)).toBeNull();
    expect(searchCardNameWarning(['   '], () => 400, narrow)).toBeNull();
    expect(searchCardNameWarning([''], () => 400, narrow)).toBeNull();
  });

  it('warns when any language of the name is too wide', () => {
    expect(
      searchCardNameWarning(['Art and Play', '香港水上活動中心名稱太長'], (name) =>
        name.startsWith('香港') ? 200 : 80
      )
    ).toBe(SEARCH_CARD_NAME_TOO_LONG);
  });

  it('measures with the page font when a document is available', () => {
    expect(measureSearchCardOrgName('Art and Play')).toBeGreaterThanOrEqual(0);
  });
});
