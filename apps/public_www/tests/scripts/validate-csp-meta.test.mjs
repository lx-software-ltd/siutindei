import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import { hashInlineScriptBody } from '../../scripts/csp-inline-script-hashes.mjs';
import {
  MAX_CSP_META_LENGTH,
  META_MARKER,
} from '../../scripts/inject-csp-meta.mjs';
import {
  collectCspMetaProblems,
  cspMetaFailureLines,
} from '../../scripts/validate-csp-meta.mjs';

const SCRIPT_BODY = 'window.pageReady = true';

function page({ marker = true, policy, script = SCRIPT_BODY }) {
  const markerTag = marker ? META_MARKER : '';
  const meta =
    policy === undefined
      ? ''
      : `<meta http-equiv="Content-Security-Policy" content="${policy}">`;
  const scriptTag = script ? `<script>${script}</script>` : '';
  return `<!doctype html><html><head>${markerTag}${meta}</head><body>${scriptTag}</body></html>`;
}

describe('validate-csp-meta', () => {
  let root = '';

  afterEach(async () => {
    if (root) {
      await rm(root, { recursive: true, force: true });
      root = '';
    }
  });

  async function writePages(files) {
    root = await mkdtemp(path.join(tmpdir(), 'csp-meta-'));
    for (const [relativePath, contents] of Object.entries(files)) {
      const filePath = path.join(root, relativePath);
      await mkdir(path.dirname(filePath), { recursive: true });
      await writeFile(filePath, contents, 'utf8');
    }
    return root;
  }

  it('accepts a page whose policy includes its inline script hash', async () => {
    const hash = hashInlineScriptBody(SCRIPT_BODY);
    const dir = await writePages({
      'en/index.html': page({
        policy: `default-src 'self'; script-src 'self' ${hash}`,
      }),
    });

    await expect(collectCspMetaProblems(dir)).resolves.toEqual({
      missing: [],
      missingHashes: [],
      oversized: [],
      ignored: [],
    });
  });

  it('reports an ignored directive and a missing hash from the same page', async () => {
    const dir = await writePages({
      'index.html': page({
        policy: "default-src 'self'; Frame-Ancestors 'none';",
      }),
      'nested/bare.html': page({ marker: false, policy: "default-src 'self'" }),
    });
    const problems = await collectCspMetaProblems(dir);
    const indexPath = path.join(dir, 'index.html');
    const barePath = path.join(dir, 'nested/bare.html');

    expect(problems.ignored).toEqual([`${indexPath} (frame-ancestors)`]);
    expect(problems.missingHashes).toEqual([indexPath]);
    expect(problems.missing).toEqual([barePath]);

    const lines = cspMetaFailureLines(problems);
    expect(lines).toEqual(
      expect.arrayContaining([
        'csp:validate — HTML files without CSP meta:',
        `- ${barePath}`,
        'csp:validate — CSP meta includes a directive browsers ignore in a meta element:',
        `- ${indexPath} (frame-ancestors)`,
        'csp:validate — HTML with inline scripts but no sha256- in CSP:',
        `- ${indexPath}`,
      ]),
    );
    expect(lines[0]).toBe('csp:validate — HTML files without CSP meta:');
    expect(lines.at(-1)).toBe(`- ${indexPath}`);
  });

  it('reports an oversized policy together with other failures', async () => {
    const policy = `default-src 'self'; ${'a'.repeat(MAX_CSP_META_LENGTH)}`;
    const dir = await writePages({
      'huge.html': page({ policy, script: '' }),
    });
    const problems = await collectCspMetaProblems(dir);
    const filePath = path.join(dir, 'huge.html');

    expect(problems.oversized).toEqual([
      `${filePath} (${policy.length} bytes)`,
    ]);
    expect(cspMetaFailureLines(problems)[0]).toBe(
      `csp:validate — CSP meta content longer than ${MAX_CSP_META_LENGTH} bytes:`,
    );
  });

  it('prints nothing when every check passes', () => {
    expect(
      cspMetaFailureLines({
        missing: [],
        missingHashes: [],
        oversized: [],
        ignored: [],
      }),
    ).toEqual([]);
  });
});
