import { createHash } from 'node:crypto';

import { describe, expect, it } from 'vitest';

import { activityMixKey } from '@/lib/activities/mix-key';

describe('activityMixKey', () => {
  it('matches the MD5 of the activity id string', () => {
    const activityId = '00000000-0000-4000-8000-000000000001';
    expect(activityMixKey(activityId)).toBe(
      createHash('md5').update(activityId).digest('hex'),
    );
    expect(activityMixKey('')).toBe(createHash('md5').update('').digest('hex'));
  });
});
