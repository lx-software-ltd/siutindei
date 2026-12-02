import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import {
  AGE_ICON_SRC,
  ALL_HONG_KONG_ICON_SRC,
  DEFAULT_ACTIVITY_ICON_SRC,
  KIND_ICON_SRC,
  REGION_ICON_SRC,
  REGION_ROW_ORDER,
  activityTypeIdForCategory,
  iconSrcForActivity,
  iconSrcForListing,
  iconSrcForAge,
  iconSrcForKind,
  iconSrcForRegion,
  WEEKEND_ICON_SRC,
} from '@/lib/home-wizard/choice-icons';
import { homeWizardChoices } from '@/lib/home-wizard/choices';

describe('choice icons', () => {
  it('maps every activity type to a Hong Kong illustration', () => {
    expect(
      homeWizardChoices.activityTypes.map((type) => [type.id, iconSrcForActivity(type.id)]),
    ).toEqual([
      ['baby-toddler', '/images/small-world/bubble-balloon.webp'],
      ['sports', '/images/categories/shuttlecock.svg'],
      ['water', '/images/small-world/bubble-junk.webp'],
      ['art', '/images/small-world/bubble-vase.webp'],
      ['performing', '/images/categories/drum.svg'],
      ['languages', '/images/categories/languages.svg'],
      ['stem', '/images/categories/robot.svg'],
      ['tutoring', '/images/categories/abacus.svg'],
      ['community', '/images/small-world/bubble-bamboo.webp'],
    ]);
  });

  it('maps listing category ids to activity-type icons', () => {
    for (const type of homeWizardChoices.activityTypes) {
      expect(activityTypeIdForCategory(type.categoryId)).toBe(type.id);
      expect(
        iconSrcForListing({ kind: 'class', categoryId: 'leaf', categoryRootId: type.categoryId }),
      ).toBe(iconSrcForActivity(type.id));
    }
    expect(activityTypeIdForCategory(null)).toBe('');
    expect(activityTypeIdForCategory('unknown')).toBe('');
    expect(iconSrcForListing({ kind: 'class', categoryId: null, categoryRootId: null })).toBe(
      KIND_ICON_SRC.class,
    );
    expect(iconSrcForListing({ kind: 'place', categoryId: 'park', categoryRootId: 'places' })).toBe(
      KIND_ICON_SRC.place,
    );
  });

  it('maps every age group to its own drawing', () => {
    expect(Object.keys(AGE_ICON_SRC)).toEqual(
      homeWizardChoices.ageGroups.map((group) => group.id),
    );
    expect(AGE_ICON_SRC).toEqual({
      '0-1': '/images/ages/rattle.svg',
      '1-2': '/images/ages/shoes.svg',
      '3-5': '/images/ages/crayon.svg',
      '6-11': '/images/ages/school-bag.svg',
      '12-18': '/images/ages/backpack.svg',
    });
    const sources = new Set(Object.values(AGE_ICON_SRC));
    expect(sources.size).toBe(homeWizardChoices.ageGroups.length);
    for (const group of homeWizardChoices.ageGroups) {
      expect(iconSrcForAge(group.id)).toMatch(/^\/images\/ages\/.+\.svg$/);
    }
    for (const name of ['baby.png', 'toddler.png', 'child.png']) {
      expect(existsSync(resolve(__dirname, '../../public/images/ages', name))).toBe(false);
    }
  });

  it('gives every kind and the weekend preset an illustration', () => {
    for (const kind of homeWizardChoices.kinds) {
      expect(iconSrcForKind(kind.id)).toBe(KIND_ICON_SRC[kind.id]);
    }
    expect(KIND_ICON_SRC).toEqual({
      class: '/images/small-world/bubble-fan.webp',
      camp: '/images/small-world/bubble-lantern.webp',
      place: '/images/small-world/bubble-tram.webp',
      eat: '/images/small-world/bubble-steamer.webp',
      preschool: '/images/small-world/bubble-balloon.webp',
    });
    expect(WEEKEND_ICON_SRC).toBe('/images/small-world/bubble-parasol.webp');
    expect(DEFAULT_ACTIVITY_ICON_SRC).toBe('/images/small-world/bubble-bauhinia.webp');
    expect(iconSrcForKind('unknown')).toBe(DEFAULT_ACTIVITY_ICON_SRC);
    const sources = [
      ...Object.values(KIND_ICON_SRC),
      ...homeWizardChoices.activityTypes.map((type) => iconSrcForActivity(type.id)),
      WEEKEND_ICON_SRC,
      DEFAULT_ACTIVITY_ICON_SRC,
    ];
    for (const src of sources) {
      expect(existsSync(resolve(__dirname, '../../public', src.slice(1)))).toBe(true);
    }
  });

  it('does not keep the isometric category drawings', () => {
    const retired = [
      'arts.svg',
      'class.svg',
      'community.svg',
      'culture.svg',
      'early-years.svg',
      'indoor.svg',
      'learning.svg',
      'outdoor.svg',
      'play.svg',
      'sports.svg',
      'workshop.svg',
    ];
    for (const name of retired) {
      expect(existsSync(resolve(__dirname, '../../public/images/categories', name))).toBe(false);
    }
  });

  it('lists regions from Hong Kong Island through the islands', () => {
    expect([...REGION_ROW_ORDER]).toEqual([
      'hong_kong_island',
      'kowloon',
      'new_territories',
      'islands',
    ]);
    expect([...REGION_ROW_ORDER].sort()).toEqual(
      homeWizardChoices.regions.map((region) => region.id).sort(),
    );
    for (const region of homeWizardChoices.regions) {
      expect(iconSrcForRegion(region.id)).toBe(REGION_ICON_SRC[region.id]);
    }
    expect(ALL_HONG_KONG_ICON_SRC).toBe('/images/flags/hong-kong.svg');
  });

  it('stores region icons as outline-only SVGs', () => {
    for (const src of Object.values(REGION_ICON_SRC)) {
      const file = resolve(__dirname, '../../public', src.slice(1));
      const svg = readFileSync(file, 'utf8');
      expect(svg).toContain('<path');
      expect(svg).toContain('fill="none"');
      expect(svg).not.toMatch(/fill="#[0-9A-Fa-f]/);
    }
  });
});
