import type { Metadata } from 'next';

import {
  StaticActivityPage,
  staticActivityMetadata,
} from '@/components/pages/static-activity-page';
import {
  activityPathFor,
  catalogueActivityParams,
  catalogueCategories,
  catalogueListingByPath,
} from '@/lib/activities/catalogue-snapshot';
import { resolveLocalePageContext } from '@/lib/locale-page';

interface ActivityRouteProps {
  params: Promise<{ locale: string; segment: string; area: string; activity: string }>;
}

export const dynamicParams = false;

export function generateStaticParams() {
  return catalogueActivityParams();
}

async function resolve(params: ActivityRouteProps['params']) {
  const { locale: localeParam, segment, area, activity } = await params;
  const context = await resolveLocalePageContext(Promise.resolve({ locale: localeParam }));
  const listing = catalogueListingByPath(segment, area, activity);
  const pathname = listing ? activityPathFor(listing.activity.id)?.pathname ?? null : null;
  return { ...context, listing, pathname };
}

export async function generateMetadata({ params }: ActivityRouteProps): Promise<Metadata> {
  const resolved = await resolve(params);
  return staticActivityMetadata({
    ...resolved,
    landingTypeIds: catalogueCategories().map((category) => category.typeId),
  });
}

export default async function StaticActivityRoute({ params }: ActivityRouteProps) {
  const resolved = await resolve(params);
  return (
    <StaticActivityPage
      {...resolved}
      landingTypeIds={catalogueCategories().map((category) => category.typeId)}
    />
  );
}
