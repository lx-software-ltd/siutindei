/**
 * Width of the organisation name on the search map list.
 *
 * The side-by-side list is one third of the framed page. The frame is
 * `max-w-7xl` with `lg:px-8`. The name sits beside a 64px thumbnail and a
 * 16px chevron, inside the card and list padding. The narrowest case is the
 * `lg` breakpoint (1024px): the name column is 157px. A wider name is cut
 * off, as in "Hong Kong Aqua Bound Ce…".
 */
const LG_BREAKPOINT_PX = 1024;
const FRAME_MAX_PX = 1280;
const FRAME_PADDING_PX = 64;
const LIST_COLUMN_RATIO = 1 / 3;
const LIST_CHROME_PX = 33;
const CARD_CHROME_PX = 26;
const NAME_CHROME_PX = 104;

export function searchMapOrgNameMaxWidth(viewportPx: number = LG_BREAKPOINT_PX): number {
  const frame = Math.min(viewportPx, FRAME_MAX_PX) - FRAME_PADDING_PX;
  const list = frame * LIST_COLUMN_RATIO;
  return Math.floor(list - LIST_CHROME_PX - CARD_CHROME_PX - NAME_CHROME_PX);
}

export const SEARCH_CARD_NAME_TOO_LONG = 'This name is too long for the search card.';

const SEARCH_CARD_NAME_FONT =
  '600 14px ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';

/** Width of `name` in the search card's 14px semibold face. */
export function measureSearchCardOrgName(name: string): number {
  if (typeof document === 'undefined') {
    return 0;
  }
  const context = document.createElement('canvas').getContext('2d');
  if (!context) {
    return 0;
  }
  context.font = SEARCH_CARD_NAME_FONT;
  return context.measureText(name).width;
}

export function searchCardNameWarning(
  names: readonly string[],
  measure: (name: string) => number = measureSearchCardOrgName,
  maxWidthPx: number = searchMapOrgNameMaxWidth()
): string | null {
  const overflows = names.some((name) => {
    const trimmed = name.trim();
    return trimmed.length > 0 && measure(trimmed) > maxWidthPx;
  });
  return overflows ? SEARCH_CARD_NAME_TOO_LONG : null;
}
