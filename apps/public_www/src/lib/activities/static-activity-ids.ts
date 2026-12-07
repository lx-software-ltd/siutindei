/**
 * Paths of activities the build pre-rendered, read once per page load from
 * `/activity-pages.json`. Until it arrives, or if it fails, cards keep the
 * `?id=` link, which works for every activity.
 */

export const STATIC_ACTIVITY_IDS_PATH = '/activity-pages.json';

const EMPTY: ReadonlyMap<string, string> = new Map();

let paths: ReadonlyMap<string, string> = EMPTY;
let request: Promise<ReadonlyMap<string, string>> | null = null;
const listeners = new Set<() => void>();

function asPathRecord(value: unknown): ReadonlyMap<string, string> {
  if (!value || typeof value !== 'object') {
    return EMPTY;
  }
  const entries = Object.entries(value).filter(
    (entry): entry is [string, string] => typeof entry[1] === 'string' && entry[1].startsWith('/'),
  );
  return entries.length > 0 ? new Map(entries) : EMPTY;
}

function load(): Promise<ReadonlyMap<string, string>> {
  if (request) {
    return request;
  }
  request = fetch(STATIC_ACTIVITY_IDS_PATH, { headers: { Accept: 'application/json' } })
    .then(async (response) => {
      if (!response.ok) {
        return EMPTY;
      }
      const payload = (await response.json()) as { paths?: unknown };
      return asPathRecord(payload.paths);
    })
    .catch(() => EMPTY)
    .then((loaded) => {
      paths = loaded;
      for (const listener of listeners) {
        listener();
      }
      return loaded;
    });
  return request;
}

export function subscribeStaticActivityPaths(listener: () => void): () => void {
  listeners.add(listener);
  if (typeof window !== 'undefined' && typeof fetch === 'function') {
    void load();
  }
  return () => {
    listeners.delete(listener);
  };
}

export function getStaticActivityPaths(): ReadonlyMap<string, string> {
  return paths;
}

export function getServerStaticActivityPaths(): ReadonlyMap<string, string> {
  return EMPTY;
}

export function loadStaticActivityPaths(): Promise<ReadonlyMap<string, string>> {
  return load();
}

export function resetStaticActivityPathsForTests(): void {
  paths = EMPTY;
  request = null;
  listeners.clear();
}
