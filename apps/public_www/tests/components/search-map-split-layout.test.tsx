import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { SearchMapSplitLayout } from '@/components/sections/search/search-map-split-layout';
import { getContent } from '@/content';
import type { ActivityListing } from '@/lib/activities/types';

const mapsEnabled = vi.hoisted(() => ({ value: true }));

vi.mock('@/lib/google-maps/config', () => ({
  isGoogleMapsEnabled: () => mapsEnabled.value,
}));

vi.mock('@/components/shared/maps/activity-google-map', () => ({
  ActivityGoogleMap: ({
    ariaLabel,
    onSelect,
    onBoundsChange,
    oneFingerPanQuery,
    highlightedId,
  }: {
    ariaLabel: string;
    onSelect: (activityId: string) => void;
    onBoundsChange?: (bounds: {
      north: number;
      south: number;
      east: number;
      west: number;
    }) => void;
    oneFingerPanQuery?: string;
    highlightedId?: string | null;
  }) => (
    <>
      <button
        type="button"
        aria-label={ariaLabel}
        data-one-finger-pan-query={oneFingerPanQuery}
        data-highlighted-id={highlightedId ?? ''}
        onClick={() => onSelect('act-2')}
      >
        Map pins
      </button>
      <button
        type="button"
        aria-label="Report the north of the map"
        onClick={() =>
          onBoundsChange?.({ north: 22.32, south: 22.3, east: 114.2, west: 114.1 })
        }
      >
        North
      </button>
    </>
  ),
}));

function buildListing(
  id: string,
  name: string,
  lat: number | null,
): ActivityListing {
  return {
    activity: {
      id,
      name,
      description: null,
      nameTranslations: {},
      descriptionTranslations: {},
      ageMin: null,
      ageMax: null,
      categoryId: 'c1111111-1111-1111-1111-111111111101',
      kind: 'class',
      facts: {},
      categoryRootId: 'c1111111-1111-1111-1111-111111111101',
      categoryName: null,
      categoryNameTranslations: {},
    },
    organization: {
      id: `org-${id}`,
      name,
      description: null,
      nameTranslations: {},
      mediaUrls: [],
      logoMediaUrl: null,
    },
    location: {
      id: `loc-${id}`,
      areaId: 'a1111111-1111-1111-1111-111111111102',
      regionAreaId: 'a1111111-1111-1111-1111-111111111102',
      address: null,
      lat,
      lng: lat === null ? null : 114.1694,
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

const listings: readonly ActivityListing[] = [
  buildListing('act-1', 'Kowloon art', 22.3193),
  buildListing('act-2', 'Harbour music', 22.295),
];

function renderLayout(
  props: Partial<{
    selectedId: string | null;
    isLoading: boolean;
    listings: readonly ActivityListing[];
    onSelect: (activityId: string) => void;
  }> = {},
) {
  const copy = getContent('en').searchPage;
  const onSelect = props.onSelect ?? vi.fn();
  const { container } = render(
    <SearchMapSplitLayout
      locale="en"
      copy={copy}
      listings={props.listings ?? listings}
      selectedId={props.selectedId === undefined ? 'act-1' : props.selectedId}
      onSelect={onSelect}
      isLoading={props.isLoading ?? false}
    />,
  );
  return { copy, onSelect, container };
}

const CARD_WIDTH = 300;
const CARD_PITCH = 308;
const TRACK_WIDTH = 390;

/** jsdom lays nothing out, so the card row gets the geometry of a phone. */
function layOutCardRow(scrollLeft: number): HTMLElement {
  const track = document.querySelector<HTMLElement>('.search-map-split-layout__sheet ul');
  if (!track) {
    throw new Error('card row missing');
  }
  Object.defineProperty(track, 'clientWidth', { configurable: true, value: TRACK_WIDTH });
  Object.defineProperty(track, 'scrollLeft', { configurable: true, value: scrollLeft });
  track.querySelectorAll<HTMLElement>('[data-activity-id]').forEach((card, index) => {
    Object.defineProperty(card, 'offsetLeft', { configurable: true, value: 16 + index * CARD_PITCH });
    Object.defineProperty(card, 'clientWidth', { configurable: true, value: CARD_WIDTH });
  });
  return track;
}

describe('SearchMapSplitLayout', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('shows the selected organisation on the map and opens its activity', () => {
    const { copy } = renderLayout();

    const list = screen.getByRole('region', { name: copy.resultsLabel });
    expect(list).toHaveClass('search-map-split-layout__list');
    expect(list.querySelector('.search-venue-group--up')).toBeNull();
    expect(document.querySelector('.search-map-split-layout__sheet')).not.toBeNull();

    const card = document.querySelector('.search-map-split-layout__card');
    expect(card).toHaveClass('md:block', 'lg:hidden', 'short:hidden');
    expect(card?.querySelector('.search-venue-group--up')).not.toBeNull();

    const header = within(card as HTMLElement).getByRole('link', { name: /Kowloon art/ });
    expect(header).toHaveAttribute('href', '/en/activity?id=act-1');
    expect(header).not.toHaveTextContent('1 activity');
    expect(header).not.toHaveAttribute('aria-expanded');
    expect(card?.querySelector('.search-venue-group__panel')).toBeNull();
    expect(list.querySelector('.search-venue-group__panel[data-open="true"]')).toBeNull();

    const enlarge = screen.getByRole('button', { name: copy.enlargeMapLabel });
    expect(enlarge).toHaveClass('hidden', 'lg:inline-flex');
  });

  it('opens a one-activity phone card in one tap and keeps it off the map', () => {
    const { copy } = renderLayout();

    const sheet = document.querySelector<HTMLElement>('.search-map-split-layout__sheet');
    expect(sheet).not.toBeNull();
    const cards = within(sheet as HTMLElement);

    const selected = cards.getByRole('link', { name: /Kowloon art/ });
    expect(selected).toHaveAttribute('href', '/en/activity?id=act-1');
    expect(selected).not.toHaveTextContent('1 activity');
    expect(selected).toHaveAttribute('aria-current', 'true');
    expect(selected.querySelector('img[src="/images/ui/chevron-right.svg"]')).not.toBeNull();
    expect(selected.closest('article')?.querySelector('.search-venue-group__panel')).toBeNull();
    expect(selected.closest('article')).toHaveClass('search-venue-group--up');
    expect((sheet as HTMLElement).querySelector('ul')).toHaveClass('items-end');
    const other = cards.getByRole('link', { name: /Harbour music/ });
    expect(other).not.toHaveAttribute('aria-current');

    const list = screen.getByRole('region', { name: copy.resultsLabel });
    const row = within(list).getByRole('button', { name: /Kowloon art/ });
    const open = within(list).getByRole('link', { name: /Kowloon art/ });
    expect(open).toHaveAttribute('href', '/en/activity?id=act-1');
    expect(open).not.toHaveAttribute('aria-current');
    expect(row).toHaveAttribute('aria-current', 'true');
    expect(row).not.toHaveAttribute('aria-expanded');
    expect(row.closest('article')).not.toHaveAttribute('aria-current');
    expect(row.closest('li')).not.toHaveClass('col-span-full');
    expect(list.querySelectorAll('[data-activity-id="act-1"]')).toHaveLength(1);

    fireEvent.click(screen.getByRole('button', { name: copy.mapAriaLabel }));
    expect(within(list).getByRole('link', { name: /Harbour music/ })).not.toHaveAttribute(
      'aria-expanded',
    );
    expect(list.querySelector('.search-venue-group__panel[data-open="true"]')).toBeNull();
  });

  it('names one Chinese activity and hides the count', () => {
    const copy = getContent('zh-HK').searchPage;
    render(
      <SearchMapSplitLayout
        locale="zh-HK"
        copy={copy}
        listings={listings}
        selectedId="act-1"
        onSelect={vi.fn()}
        isLoading={false}
      />,
    );

    const list = screen.getByRole('region', { name: copy.resultsLabel });
    const row = within(list).getByRole('button', { name: /Kowloon art/ });
    expect(row).toHaveTextContent('Kowloon art');
    expect(screen.queryByText('1 個活動')).not.toBeInTheDocument();
  });

  it('selects the pin of the card a swipe comes to rest on', () => {
    vi.useFakeTimers();
    const onSelect = vi.fn();
    renderLayout({ onSelect });

    const track = layOutCardRow(CARD_PITCH);
    fireEvent.scroll(track);
    act(() => {
      vi.advanceTimersByTime(60);
    });
    // Still moving: a second scroll event restarts the wait.
    fireEvent.scroll(track);
    act(() => {
      vi.advanceTimersByTime(60);
    });
    expect(onSelect).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(120);
    });
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledWith('act-2');
  });

  it('keeps the selection when the row rests on the selected card', () => {
    vi.useFakeTimers();
    const onSelect = vi.fn();
    renderLayout({ onSelect });

    fireEvent.scroll(layOutCardRow(0));
    act(() => {
      vi.advanceTimersByTime(500);
    });
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('ignores the card row while a wider layout hides it', () => {
    vi.useFakeTimers();
    const onSelect = vi.fn();
    renderLayout({ onSelect });

    const track = layOutCardRow(CARD_PITCH);
    Object.defineProperty(track, 'clientWidth', { configurable: true, value: 0 });
    fireEvent.scroll(track);
    act(() => {
      vi.advanceTimersByTime(500);
    });
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('asks the map for one-finger panning in the phone map layout', () => {
    const { copy } = renderLayout();

    const query = screen
      .getByRole('button', { name: copy.mapAriaLabel })
      .getAttribute('data-one-finger-pan-query');
    expect(query).toContain('(max-width: 767px)');
    expect(query).toContain('(min-height: 501px)');
    expect(query).toContain('(orientation: portrait)');
  });

  function scrollingList(): { list: HTMLElement; row: HTMLElement; scrollTo: ReturnType<typeof vi.fn> } {
    const list = document.querySelector<HTMLElement>('.search-map-split-layout__list');
    const row = list?.querySelector<HTMLElement>('[data-activity-id="act-2"]');
    if (!list || !row) {
      throw new Error('list row missing');
    }
    Object.defineProperty(list, 'clientHeight', { configurable: true, value: 320 });
    Object.defineProperty(list, 'scrollHeight', { configurable: true, value: 900 });
    Object.defineProperty(list, 'scrollTop', { configurable: true, writable: true, value: 40 });
    list.getBoundingClientRect = () => ({ top: 100 }) as DOMRect;
    row.getBoundingClientRect = () => ({ top: 340 }) as DOMRect;
    row.scrollIntoView = vi.fn();
    const scrollTo = vi.fn();
    list.scrollTo = scrollTo;
    list.style.paddingTop = '16px';
    return { list, row, scrollTo };
  }

  it('scrolls the pin row under the list padding, and only once', () => {
    const { copy } = renderLayout();
    const { row, scrollTo } = scrollingList();

    fireEvent.click(screen.getByRole('button', { name: copy.mapAriaLabel }));

    expect(scrollTo).toHaveBeenCalledTimes(1);
    expect(scrollTo).toHaveBeenCalledWith({ top: 264, behavior: 'smooth' });
    expect(row.scrollIntoView).not.toHaveBeenCalled();
  });

  it('leaves the page still when the list is not a scroll box', () => {
    const { copy } = renderLayout();
    const { list, row, scrollTo } = scrollingList();
    Object.defineProperty(list, 'scrollHeight', { configurable: true, value: 320 });

    fireEvent.click(screen.getByRole('button', { name: copy.mapAriaLabel }));

    expect(scrollTo).not.toHaveBeenCalled();
    expect(row.scrollIntoView).not.toHaveBeenCalled();
  });

  it('does not jump a row when the row itself is chosen', () => {
    const onSelect = vi.fn();
    const { copy } = renderLayout({ onSelect });
    const { scrollTo } = scrollingList();

    const list = screen.getByRole('region', { name: copy.resultsLabel });
    fireEvent.click(within(list).getByRole('button', { name: /Harbour music/ }));

    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledWith('act-2');
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it('selects a pin on the map so the cards can open that activity', () => {
    const onSelect = vi.fn();
    const { copy } = renderLayout({ onSelect });

    fireEvent.click(screen.getByRole('button', { name: copy.mapAriaLabel }));
    expect(onSelect).toHaveBeenCalledWith('act-2');
  });

  it('selects from the list and links each row to its activity', () => {
    const onSelect = vi.fn();
    const { copy } = renderLayout({ onSelect });

    const list = screen.getByRole('region', { name: copy.resultsLabel });
    const open = within(list).getByRole('link', { name: /Harbour music/ });
    expect(open).toHaveAttribute('href', '/en/activity?id=act-2');
    fireEvent.click(open);
    expect(onSelect).not.toHaveBeenCalled();
    fireEvent.click(within(list).getByRole('button', { name: /Harbour music/ }));
    expect(onSelect).toHaveBeenCalledWith('act-2');
    expect(within(list).getByRole('button', { name: /Kowloon art/ })).toHaveAttribute(
      'aria-current',
      'true',
    );
  });

  it('lists every organisation inside the visible map area', () => {
    const { copy } = renderLayout();
    const list = screen.getByRole('region', { name: copy.resultsLabel });

    fireEvent.click(screen.getByRole('button', { name: 'Report the north of the map' }));

    expect(within(list).getByRole('link', { name: /Kowloon art/ })).toBeInTheDocument();
    expect(within(list).queryByRole('link', { name: /Harbour music/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: copy.loadMoreLabel })).not.toBeInTheDocument();
  });

  it('enlarges the map and reduces back to the split list', () => {
    const { copy } = renderLayout();

    fireEvent.click(screen.getByRole('button', { name: copy.enlargeMapLabel }));

    expect(document.querySelector('.search-map-split-layout--expanded')).not.toBeNull();
    const card = document.querySelector('.search-map-split-layout__card');
    expect(card).not.toHaveClass('lg:hidden');
    expect(card?.querySelector('.search-venue-group--up')).not.toBeNull();

    const reduce = screen.getByRole('button', { name: copy.reduceMapLabel });
    expect(reduce.querySelector('img')).toHaveAttribute('src', '/images/ui/reduce-map.svg');

    fireEvent.click(reduce);
    expect(document.querySelector('.search-map-split-layout--expanded')).toBeNull();
    expect(screen.getByRole('button', { name: copy.enlargeMapLabel })).toBeInTheDocument();
  });

  it('keeps the cards off the map while results are loading', () => {
    const { copy } = renderLayout({ isLoading: true, selectedId: null });

    expect(screen.getAllByText(copy.loadingMapLabel).length).toBeGreaterThan(0);
    expect(document.querySelector('.search-map-split-layout__card')).toBeNull();
    expect(document.querySelector('.search-map-split-layout__sheet')).toBeNull();
    expect(screen.getByRole('button', { name: copy.mapAriaLabel })).toBeInTheDocument();
  });

  it('opens the shared venue from a pin and from its header, then closes it', () => {
    const shared = (id: string, name: string): ActivityListing => {
      const listing = buildListing(id, name, 22.32);
      return {
        ...listing,
        organization: { ...listing.organization, id: 'org-shared', name: 'Shared Studio' },
        location: { ...listing.location, id: 'loc-shared' },
      };
    };
    const { copy } = renderLayout({
      listings: [shared('act-1', 'Kowloon art'), shared('act-2', 'Harbour music')],
      selectedId: null,
    });

    const list = screen.getByRole('region', { name: copy.resultsLabel });
    const header = within(list).getByRole('button', { name: /Shared Studio/ });
    expect(header.closest('li')).toHaveClass('min-w-0');
    expect(header.closest('li')).not.toHaveClass('col-span-full');
    expect(header).toHaveAttribute('aria-expanded', 'false');
    expect(list.querySelector('.search-venue-group__panel')).toHaveAttribute('data-open', 'false');
    expect(within(list).queryByRole('link', { name: /Harbour music/ })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: copy.mapAriaLabel }));
    expect(header.closest('li')).toHaveClass('col-span-full');
    expect(within(list).getByRole('link', { name: /Harbour music/ })).toHaveAttribute(
      'href',
      '/en/activity?id=act-2',
    );
    expect(list.querySelector('.search-venue-group__panel')).toHaveAttribute('data-open', 'true');

    const sheet = document.querySelector<HTMLElement>('.search-map-split-layout__sheet');
    expect(sheet).not.toBeNull();
    expect(within(sheet as HTMLElement).queryByRole('link', { name: /Harbour music/ })).toBeNull();
    expect(document.querySelector('.search-map-split-layout__card')).toBeNull();

    fireEvent.click(header);
    expect(header).toHaveAttribute('aria-expanded', 'false');
    expect(list.querySelector('.search-venue-group__panel')).toBeInTheDocument();
    expect(within(list).queryByRole('link', { name: /Harbour music/ })).not.toBeInTheDocument();
    expect(within(sheet as HTMLElement).queryByRole('link', { name: /Harbour music/ })).toBeNull();
  });

  it('opens the map card upward and leaves the list closed', () => {
    const shared = (id: string, name: string): ActivityListing => {
      const listing = buildListing(id, name, 22.32);
      return {
        ...listing,
        organization: { ...listing.organization, id: 'org-shared', name: 'Shared Studio' },
        location: { ...listing.location, id: 'loc-shared' },
      };
    };
    const { copy } = renderLayout({
      listings: [shared('act-1', 'Kowloon art'), shared('act-2', 'Harbour music')],
      selectedId: 'act-1',
    });

    const list = screen.getByRole('region', { name: copy.resultsLabel });
    const listHeader = within(list).getByRole('button', { name: /Shared Studio/ });
    const card = document.querySelector('.search-map-split-layout__card') as HTMLElement;
    const cardHeader = within(card).getByRole('button', { name: /Shared Studio/ });

    fireEvent.click(cardHeader);
    expect(cardHeader).toHaveAttribute('aria-expanded', 'true');
    expect(card.querySelector('.search-venue-group--up')).not.toBeNull();
    expect(card.querySelector('.search-venue-group__activities')).toHaveClass('flex-col-reverse');
    expect(listHeader).toHaveAttribute('aria-expanded', 'false');
    expect(within(card).getByRole('link', { name: /Harbour music/ })).toHaveAttribute(
      'href',
      '/en/activity?id=act-2',
    );

    fireEvent.click(listHeader);
    expect(listHeader).toHaveAttribute('aria-expanded', 'true');
    expect(cardHeader).toHaveAttribute('aria-expanded', 'true');

    fireEvent.click(screen.getByRole('button', { name: copy.mapAriaLabel }));
    expect(cardHeader).toHaveAttribute('aria-expanded', 'false');
    expect(listHeader).toHaveAttribute('aria-expanded', 'true');
  });

  it('closes the phone card when a swipe rests on another organisation', () => {
    vi.useFakeTimers();
    const shared = (id: string, name: string): ActivityListing => {
      const listing = buildListing(id, name, 22.32);
      return {
        ...listing,
        organization: { ...listing.organization, id: 'org-shared', name: 'Shared Studio' },
        location: { ...listing.location, id: 'loc-shared' },
      };
    };
    renderLayout({
      listings: [
        shared('act-1', 'Kowloon art'),
        shared('act-2', 'Harbour music'),
        buildListing('act-3', 'Solo hall', 22.28),
      ],
      selectedId: 'act-1',
    });

    const sheet = document.querySelector('.search-map-split-layout__sheet') as HTMLElement;
    const header = within(sheet).getByRole('button', { name: /Shared Studio/ });
    fireEvent.click(header);
    expect(header).toHaveAttribute('aria-expanded', 'true');

    fireEvent.scroll(layOutCardRow(CARD_PITCH));
    act(() => {
      vi.advanceTimersByTime(120);
    });
    expect(header).toHaveAttribute('aria-expanded', 'false');
  });

  function stubWideScreen(matches: boolean) {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: matches && query.includes('min-width: 1024px'),
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }));
  }

  it('highlights the pin under a mouse pointer from 1024px up', () => {
    stubWideScreen(true);
    const { copy } = renderLayout();
    const map = screen.getByRole('button', { name: copy.mapAriaLabel });
    const list = screen.getByRole('region', { name: copy.resultsLabel });
    const row = within(list).getByRole('link', { name: /Harbour music/ }).closest('li');
    expect(row).not.toBeNull();

    fireEvent.pointerEnter(row as HTMLElement, { pointerType: 'mouse' });
    expect(map).toHaveAttribute('data-highlighted-id', 'act-2');
    fireEvent.pointerLeave(row as HTMLElement);
    expect(map).toHaveAttribute('data-highlighted-id', '');

    fireEvent.focus(row as HTMLElement);
    expect(map).toHaveAttribute('data-highlighted-id', 'act-2');
    fireEvent.pointerEnter(row as HTMLElement, { pointerType: 'mouse' });
    fireEvent.pointerLeave(row as HTMLElement);
    expect(map).toHaveAttribute('data-highlighted-id', 'act-2');
    fireEvent.blur(row as HTMLElement);
    expect(map).toHaveAttribute('data-highlighted-id', '');
  });

  it('drops the highlight when that card leaves the list or the search changes', () => {
    stubWideScreen(true);
    const copy = getContent('en').searchPage;
    const { rerender } = render(
      <SearchMapSplitLayout
        locale="en"
        copy={copy}
        listings={listings}
        selectedId="act-1"
        onSelect={vi.fn()}
        isLoading={false}
      />,
    );
    const map = screen.getByRole('button', { name: copy.mapAriaLabel });
    const list = screen.getByRole('region', { name: copy.resultsLabel });
    const row = within(list).getByRole('link', { name: /Harbour music/ }).closest('li') as HTMLElement;
    fireEvent.pointerEnter(row, { pointerType: 'mouse' });
    expect(map).toHaveAttribute('data-highlighted-id', 'act-2');

    rerender(
      <SearchMapSplitLayout
        locale="en"
        copy={copy}
        listings={[listings[0]]}
        selectedId="act-1"
        onSelect={vi.fn()}
        isLoading={false}
      />,
    );
    expect(map).toHaveAttribute('data-highlighted-id', '');

    rerender(
      <SearchMapSplitLayout
        locale="en"
        copy={copy}
        listings={listings}
        selectedId="act-1"
        onSelect={vi.fn()}
        isLoading={false}
        resetKey="next"
      />,
    );
    const returned = within(screen.getByRole('region', { name: copy.resultsLabel }))
      .getByRole('link', { name: /Harbour music/ })
      .closest('li') as HTMLElement;
    fireEvent.pointerEnter(returned, { pointerType: 'mouse' });
    expect(map).toHaveAttribute('data-highlighted-id', 'act-2');
    rerender(
      <SearchMapSplitLayout
        locale="en"
        copy={copy}
        listings={listings}
        selectedId="act-1"
        onSelect={vi.fn()}
        isLoading={false}
        resetKey="after"
      />,
    );
    expect(map).toHaveAttribute('data-highlighted-id', '');
  });

  it('selects and centres the phone card it opens', () => {
    const onSelect = vi.fn();
    const shared = (id: string, name: string): ActivityListing => {
      const listing = buildListing(id, name, 22.32);
      return {
        ...listing,
        organization: { ...listing.organization, id: 'org-shared', name: 'Shared Studio' },
        location: { ...listing.location, id: 'loc-shared' },
      };
    };
    renderLayout({
      onSelect,
      selectedId: 'act-3',
      listings: [
        shared('act-1', 'Kowloon art'),
        shared('act-2', 'Harbour music'),
        buildListing('act-3', 'Solo hall', 22.28),
      ],
    });

    const track = layOutCardRow(CARD_PITCH);
    const scrollTo = vi.fn();
    track.scrollTo = scrollTo;
    const sheet = document.querySelector('.search-map-split-layout__sheet') as HTMLElement;
    fireEvent.click(within(sheet).getByRole('button', { name: /Shared Studio/ }));

    expect(onSelect).toHaveBeenCalledWith('act-1');
    expect(within(sheet).getByRole('button', { name: /Shared Studio/ })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    expect(scrollTo).toHaveBeenCalled();
  });

  it('ignores a touch and a window under 1024px', () => {
    stubWideScreen(true);
    const { copy } = renderLayout();
    const map = screen.getByRole('button', { name: copy.mapAriaLabel });
    const list = screen.getByRole('region', { name: copy.resultsLabel });
    const row = within(list).getByRole('link', { name: /Harbour music/ }).closest('li') as HTMLElement;

    fireEvent.pointerEnter(row, { pointerType: 'touch' });
    expect(map).toHaveAttribute('data-highlighted-id', '');

    stubWideScreen(false);
    fireEvent.pointerEnter(row, { pointerType: 'mouse' });
    expect(map).toHaveAttribute('data-highlighted-id', '');
    fireEvent.focus(row);
    expect(map).toHaveAttribute('data-highlighted-id', '');
  });

  it('sizes the enlarged map with the same offset as the split panes', () => {
    const css = readFileSync(resolve(__dirname, '../../src/app/globals.css'), 'utf8');
    expect(css).toContain(
      '.search-map-split-layout--expanded .search-map-split-layout__map {\n  height: calc(100dvh - 15rem);',
    );
  });

  it('mounts the map canvas on the first load before listings arrive', () => {
    const { copy } = renderLayout({
      isLoading: true,
      listings: [],
      selectedId: null,
    });

    expect(screen.getByRole('button', { name: copy.mapAriaLabel })).toBeInTheDocument();
    expect(screen.getAllByText(copy.loadingMapLabel).length).toBeGreaterThan(0);
  });
});
