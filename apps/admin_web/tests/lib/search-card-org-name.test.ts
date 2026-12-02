import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it, vi } from 'vitest';

import {
  SEARCH_CARD_FONT_SLACK_PX,
  measureSearchCardOrgName,
  searchCardNameWarning,
  searchMapOrgNameMaxWidth,
} from '@/lib/search-card-org-name';

const publicWww = resolve(__dirname, '../../../public_www');

describe('search card organisation name', () => {
  it('uses the narrower of the desktop split and a short landscape phone', () => {
    expect(searchMapOrgNameMaxWidth({ width: 1024, height: 800 })).toBe(157);
    expect(searchMapOrgNameMaxWidth({ width: 1366, height: 800 })).toBe(242);
    expect(searchMapOrgNameMaxWidth({ width: 667, height: 375 })).toBe(98);
    expect(searchMapOrgNameMaxWidth({ width: 640, height: 360 })).toBe(87);
    expect(searchMapOrgNameMaxWidth()).toBe(87);
  });

  it('reads the same layout the public search page renders', () => {
    const css = readFileSync(resolve(publicWww, 'src/app/globals.css'), 'utf8');
    const page = readFileSync(
      resolve(publicWww, 'src/components/pages/search-results-page.tsx'),
      'utf8'
    );
    const layout = readFileSync(
      resolve(publicWww, 'src/components/sections/search/search-map-split-layout.tsx'),
      'utf8'
    );
    const group = readFileSync(
      resolve(publicWww, 'src/components/sections/search/search-venue-group.tsx'),
      'utf8'
    );

    expect(css).toContain('apps/admin_web/src/lib/search-card-org-name.ts');
    expect(css).toContain('grid-template-columns: minmax(0, 1fr) minmax(0, 2fr)');
    expect(css).toContain('grid-template-columns: minmax(0, 5fr) minmax(0, 7fr)');
    expect(css).toContain('@media (max-height: 500px) and (orientation: landscape)');
    expect(page).toContain('lg:max-w-7xl lg:px-8');
    expect(layout).toContain('px-4 py-4 sm:px-6 lg:px-4');
    expect(group).toContain('h-16 w-16');
    expect(group).toContain('gap-3 p-3');
    expect(group).toContain('h-4 w-4');
    expect(group).toContain('text-sm font-semibold');
  });

  it('warns a few pixels early because the editor font is not the parent font', () => {
    const narrow = searchMapOrgNameMaxWidth();
    const limit = narrow - SEARCH_CARD_FONT_SLACK_PX;
    expect(
      searchCardNameWarning([{ language: 'en', name: 'Borderline' }], () => limit + 1, narrow)
    ).toBe('This name may be cut off on the search card (English).');
    expect(
      searchCardNameWarning([{ language: 'en', name: 'Fits' }], () => limit, narrow)
    ).toBeNull();
  });

  it('warns when Hong Kong Aqua Bound Centre does not fit the narrow card', () => {
    const narrow = searchMapOrgNameMaxWidth();
    expect(narrow).toBeLessThan(210);
    expect(
      searchCardNameWarning(
        [{ language: 'en', name: 'Hong Kong Aqua Bound Centre' }],
        () => 210,
        narrow
      )
    ).toBe('This name may be cut off on the search card (English).');
  });

  it('stays quiet for a name that fits, a blank name, and surrounding space', () => {
    const narrow = searchMapOrgNameMaxWidth();
    expect(
      searchCardNameWarning([{ language: 'en', name: 'Art and Play' }], () => 82, narrow)
    ).toBeNull();
    expect(searchCardNameWarning([{ language: 'en', name: '   ' }], () => 400, narrow)).toBeNull();
    expect(searchCardNameWarning([{ language: 'en', name: '' }], () => 400, narrow)).toBeNull();
  });

  it('names the language that overflows, in the language tab being edited', () => {
    const names = [
      { language: 'en' as const, name: 'Art and Play' },
      { language: 'zh' as const, name: '名稱太長' },
      { language: 'yue' as const, name: '名太長' },
    ];
    const measure = (name: string) => (name === '名稱太長' || name === '名太長' ? 200 : 40);
    expect(searchCardNameWarning(names, measure, 87, 'en')).toBe(
      'This name may be cut off on the search card (Chinese, Cantonese).'
    );
    expect(searchCardNameWarning(names, measure, 87, 'zh')).toBe(
      '此名称在搜索卡片上可能会被截断（中文、粤语）。'
    );
    expect(searchCardNameWarning(names, measure, 87, 'yue')).toBe(
      '這個名稱在搜尋卡片上可能會被截斷（中文、廣東話）。'
    );
  });

  it('measures with one canvas', () => {
    const create = vi.spyOn(document, 'createElement');
    measureSearchCardOrgName('Art and Play');
    measureSearchCardOrgName('Hong Kong Aqua Bound Centre');
    const canvases = create.mock.calls.filter(([tag]) => tag === 'canvas');
    expect(canvases.length).toBeLessThanOrEqual(1);
    create.mockRestore();
  });
});
