// lib/tree.mjs — the path rules, and what the disk answers.
//
// Two questions live here: where a token on a page actually is (`where`), and which files on disk
// are live (`liveOnDisk`). Everything else in the tool reads through them.

import fs from 'node:fs';
import path from 'node:path';

/** A token is written the way the page writes it — and a page is written on whatever machine keeps
 *  it. So a token becomes a path through this: both separators are read as separators, and the
 *  result is native. `path.join` on POSIX treats a backslash as a letter, which is the bug the
 *  POSIX leg found twice. */
const native = (s) => String(s).replace(/[\\/]/g, path.sep);

/** Where a token on the map actually lives. `strip` is for a prefix that names the root itself. */
export function where(ctx, token) {
  const t = String(token).replace(/\//g, '\\');
  for (const r of ctx.ROOTS) {
    if (!t.toLowerCase().startsWith(String(r.prefix).toLowerCase())) continue;
    const rest = r.strip ? t.slice(String(r.prefix).length) : t;
    return path.join(ctx.absTree(r.base), native(rest));
  }
  if (/^[A-Za-z]:\\/.test(t) || t.startsWith('\\\\')) return native(t);
  return path.join(ctx.TREE, native(t));
}

/** A token counts as a path when it starts with a declared root, or when it is absolute and sits
 *  inside the declared tree — a folder outside the tree is a place the map mentions, not a tool. */
export const isPathish = (ctx, t) => ctx.ROOTS.some((r) => t.toLowerCase().startsWith(String(r.prefix).toLowerCase()))
  || ((/^[A-Za-z]:\\/.test(t)) && t.toLowerCase().startsWith(`${ctx.TREE.toLowerCase()}\\`) && t.length > ctx.TREE.length + 1);

/** A name from a path or a map token, whichever separators it carries. `path.basename` treats a
 *  backslash as a letter on POSIX — and a map token is written the way the page writes it — so the
 *  split is by hand and both ways. This was the first thing the POSIX leg of the gate caught. */
export const baseName = (p) => String(p).split(/[\\/]/).filter(Boolean).pop() || '';

/** Struck by the archive's mark, or by a `RETIRED-` name. A rename is a retirement too. */
export const isStruck = (ctx, p) => ctx.MARKS.some((re) => re.test(p)) || /^RETIRED-/i.test(baseName(p));

/** A config that names no `retired.roots` has an archive with no home — the walk still runs. */
export function liveOnDisk(ctx) {
  const out = [];
  const walk = (dir, depth) => {
    let ents;
    try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of ents) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) {
        if (/^RETIRED-/i.test(e.name)) continue;        // struck by its name — the struck half carries it
        if (ctx.isInArchive(full)) continue;            // the archive is never live, whatever `vendor` says
        if (ctx.VENDOR.test(e.name) || ctx.VERSIONY.test(e.name)) continue;
        if (depth < ctx.DEPTH) walk(full, depth + 1);
        continue;
      }
      if (!ctx.CODE.has(path.extname(e.name).toLowerCase())) continue;
      if (/RETIRED-/i.test(e.name)) continue;
      if (ctx.VERSIONY.test(e.name)) continue;
      out.push(full);
    }
  };
  for (const root of ctx.SCAN) walk(root, 0);
  return out;
}

export function indexByName(onDisk) {
  const m = new Map();
  for (const f of onDisk) {
    const k = baseName(f).toLowerCase();
    if (!m.has(k)) m.set(k, []);
    m.get(k).push(f);
  }
  return m;
}

const NAMEISH = /^[A-Za-z0-9_.-]+$/;

/** A bare name resolves against the disk, never by guessing — two files answering one name is
 *  recorded as ambiguous, and a name landing on nothing is not recorded at all. */
export function resolveBare(ctx, t, byName) {
  if (!NAMEISH.test(t)) return null;
  const hasExt = ctx.EXTS.includes(path.extname(t).toLowerCase());
  let hits = byName.get(t.toLowerCase()) || [];
  if (!hits.length && !hasExt) {
    for (const e of ctx.EXTS) hits = hits.concat(byName.get(t.toLowerCase() + e) || []);
  }
  if (!hits.length) return null;
  const rel = hits.map((f) => {
    const r = path.relative(ctx.TREE, f);
    return r.startsWith('..') ? f : r.replace(/\//g, '\\');
  });
  if (rel.length > 1) return { token: t, reads: t, ambiguous: true, candidates: rel };
  return { token: t, reads: rel[0] };
}

/** The live half a record names: a path, or a bare name that lands on exactly one file. */
export function resolveLiveTool(ctx, name, byName) {
  const n = String(name).replace(/[`]/g, '').trim();
  const direct = where(ctx, n);
  if (fs.existsSync(direct)) return direct;
  if (n.includes('\\') || n.includes('/')) {
    const abs = ctx.absTree(native(n));
    if (fs.existsSync(abs)) return abs;
  }
  const hits = byName.get(baseName(n).toLowerCase()) || [];
  if (hits.length === 1) return hits[0];
  return '';
}

export const safeIsFile = (p) => { try { return fs.statSync(p).isFile(); } catch { return false; } };

/** A leg ends at a *file* on disk — a folder is not a tool, and reading one as the end of a leg put
 *  a directory in the live count (found in review). */
export const isLive = (ctx, p) => !!p && fs.existsSync(p) && safeIsFile(p) && !ctx.MARKS.some((re) => re.test(p));

/** A path the way a reader wants it: relative to the tree it is reading, never an absolute. */
export const relOr = (ctx, p) => {
  const r = path.relative(ctx.TREE, p);
  return r && !r.startsWith('..') ? r.replace(/\//g, '\\') : p;
};
