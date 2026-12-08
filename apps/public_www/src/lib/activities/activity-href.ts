import type { Locale } from '@/content/locales';
import { localizePath } from '@/lib/locale-routing';
import { ROUTES } from '@/lib/routes';

import { isKindPageSlug } from './activity-paths';

/** The pre-rendered page. `pathname` has no locale, for example `/harbour-club/stanley/sailing`. */
export function staticActivityPath(locale: Locale, pathname: string): string {
  return localizePath(pathname, locale);
}

/** The client-rendered page that works for any activity id. */
export function dynamicActivityHref(locale: Locale, activityId: string): string {
  return `${localizePath(ROUTES.activity, locale)}?id=${encodeURIComponent(activityId)}`;
}

export function activityHref(
  locale: Locale,
  activityId: string,
  pathname: string | null,
): string {
  return pathname ? staticActivityPath(locale, pathname) : dynamicActivityHref(locale, activityId);
}

/** A kind lives at `/classes`. A topic stays under `/activities/art`. */
export function categoryLandingPath(locale: Locale, activityTypeId: string): string {
  if (isKindPageSlug(activityTypeId)) {
    return localizePath(`/${activityTypeId}`, locale);
  }
  return localizePath(`${ROUTES.activities}/${activityTypeId}`, locale);
}
