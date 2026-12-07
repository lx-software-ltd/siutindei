import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

import {
  activityPathsFromPayload,
  organiserSlugsFromPayload,
  stickyActivityPaths,
} from './activity-path-table';
import type { ActivityPath } from './activity-paths';

export interface PreviousActivityPaths {
  readonly paths: ReadonlyMap<string, ActivityPath>;
  /** Activities in `paths` that were absent from the previous build's live table. */
  readonly retainedIds: ReadonlySet<string>;
  readonly orgSlugs: ReadonlyMap<string, string>;
}

/**
 * The path table the next build should keep. Production passes the digest.
 * A snapshot build reads `<snapshot>.activity-pages.json` beside that file.
 * A fixture build reads `fixtures/previous-activity-pages.json`, which is not
 * deployed.
 */
export function readPreviousActivityPaths(
  env: NodeJS.ProcessEnv = process.env,
): PreviousActivityPaths | undefined {
  for (const filePath of previousPathFiles(env)) {
    const loaded = readPathFile(filePath);
    if (loaded) {
      return loaded;
    }
  }
  return undefined;
}

function previousPathFiles(env: NodeJS.ProcessEnv): readonly string[] {
  const explicit = env.PUBLIC_WWW_PREVIOUS_ACTIVITY_PATHS?.trim();
  if (explicit) {
    return [explicit];
  }
  const snapshot = env.PUBLIC_WWW_CATALOGUE_SNAPSHOT_PATH?.trim();
  if (snapshot) {
    return [`${snapshot}.activity-pages.json`];
  }
  return [path.resolve(process.cwd(), 'fixtures/previous-activity-pages.json')];
}

function readPathFile(filePath: string): PreviousActivityPaths | undefined {
  if (!existsSync(filePath)) {
    return undefined;
  }
  try {
    const payload = JSON.parse(readFileSync(filePath, 'utf8')) as unknown;
    const live = activityPathsFromPayload(payload);
    const paths = stickyActivityPaths(payload);
    const retainedIds = new Set([...paths.keys()].filter((id) => !live.has(id)));
    return {
      paths,
      retainedIds,
      orgSlugs: organiserSlugsFromPayload(payload),
    };
  } catch {
    return undefined;
  }
}
