import { activityPathnames } from '@/lib/activities/catalogue-snapshot';

export const dynamic = 'force-static';

/** Id to pathname for each pre-rendered activity, so cards can link to it. */
export function GET() {
  return Response.json({ paths: activityPathnames() });
}
