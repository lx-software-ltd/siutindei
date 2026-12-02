import type { SearchActivity } from '@/lib/activities/types';
import { bubbleSrc } from '@/lib/small-world/kawaii-bubbles';

import { homeWizardChoices } from './choices';

/** Topics use a Hong Kong picture when one already says the thing. */
const ACTIVITY_ICON_SRC: Record<string, string> = {
  'baby-toddler': bubbleSrc('balloon'),
  sports: '/images/categories/shuttlecock.svg',
  water: bubbleSrc('junk'),
  art: bubbleSrc('vase'),
  performing: '/images/categories/drum.svg',
  languages: '/images/categories/languages.svg',
  stem: '/images/categories/robot.svg',
  tutoring: '/images/categories/abacus.svg',
  community: bubbleSrc('bamboo'),
};

export const DEFAULT_ACTIVITY_ICON_SRC = bubbleSrc('bauhinia');

export const KIND_ICON_SRC: Record<string, string> = {
  class: bubbleSrc('fan'),
  camp: bubbleSrc('lantern'),
  place: bubbleSrc('tram'),
  eat: bubbleSrc('steamer'),
  preschool: bubbleSrc('balloon'),
};

export const WEEKEND_ICON_SRC = bubbleSrc('parasol');

export const AGE_ICON_SRC: Record<string, string> = {
  '0-1': '/images/ages/rattle.svg',
  '1-2': '/images/ages/shoes.svg',
  '3-5': '/images/ages/crayon.svg',
  '6-11': '/images/ages/school-bag.svg',
  '12-18': '/images/ages/backpack.svg',
};

export const REGION_ICON_SRC: Record<string, string> = {
  hong_kong_island: '/images/regions/hong-kong-island.svg',
  kowloon: '/images/regions/kowloon.svg',
  new_territories: '/images/regions/new-territories.svg',
  islands: '/images/regions/islands.svg',
};

export const ALL_HONG_KONG_ICON_SRC = '/images/flags/hong-kong.svg';

export const REGION_ROW_ORDER = [
  'hong_kong_island',
  'kowloon',
  'new_territories',
  'islands',
] as const;

export function iconSrcForActivity(typeId: string): string {
  return ACTIVITY_ICON_SRC[typeId] ?? DEFAULT_ACTIVITY_ICON_SRC;
}

export function activityTypeIdForCategory(
  categoryId: string | null,
): string {
  if (!categoryId) {
    return '';
  }
  const match = homeWizardChoices.activityTypes.find(
    (type) => type.categoryId === categoryId,
  );
  return match?.id ?? '';
}

/** The topic's icon, else the kind's, for a card, page, or map pin. */
export function iconSrcForListing(
  activity: Pick<SearchActivity, 'kind' | 'categoryId' | 'categoryRootId'>,
): string {
  const typeId =
    activityTypeIdForCategory(activity.categoryRootId) ||
    activityTypeIdForCategory(activity.categoryId);
  return typeId ? iconSrcForActivity(typeId) : iconSrcForKind(activity.kind);
}

export function iconSrcForKind(kindId: string): string {
  return KIND_ICON_SRC[kindId] ?? DEFAULT_ACTIVITY_ICON_SRC;
}

export function iconSrcForAge(ageGroupId: string): string | undefined {
  return AGE_ICON_SRC[ageGroupId];
}

export function iconSrcForRegion(regionId: string): string | undefined {
  return REGION_ICON_SRC[regionId];
}
