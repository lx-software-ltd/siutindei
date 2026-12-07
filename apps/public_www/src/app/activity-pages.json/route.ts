import { activityPagesPayload } from '@/lib/activities/catalogue-snapshot';

export const dynamic = 'force-static';

/** Compact id-to-path table, so cards can link to a pre-rendered activity. */
export function GET() {
  return Response.json(activityPagesPayload());
}
