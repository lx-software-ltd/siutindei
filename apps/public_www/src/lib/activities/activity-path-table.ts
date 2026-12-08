import { isKindPageSlug, pathFor, type ActivityPath } from './activity-paths';

interface PathTable {
  readonly kinds?: unknown;
  readonly orgs?: unknown;
  readonly areas?: unknown;
  readonly orgIds?: unknown;
  readonly retainedOrgIds?: unknown;
  readonly paths?: unknown;
  readonly retained?: unknown;
  readonly activityPages?: unknown;
}

function asPathTable(payload: unknown): PathTable | null {
  if (!payload || typeof payload !== 'object') {
    return null;
  }
  const record = payload as PathTable;
  if (record.activityPages && typeof record.activityPages === 'object') {
    return asPathTable(record.activityPages);
  }
  return record;
}

function stringList(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.filter((item): item is string => typeof item === 'string');
}

function pathFromString(pathname: string): ActivityPath | null {
  const bits = pathname.split('/').filter(Boolean);
  if (bits.length === 3 && isKindPageSlug(bits[0])) {
    return {
      kindSlug: bits[0],
      orgSlug: '',
      areaSlug: bits[1],
      activitySlug: bits[2],
      pathname,
    };
  }
  if ((bits.length === 2 || bits.length === 3) && !isKindPageSlug(bits[0])) {
    return {
      kindSlug: 'classes',
      orgSlug: bits[0],
      areaSlug: bits[1],
      activitySlug: bits[2] ?? '',
      pathname,
    };
  }
  return null;
}

/** Expand `activity-pages.json`. Old kind tables are read and not reused as slugs. */
export function activityPathsFromPayload(payload: unknown): ReadonlyMap<string, ActivityPath> {
  const record = asPathTable(payload);
  const raw = record?.paths;
  if (!record || !raw || typeof raw !== 'object') {
    return new Map();
  }
  const orgs = stringList(record.orgs);
  const kinds = stringList(record.kinds);
  const areas = stringList(record.areas);
  const paths = new Map<string, ActivityPath>();
  for (const [id, value] of Object.entries(raw)) {
    const path = pathFromEncoded(value, orgs, kinds, areas);
    if (path) {
      paths.set(id, path);
    }
  }
  return paths;
}

function pathFromEncoded(
  value: unknown,
  orgs: readonly string[],
  kinds: readonly string[],
  areas: readonly string[],
): ActivityPath | null {
  if (typeof value === 'string' && value.startsWith('/')) {
    return pathFromString(value);
  }
  if (!Array.isArray(value) || typeof value[1] !== 'number') {
    return null;
  }
  const area = areas[value[1]];
  if (!area || typeof value[0] !== 'number') {
    return null;
  }
  if (orgs.length > 0 && (value.length === 2 || value.length === 3)) {
    const org = orgs[value[0]];
    const activitySlug = value.length === 3 && typeof value[2] === 'string' ? value[2] : '';
    if (!org) {
      return null;
    }
    return pathFor('classes', org, area, activitySlug);
  }
  if (value.length === 3 && typeof value[2] === 'string') {
    const kind = kinds[value[0]];
    if (!kind || !isKindPageSlug(kind)) {
      return null;
    }
    return {
      kindSlug: kind,
      orgSlug: '',
      areaSlug: area,
      activitySlug: value[2],
      pathname: `/${kind}/${area}/${value[2]}`,
    };
  }
  return null;
}

/** Organiser id to slug, including organisers that have left the catalogue. */
export function organiserSlugsFromPayload(payload: unknown): ReadonlyMap<string, string> {
  const record = asPathTable(payload);
  const orgs = stringList(record?.orgs);
  const raw = record?.orgIds;
  const slugs = new Map<string, string>();
  if (raw && typeof raw === 'object') {
    for (const [id, index] of Object.entries(raw)) {
      if (typeof index === 'number' && orgs[index]) {
        slugs.set(id, orgs[index]);
      }
    }
  }
  const retained = record?.retainedOrgIds;
  if (retained && typeof retained === 'object') {
    for (const [id, slug] of Object.entries(retained)) {
      if (typeof slug === 'string' && slug && !slugs.has(id)) {
        slugs.set(id, slug);
      }
    }
  }
  return slugs;
}

/** Current pages plus activities that were absent, so a return keeps its slug. */
export function stickyActivityPaths(payload: unknown): ReadonlyMap<string, ActivityPath> {
  const paths = new Map(activityPathsFromPayload(payload));
  const retained = asPathTable(payload)?.retained;
  if (!retained || typeof retained !== 'object') {
    return paths;
  }
  for (const [id, value] of Object.entries(retained)) {
    if (paths.has(id) || typeof value !== 'string') {
      continue;
    }
    const path = pathFromString(value);
    if (path?.orgSlug) {
      paths.set(id, path);
    }
  }
  return paths;
}
