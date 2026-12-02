import type { LanguageCode } from './translations';

/**
 * Width of the organisation name on the search map list.
 *
 * Copied from the public site. A test reads those sources so the two stay
 * together:
 * - `lg:max-w-7xl lg:px-8` frames the page from 1024px
 * - the list is 1/3 of that frame (`1fr` beside `2fr`)
 * - a short landscape window uses 5/12 of the screen instead
 * - the list padding is `px-4 sm:px-6 lg:px-4`, plus a 1px divider
 * - the name sits beside `h-16 w-16`, two `gap-3`s, and a 16px chevron,
 *   inside `p-3` and the card border
 *
 * The warning uses the narrower of those two layouts. System fonts differ
 * by a few pixels at 14px, so a name within 4px of the edge counts as too
 * long. The sentence follows the language tab the admin is editing.
 */
const DESKTOP_SPLIT_WIDTH_PX = 1024;
const NARROW_LANDSCAPE_WIDTH_PX = 640;
const NARROW_LANDSCAPE_HEIGHT_PX = 360;
const FRAME_MAX_PX = 1280;
const FRAME_PADDING_PX = 64;
const CARD_CHROME_PX = 26;
const NAME_CHROME_PX = 104;
const SHORT_LANDSCAPE_HEIGHT_PX = 500;

export const SEARCH_CARD_FONT_SLACK_PX = 4;

const WARNING_SENTENCE: Record<LanguageCode, string> = {
  en: 'This name may be cut off on the search card',
  zh: '此名称在搜索卡片上可能会被截断',
  yue: '這個名稱在搜尋卡片上可能會被截斷',
};

const LANGUAGE_NAME: Record<LanguageCode, Record<LanguageCode, string>> = {
  en: { en: 'English', zh: 'Chinese', yue: 'Cantonese' },
  zh: { en: '英文', zh: '中文', yue: '粤语' },
  yue: { en: '英文', zh: '中文', yue: '廣東話' },
};

export interface SearchCardViewport {
  readonly width: number;
  readonly height: number;
}

export interface SearchCardOrgName {
  readonly language: LanguageCode;
  readonly name: string;
}

function listPaddingPx(width: number): number {
  if (width >= DESKTOP_SPLIT_WIDTH_PX) {
    return 32;
  }
  if (width >= NARROW_LANDSCAPE_WIDTH_PX) {
    return 48;
  }
  return 32;
}

function isShortLandscape(viewport: SearchCardViewport): boolean {
  return viewport.height <= SHORT_LANDSCAPE_HEIGHT_PX && viewport.width > viewport.height;
}

function nameColumnWidth(viewport: SearchCardViewport): number {
  const padding = listPaddingPx(viewport.width);
  if (isShortLandscape(viewport)) {
    const list = viewport.width * (5 / 12);
    return Math.floor(list - padding - 1 - CARD_CHROME_PX - NAME_CHROME_PX);
  }
  if (viewport.width >= DESKTOP_SPLIT_WIDTH_PX) {
    const frame = Math.min(viewport.width, FRAME_MAX_PX) - FRAME_PADDING_PX;
    const list = frame / 3;
    return Math.floor(list - padding - 1 - CARD_CHROME_PX - NAME_CHROME_PX);
  }
  if (viewport.width >= 768) {
    const column = (viewport.width - padding - 12) / 2;
    return Math.floor(column - CARD_CHROME_PX - NAME_CHROME_PX);
  }
  return Math.floor(viewport.width - padding - CARD_CHROME_PX - NAME_CHROME_PX);
}

/** Name column at `viewport`, or the narrower of the two side-by-side layouts. */
export function searchMapOrgNameMaxWidth(viewport?: SearchCardViewport): number {
  if (!viewport) {
    return Math.min(
      nameColumnWidth({ width: DESKTOP_SPLIT_WIDTH_PX, height: 800 }),
      nameColumnWidth({
        width: NARROW_LANDSCAPE_WIDTH_PX,
        height: NARROW_LANDSCAPE_HEIGHT_PX,
      })
    );
  }
  return nameColumnWidth(viewport);
}

const SEARCH_CARD_NAME_FONT =
  '600 14px ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';

let measureContext: CanvasRenderingContext2D | null | undefined;

/** Width of `name` in the search card's 14px semibold face. */
export function measureSearchCardOrgName(name: string): number {
  if (typeof document === 'undefined') {
    return 0;
  }
  if (measureContext === undefined) {
    measureContext = document.createElement('canvas').getContext('2d');
  }
  if (!measureContext) {
    return 0;
  }
  measureContext.font = SEARCH_CARD_NAME_FONT;
  return measureContext.measureText(name).width;
}

function overflows(name: string, measure: (value: string) => number, maxWidthPx: number): boolean {
  const trimmed = name.trim();
  return trimmed.length > 0 && measure(trimmed) > maxWidthPx - SEARCH_CARD_FONT_SLACK_PX;
}

export function searchCardNameWarning(
  names: readonly SearchCardOrgName[],
  measure: (name: string) => number = measureSearchCardOrgName,
  maxWidthPx: number = searchMapOrgNameMaxWidth(),
  activeLanguage: LanguageCode = 'en'
): string | null {
  const tooLong: LanguageCode[] = [];
  for (const entry of names) {
    if (overflows(entry.name, measure, maxWidthPx) && !tooLong.includes(entry.language)) {
      tooLong.push(entry.language);
    }
  }
  if (tooLong.length === 0) {
    return null;
  }
  const labels = tooLong.map((language) => LANGUAGE_NAME[activeLanguage][language]);
  const listed = activeLanguage === 'en' ? labels.join(', ') : labels.join('、');
  const sentence = WARNING_SENTENCE[activeLanguage];
  if (activeLanguage === 'en') {
    return `${sentence} (${listed}).`;
  }
  return `${sentence}（${listed}）。`;
}
