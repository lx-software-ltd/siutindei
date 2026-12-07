'use client';

import { createContext, useContext, useMemo, useSyncExternalStore, type ReactNode } from 'react';

import type { Locale } from '@/content/locales';
import { activityHref } from '@/lib/activities/activity-href';
import {
  getServerStaticActivityPaths,
  getStaticActivityPaths,
  subscribeStaticActivityPaths,
} from '@/lib/activities/static-activity-ids';

const RenderedActivityPathsContext = createContext<Readonly<Record<string, string>>>({});

interface StaticActivityPagesProps {
  /** Id to pathname for activities this page already rendered. */
  readonly paths: Readonly<Record<string, string>>;
  readonly children: ReactNode;
}

export function StaticActivityPages({ paths, children }: StaticActivityPagesProps) {
  const parent = useContext(RenderedActivityPathsContext);
  const value = useMemo(() => ({ ...parent, ...paths }), [parent, paths]);
  return (
    <RenderedActivityPathsContext.Provider value={value}>
      {children}
    </RenderedActivityPathsContext.Provider>
  );
}

/** The static page when the build exported one, else the `?id=` page. */
export function useActivityHref(locale: Locale, activityId: string): string {
  const rendered = useContext(RenderedActivityPathsContext);
  const loaded = useSyncExternalStore(
    subscribeStaticActivityPaths,
    getStaticActivityPaths,
    getServerStaticActivityPaths,
  );
  return activityHref(locale, activityId, rendered[activityId] ?? loaded.get(activityId) ?? null);
}
