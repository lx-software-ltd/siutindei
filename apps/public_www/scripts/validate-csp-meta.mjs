// Validates that every HTML file in the static export carries the CSP meta
// marker injected by inject-csp-meta.mjs. Runs after the inject step so that
// "build" never deploys partially protected HTML.

import { promises as fs } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { collectInlineScriptHashesFromHtml } from './csp-inline-script-hashes.mjs';
import {
  MAX_CSP_META_LENGTH,
  META_MARKER,
  OUT_DIR,
  ignoredMetaDirectives,
  walk,
} from './inject-csp-meta.mjs';

/**
 * @param {string} contents
 */
export function readCspMetaContent(contents) {
  const match = contents.match(
    /<meta\s+http-equiv="Content-Security-Policy"\s+content="([^"]*)"/i,
  );
  return match?.[1] ?? null;
}

/**
 * @param {string} dir
 */
export async function collectCspMetaProblems(dir) {
  const missing = [];
  const missingHashes = [];
  const oversized = [];
  const ignored = [];
  for await (const filePath of walk(dir)) {
    const contents = await fs.readFile(filePath, 'utf8');
    if (!contents.includes(META_MARKER)) {
      missing.push(filePath);
      continue;
    }
    const csp = readCspMetaContent(contents);
    if (csp && csp.length > MAX_CSP_META_LENGTH) {
      oversized.push(`${filePath} (${csp.length} bytes)`);
    }
    const metaIgnored = csp ? ignoredMetaDirectives(csp) : [];
    if (metaIgnored.length > 0) {
      ignored.push(`${filePath} (${metaIgnored.join(', ')})`);
    }
    const inlineHashes = collectInlineScriptHashesFromHtml(contents);
    const absent = inlineHashes.filter((hash) => !csp?.includes(hash));
    if (absent.length > 0) {
      missingHashes.push(filePath);
    }
  }
  return { missing, missingHashes, oversized, ignored };
}

/**
 * @param {{
 *   missing: string[],
 *   missingHashes: string[],
 *   oversized: string[],
 *   ignored: string[],
 * }} problems
 * @returns {string[]}
 */
export function cspMetaFailureLines(problems) {
  const lines = [];
  if (problems.missing.length > 0) {
    lines.push('csp:validate — HTML files without CSP meta:');
    for (const filePath of problems.missing) {
      lines.push(`- ${filePath}`);
    }
  }
  if (problems.oversized.length > 0) {
    lines.push(
      `csp:validate — CSP meta content longer than ${MAX_CSP_META_LENGTH} bytes:`,
    );
    for (const filePath of problems.oversized) {
      lines.push(`- ${filePath}`);
    }
  }
  if (problems.ignored.length > 0) {
    lines.push(
      'csp:validate — CSP meta includes a directive browsers ignore in a meta element:',
    );
    for (const filePath of problems.ignored) {
      lines.push(`- ${filePath}`);
    }
  }
  if (problems.missingHashes.length > 0) {
    lines.push(
      'csp:validate — HTML with inline scripts but no sha256- in CSP:',
    );
    for (const filePath of problems.missingHashes) {
      lines.push(`- ${filePath}`);
    }
  }
  return lines;
}

async function main() {
  const lines = cspMetaFailureLines(await collectCspMetaProblems(OUT_DIR));
  if (lines.length > 0) {
    for (const line of lines) {
      console.error(line);
    }
    process.exit(1);
  }
  console.log('csp:validate — all HTML files contain a CSP meta tag.');
}

function isMain() {
  const self = fileURLToPath(import.meta.url);
  const invoked = process.argv[1] ? path.resolve(process.argv[1]) : '';
  return self === invoked;
}

if (isMain()) {
  main().catch((error) => {
    console.error('csp:validate failed:', error);
    process.exit(1);
  });
}
