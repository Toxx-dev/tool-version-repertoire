// lib/roster.mjs — the living half, derived from the map page.
//
// One bullet per tool, its path in backticks, then what it is. The page's shape is the contract:
// a heading carries the area, a bullet carries the declaration, and the sentence after the path
// is the description. Nothing is inferred from a page that does not say it.

import fs from 'node:fs';
import { read, clip } from './config.mjs';
import { where, isPathish, isStruck, resolveBare } from './tree.mjs';

export function deriveRoster(ctx, byName) {
  const text = read(ctx.MAP_FILE);
  const rows = [];
  let section = '';

  for (const line of text.split(/\r?\n/)) {
    const h = line.match(/^#{2,3}\s+(.*)$/);
    if (h) { section = h[1].trim(); continue; }
    if (!/^\s*[-*]\s+/.test(line)) continue;

    const found = [];
    for (const m of line.matchAll(/`([^`]+)`/g)) {
      const t = m[1].trim().split(/\s+/)[0];
      if (isStruck(ctx, t)) continue;
      if (isPathish(ctx, t)) { found.push({ token: t, reads: t }); continue; }
      const bare = resolveBare(ctx, t, byName);
      if (bare) found.push(bare);
    }
    if (!found.length) continue;

    const tokens = found.map((f) => f.token);
    const says = clip(line
      .replace(/^\s*[-*]\s+/, '')
      .replace(/`[^`]+`/g, (x) => (tokens.includes(x.slice(1, -1)) ? '' : x))
      .replace(/^[\s—–·:,]+/, ''), 240);

    for (const f of found) {
      const disk = f.ambiguous ? '' : where(ctx, f.reads);
      const exists = !f.ambiguous && fs.existsSync(disk);
      const kind = f.ambiguous ? 'ambiguous'
        : !exists ? 'missing'
          : (() => { try { return fs.statSync(disk).isDirectory() ? 'folder' : 'file'; } catch { return 'missing'; } })();
      rows.push({
        path: f.reads.replace(/\//g, '\\'),
        area: section,
        says: f.ambiguous ? `${says} — ⚠ ambiguous: ${f.candidates.join(' · ')}` : (says || '(no description on the line)'),
        exists,
        kind,
        ...(f.ambiguous ? { ambiguous: true, candidates: f.candidates } : {}),
      });
    }
  }
  const seen = new Map();
  for (const r of rows) if (!seen.has(r.path.toLowerCase())) seen.set(r.path.toLowerCase(), r);
  return [...seen.values()];
}

/** The roster's own tally — folders and files counted apart, because a page names both. */
export function rosterCounts(ctx, roster) {
  const by = (k) => roster.filter((r) => r.kind === k).length;
  return { named: roster.length, files: by('file'), folders: by('folder'), missing: by('missing'), ambiguous: by('ambiguous') };
}
