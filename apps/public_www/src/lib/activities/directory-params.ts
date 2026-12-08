import { SUPPORTED_LOCALES, type Locale } from '@/content/locales';

import { isKindPageSlug } from './activity-paths';
import { areaPagesFrom } from './area-pages';
import {
  catalogueListings,
  catalogueTopicPages,
  EXPORT_PLACEHOLDER_ID,
} from './catalogue-snapshot';

export interface ActivitySegmentParams {
  readonly segments: readonly string[];
  readonly topicPairs: ReadonlyArray<{ readonly segment: string; readonly topic: string }>;
}

/** `/activities/{segment}` and `/activities/{area}/{topic}` params, with a placeholder when empty. */
export function activityDirectoryParams(): ActivitySegmentParams {
  const topics = catalogueTopicPages().map((page) => page.typeId);
  const areas = areaPagesFrom(catalogueListings());
  const segments = [...topics, ...areas.map((area) => area.slug)];
  const topicPairs = areas.flatMap((area) =>
    area.categories
      .filter((category) => !isKindPageSlug(category.slug))
      .map((category) => ({ segment: area.slug, topic: category.slug })),
  );
  if (segments.length === 0) {
    return {
      segments: [EXPORT_PLACEHOLDER_ID],
      topicPairs: [{ segment: EXPORT_PLACEHOLDER_ID, topic: EXPORT_PLACEHOLDER_ID }],
    };
  }
  if (topicPairs.length === 0) {
    return {
      segments,
      topicPairs: [{ segment: segments[0] ?? EXPORT_PLACEHOLDER_ID, topic: EXPORT_PLACEHOLDER_ID }],
    };
  }
  return { segments, topicPairs };
}

export function activitySegmentStaticParams(): Array<{ locale: Locale; segment: string }> {
  return SUPPORTED_LOCALES.flatMap((locale) =>
    activityDirectoryParams().segments.map((segment) => ({ locale, segment })),
  );
}

export function activityTopicStaticParams(): Array<{
  locale: Locale;
  segment: string;
  topic: string;
}> {
  return SUPPORTED_LOCALES.flatMap((locale) =>
    activityDirectoryParams().topicPairs.map((pair) => ({ locale, ...pair })),
  );
}
