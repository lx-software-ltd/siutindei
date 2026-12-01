'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import type { Locale } from '@/content/locales';
import { groupListings } from '@/lib/activities/group-listings';
import { fetchActivitySearch } from '@/lib/activities/search-client';
import {
  filtersToApiParams,
  type SearchFiltersState,
} from '@/lib/activities/search-params';
import type { ActivityListing } from '@/lib/activities/types';

export interface UseActivitySearchOptions {
  readonly filters: SearchFiltersState;
  readonly locale: Locale;
  readonly pageSize: number;
  readonly enabled?: boolean;
  readonly view?: 'card' | 'full';
  /** Ask the first page for the number of matching activities. */
  readonly includeTotal?: boolean;
  /**
   * Follow the cursor until every match is loaded. The map needs the
   * whole area, so it does not stop on the first page.
   */
  readonly loadAll?: boolean;
}

export interface UseActivitySearchResult {
  /** One entry per activity; rows of the same activity are grouped. */
  readonly items: readonly ActivityListing[];
  readonly total: number | null;
  readonly isLoading: boolean;
  readonly isLoadingMore: boolean;
  readonly errorMessage: string | null;
  readonly loadMoreError: string | null;
  readonly hasMore: boolean;
  readonly categoryMatch: 'exact' | 'legacy_fallback';
  readonly loadMore: () => void;
}

function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError';
}

/** Stops a cursor that never ends. 200 pages is 6,000 rows at the search page size. */
const SEARCH_AREA_MAX_PAGES = 200;
/**
 * The public edge allows 15 search requests per 10 seconds. The first ten
 * pages cover a neighbourhood. A wider area waits so the rest still arrive.
 */
const SEARCH_AREA_BURST_PAGES = 10;
const SEARCH_AREA_BURST_GAP_MS = 8_000;

function delay(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new DOMException('The operation was aborted.', 'AbortError'));
      return;
    }
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException('The operation was aborted.', 'AbortError'));
    };
    signal.addEventListener('abort', onAbort, { once: true });
  });
}

async function fetchSearchPage(
  params: Parameters<typeof fetchActivitySearch>[0],
  signal: AbortSignal,
  loadAll: boolean,
): Promise<Awaited<ReturnType<typeof fetchActivitySearch>>> {
  try {
    return await fetchActivitySearch(params, { signal });
  } catch (error) {
    const blocked = error instanceof Error && error.message.includes('429');
    if (!loadAll || !blocked) {
      throw error;
    }
    await delay(SEARCH_AREA_BURST_GAP_MS, signal);
    return await fetchActivitySearch(params, { signal });
  }
}

interface SearchBatch {
  readonly rows: readonly ActivityListing[];
  readonly total: number | null;
  readonly nextCursor: string | null;
  readonly categoryMatch: 'exact' | 'legacy_fallback';
}

async function fetchSearchBatch(options: {
  readonly apiParams: ReturnType<typeof filtersToApiParams>;
  readonly pageSize: number;
  readonly view: 'card' | 'full';
  readonly includeTotal: boolean;
  readonly loadAll: boolean;
  readonly signal: AbortSignal;
  readonly onPage?: (batch: SearchBatch) => void;
}): Promise<SearchBatch> {
  const rows: ActivityListing[] = [];
  const seenCursors = new Set<string>();
  let cursor: string | null = null;
  let total: number | null = null;
  let categoryMatch: 'exact' | 'legacy_fallback' = 'exact';
  const pageLimit = options.loadAll ? SEARCH_AREA_MAX_PAGES : 1;

  for (let page = 0; page < pageLimit; page += 1) {
    if (options.signal.aborted) {
      throw new DOMException('The operation was aborted.', 'AbortError');
    }
    if (cursor !== null) {
      if (seenCursors.has(cursor)) {
        cursor = null;
        break;
      }
      seenCursors.add(cursor);
    }
    const response = await fetchSearchPage(
      {
        ...options.apiParams,
        ...(cursor ? { cursor } : {}),
        limit: options.pageSize,
        view: options.view,
        ...(options.includeTotal && page === 0 ? { includeTotal: true } : {}),
      },
      options.signal,
      options.loadAll,
    );
    rows.push(...response.items);
    if (page === 0) {
      total = response.total ?? null;
    }
    categoryMatch = response.categoryMatch ?? 'exact';
    cursor = response.nextCursor;
    options.onPage?.({
      rows: [...rows],
      total,
      nextCursor: cursor,
      categoryMatch,
    });
    if (!options.loadAll || cursor === null) {
      break;
    }
    if ((page + 1) % SEARCH_AREA_BURST_PAGES === 0) {
      await delay(SEARCH_AREA_BURST_GAP_MS, options.signal);
    }
  }

  return {
    rows,
    total,
    nextCursor: options.loadAll ? null : cursor,
    categoryMatch,
  };
}

export function useActivitySearch({
  filters,
  locale,
  pageSize,
  enabled = true,
  view = 'card',
  includeTotal = false,
  loadAll = false,
}: UseActivitySearchOptions): UseActivitySearchResult {
  const [rows, setRows] = useState<readonly ActivityListing[]>([]);
  const [total, setTotal] = useState<number | null>(null);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(enabled);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [loadMoreError, setLoadMoreError] = useState<string | null>(null);
  const [categoryMatch, setCategoryMatch] = useState<
    'exact' | 'legacy_fallback'
  >('exact');
  const filtersKey = JSON.stringify(filters);
  const generation = useRef(0);
  const inFlight = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!enabled) {
      return;
    }
    inFlight.current?.abort();
    const controller = new AbortController();
    inFlight.current = controller;
    const requestGeneration = generation.current + 1;
    generation.current = requestGeneration;
    setIsLoading(true);
    setIsLoadingMore(false);
    setErrorMessage(null);
    setLoadMoreError(null);
    setNextCursor(null);
    const apiParams = filtersToApiParams(filters);
    fetchSearchBatch({
      apiParams,
      pageSize,
      view,
      includeTotal,
      loadAll,
      signal: controller.signal,
      onPage: loadAll
        ? (batch) => {
            if (requestGeneration !== generation.current) {
              return;
            }
            setRows(batch.rows);
            setTotal(batch.total);
            setNextCursor(null);
            setCategoryMatch(batch.categoryMatch);
            setIsLoading(false);
            setIsLoadingMore(batch.nextCursor !== null);
          }
        : undefined,
    })
      .then((batch) => {
        if (requestGeneration !== generation.current) {
          return;
        }
        setRows(batch.rows);
        setTotal(batch.total);
        setNextCursor(batch.nextCursor);
        setCategoryMatch(batch.categoryMatch);
        setIsLoadingMore(false);
      })
      .catch((error: unknown) => {
        if (isAbortError(error) || requestGeneration !== generation.current) {
          return;
        }
        setRows([]);
        setTotal(null);
        setNextCursor(null);
        setCategoryMatch('exact');
        setErrorMessage('error');
      })
      .finally(() => {
        if (!controller.signal.aborted && requestGeneration === generation.current) {
          setIsLoading(false);
        }
      });
    return () => {
      controller.abort();
    };
    // filtersKey is the stable identity for filters. locale is part of the
    // request only through copy, not the API, but a locale change should refetch
    // when q matching is locale-sensitive on the server.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, filtersKey, includeTotal, loadAll, locale, pageSize, view]);

  const loadMore = useCallback(() => {
    if (!enabled || isLoading || isLoadingMore || !nextCursor) {
      return;
    }
    inFlight.current?.abort();
    const controller = new AbortController();
    inFlight.current = controller;
    const requestGeneration = generation.current;
    setIsLoadingMore(true);
    setLoadMoreError(null);
    const apiParams = filtersToApiParams(filters);
    fetchActivitySearch(
      {
        ...apiParams,
        cursor: nextCursor,
        limit: pageSize,
        view,
      },
      { signal: controller.signal },
    )
      .then((response) => {
        if (requestGeneration !== generation.current) {
          return;
        }
        setRows((current) => [...current, ...response.items]);
        setNextCursor(response.nextCursor);
        setCategoryMatch(response.categoryMatch ?? 'exact');
      })
      .catch((error: unknown) => {
        if (isAbortError(error) || requestGeneration !== generation.current) {
          return;
        }
        setLoadMoreError('error');
      })
      .finally(() => {
        if (!controller.signal.aborted && requestGeneration === generation.current) {
          setIsLoadingMore(false);
        }
      });
  }, [enabled, filters, isLoading, isLoadingMore, nextCursor, pageSize, view]);

  const items = useMemo(() => groupListings(rows), [rows]);

  return {
    items,
    total,
    isLoading: enabled ? isLoading : false,
    isLoadingMore,
    errorMessage,
    loadMoreError,
    hasMore: nextCursor !== null,
    categoryMatch,
    loadMore,
  };
}
