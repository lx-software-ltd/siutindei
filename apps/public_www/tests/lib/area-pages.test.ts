import { describe, expect, it } from 'vitest';

import { areaPagesFrom, collectionPagesFrom } from '@/lib/activities/area-pages';
import { buildListing, buildPricing } from '../helpers/listing-fixture';

const STANLEY = '8e20eb5e-f30a-5b98-b60c-6c9b4b4a81e3';

function stanleyClass(id: string, pricing = buildPricing()) {
  return buildListing({
    activity: { id, kind: 'class', ageMin: 4, ageMax: 5 },
    location: { areaId: STANLEY },
    pricing,
  });
}

describe('area pages', () => {
  it('publishes Stanley once three listings are in that area', () => {
    const pages = areaPagesFrom([
      stanleyClass('a'),
      stanleyClass('b'),
      buildListing({ activity: { id: 'elsewhere' } }),
    ]);
    expect(pages).toEqual([]);

    const open = areaPagesFrom([stanleyClass('a'), stanleyClass('b'), stanleyClass('c')]);
    expect(open.map((page) => page.neighbourhoodId)).toEqual(['southern-stanley']);
    expect(open[0]?.categories.map((category) => category.slug)).toContain('classes');
  });

  it('publishes a free page and an age page from the open area only', () => {
    const free = buildPricing({ pricingType: 'free', amount: 0 });
    const pages = collectionPagesFrom([
      stanleyClass('a', free),
      stanleyClass('b', free),
      stanleyClass('c', free),
      buildListing({
        activity: { id: 'paid-elsewhere', ageMin: 4, ageMax: 5 },
        pricing: free,
      }),
    ]);
    expect(pages.map((page) => page.slug)).toEqual(['free', 'age-3-5']);
    expect(pages[0]?.listings).toHaveLength(3);
  });
});
