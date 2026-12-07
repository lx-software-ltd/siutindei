import { activityPagesPayload } from '@/lib/activities/activity-pages-payload';

export const dynamic = 'force-static';

/** Compact id-to-path table, so cards can link to a pre-rendered activity. */
export function GET() {
  return Response.json(activityPagesPayload());
}
