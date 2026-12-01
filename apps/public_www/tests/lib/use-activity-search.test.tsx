import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { DEFAULT_SEARCH_FILTERS } from '@/lib/activities/search-params';
import { useActivitySearch } from '@/lib/activities/search/use-activity-search';
import type { ActivityListing } from '@/lib/activities/types';

vi.mock('@/lib/activities/search-client', () => ({
  fetchActivitySearch: vi.fn(),
}));

import { fetchActivitySearch } from '@/lib/activities/search-client';

function listing(id: string): ActivityListing {
  return {
    activity: { id },
    location: { id: `loc-${id}` },
    pricing: null,
    schedule: null,
  } as ActivityListing;
}

describe('useActivitySearch', () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it('ignores a load-more response after the filters change', async () => {
    let resolveMore: (value: {
      items: ActivityListing[];
      nextCursor: string | null;
      categoryMatch: 'exact';
    }) => void = () => undefined;
    vi.mocked(fetchActivitySearch).mockImplementation(async (params) => {
      if (params.cursor) {
        return new Promise((resolve) => {
          resolveMore = resolve;
        });
      }
      return {
        items: [listing('NEW-1')],
        nextCursor: 'cursor-1',
        categoryMatch: 'exact',
      };
    });

    const { result, rerender } = renderHook(
      ({ textQuery }: { textQuery: string }) =>
        useActivitySearch({
          filters: { ...DEFAULT_SEARCH_FILTERS, textQuery },
          locale: 'en',
          pageSize: 30,
        }),
      { initialProps: { textQuery: '' } },
    );

    await waitFor(() => {
      expect(result.current.items.map((item) => item.activity.id)).toEqual([
        'NEW-1',
      ]);
    });

    act(() => {
      result.current.loadMore();
    });
    rerender({ textQuery: 'paint' });

    await act(async () => {
      resolveMore({
        items: [listing('OLD-2')],
        nextCursor: 'stale',
        categoryMatch: 'exact',
      });
    });

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });
    expect(result.current.items.map((item) => item.activity.id)).toEqual([
      'NEW-1',
    ]);
  });

  it('follows every page when the map asks for the whole area', async () => {
    vi.mocked(fetchActivitySearch).mockImplementation(async (params) => {
      if (params.cursor === 'page-2') {
        return {
          items: [listing('AREA-2')],
          nextCursor: 'page-3',
          categoryMatch: 'exact',
        };
      }
      if (params.cursor === 'page-3') {
        return {
          items: [listing('AREA-3')],
          nextCursor: null,
          categoryMatch: 'exact',
        };
      }
      return {
        items: [listing('AREA-1')],
        nextCursor: 'page-2',
        categoryMatch: 'exact',
        total: 3,
      };
    });

    const { result } = renderHook(() =>
      useActivitySearch({
        filters: DEFAULT_SEARCH_FILTERS,
        locale: 'en',
        pageSize: 30,
        includeTotal: true,
        loadAll: true,
      }),
    );

    await waitFor(() => {
      expect(result.current.items.map((item) => item.activity.id)).toEqual([
        'AREA-1',
        'AREA-2',
        'AREA-3',
      ]);
    });
    expect(result.current.isLoading).toBe(false);
    expect(result.current.isLoadingMore).toBe(false);
    expect(result.current.hasMore).toBe(false);
    expect(result.current.total).toBe(3);
    expect(fetchActivitySearch).toHaveBeenCalledTimes(3);
    expect(vi.mocked(fetchActivitySearch).mock.calls[1]?.[0]).not.toHaveProperty(
      'includeTotal',
    );
  });

  it('stops when a cursor repeats instead of paging forever', async () => {
    vi.mocked(fetchActivitySearch).mockImplementation(async (params) => {
      if (params.cursor) {
        return {
          items: [listing('LOOP-2')],
          nextCursor: 'again',
          categoryMatch: 'exact',
        };
      }
      return {
        items: [listing('LOOP-1')],
        nextCursor: 'again',
        categoryMatch: 'exact',
      };
    });

    const { result } = renderHook(() =>
      useActivitySearch({
        filters: DEFAULT_SEARCH_FILTERS,
        locale: 'en',
        pageSize: 30,
        loadAll: true,
      }),
    );

    await waitFor(() => {
      expect(result.current.items.map((item) => item.activity.id)).toEqual([
        'LOOP-1',
        'LOOP-2',
      ]);
    });
    expect(result.current.isLoadingMore).toBe(false);
    expect(result.current.hasMore).toBe(false);
    expect(fetchActivitySearch).toHaveBeenCalledTimes(2);
  });
});
