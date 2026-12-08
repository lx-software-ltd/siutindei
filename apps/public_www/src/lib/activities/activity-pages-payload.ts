import { catalogueState } from './catalogue-snapshot';

export interface ActivityPagesFile {
  readonly orgs: readonly string[];
  readonly areas: readonly string[];
  readonly orgIds: Readonly<Record<string, number>>;
  readonly paths: Readonly<Record<string, readonly [number, number, string?]>>;
}

/**
 * Path table for the browser. Departed activities are left out: the digest
 * keeps those slugs, and this file is fetched on every page.
 * Pass false to include activities the build does not pre-render.
 */
export function activityPagesPayload(exportedOnly = true): ActivityPagesFile {
  const catalogue = catalogueState();
  const orgs: string[] = [];
  const areas: string[] = [];
  const orgIndex = new Map<string, number>();
  const areaIndex = new Map<string, number>();
  const orgIds: Record<string, number> = {};
  const paths: Record<string, [number, number] | [number, number, string]> = {};
  const entries = [...catalogue.paths.entries()]
    .filter(([id]) => !exportedOnly || catalogue.exportedIds.has(id))
    .sort(([left], [right]) => left.localeCompare(right));
  for (const [id, path] of entries) {
    let orgAt = orgIndex.get(path.orgSlug);
    if (orgAt === undefined) {
      orgAt = orgs.length;
      orgs.push(path.orgSlug);
      orgIndex.set(path.orgSlug, orgAt);
    }
    const listing = catalogue.byId.get(id);
    if (listing) {
      orgIds[listing.organization.id] = orgAt;
    }
    let areaAt = areaIndex.get(path.areaSlug);
    if (areaAt === undefined) {
      areaAt = areas.length;
      areas.push(path.areaSlug);
      areaIndex.set(path.areaSlug, areaAt);
    }
    paths[id] = path.activitySlug ? [orgAt, areaAt, path.activitySlug] : [orgAt, areaAt];
  }
  return { orgs, areas, orgIds, paths };
}
