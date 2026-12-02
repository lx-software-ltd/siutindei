import { createHash } from 'node:crypto';

import { describe, expect, it } from 'vitest';

import { activityMixKey } from '@/lib/activities/mix-key';

describe('activityMixKey', () => {
  it('matches the SHA-256 of the activity id string', async () => {
    const activityId = '00000000-0000-4000-8000-000000000001';
    expect(await activityMixKey(activityId)).toBe(
      createHash('sha256').update(activityId).digest('hex'),
    );
    expect(await activityMixKey('')).toBe(createHash('sha256').update('').digest('hex'));
  });
});
