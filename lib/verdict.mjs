// lib/verdict.mjs — the stamp's precedence, unchanged.
//
// The order is the whole design: the end of a leg, then retired, then dangling, then replaced-by,
// then the member edge, then the map. Silence means current, and only current — the two silences
// (a live tool and a path nobody ever heard of) were indistinguishable once, and one of them is
// worthless (P0b chair, F3).

import path from 'node:path';

const bare = (s) => String(s || '').replace(/[`"'\\]/g, (c) => (c === '\\' ? '/' : '')).toLowerCase();
const tail = (s) => bare(s).split('/').filter(Boolean).pop() || '';

export function onMap(target, roster) {
  const t = bare(target);
  const tt = tail(target);
  if (!t || !Array.isArray(roster) || !roster.length) return null;
  const rel = (r) => bare(r.path);
  const joined = (p) => p === t || p.endsWith(`/${t}`) || t.endsWith(`/${p}`);
  let hits = roster.filter((r) => joined(rel(r)));
  if (!hits.length) hits = roster.filter((r) => tail(rel(r)) === tt);
  const uniq = new Map(hits.map((r) => [rel(r), r]));
  const rows = [...uniq.values()];
  if (rows.length > 1 || rows.some((r) => r.ambiguous)) {
    return { ambiguous: true, paths: rows.flatMap((r) => (r.ambiguous ? r.candidates || [r.path] : [r.path])) };
  }
  if (rows.length === 1) return { exists: !!rows[0].exists, path: rows[0].path };
  return null;
}

export function stamp(target, edgeList, roster = []) {
  const t = bare(target);
  const tt = tail(target);
  if (!t || !Array.isArray(edgeList)) return { kind: 'unknown', line: '', edge: null };
  const hits = edgeList.filter((e) => {
    const from = bare(e.from);
    const to = bare(e.to);
    return from.includes(t) || from.endsWith(tt) || to.includes(t) || to.endsWith(tt);
  });
  const atTheEnd = hits.find((e) => (e.label === 'current' || e.label === 'survives-as') && (bare(e.to).includes(t) || bare(e.to).endsWith(tt)));
  const retired = hits.find((e) => String(e.label).startsWith('retired-'));
  const dangling = hits.find((e) => e.label === 'dangling');
  const replacedBy = hits.find((e) => e.label === 'replaced-by');
  const member = hits.find((e) => e.label === 'survives-as');
  if (atTheEnd) return { kind: 'current', line: '', edge: atTheEnd };
  if (retired) {
    const why = clean(retired.why);
    const short = why.length > 140 ? `${why.slice(0, 139)}…` : why;
    // The folder's date is the archive date. When the record names a different retirement date,
    // say both with their labels rather than printing a contradiction (P0b chair, F10).
    const said = (why.match(/retired\s+(\d{4}-\d{2}-\d{2})/i) || [])[1];
    const when = said && retired.date && said !== retired.date
      ? `retired ${said} · archive dated ${retired.date}`
      : `retired ${retired.date || 'undated'}`;
    return { kind: 'retired', line: `⚠ ${String(target)} was ${when} — ${short || 'the record names no reason'}`, edge: retired };
  }
  if (dangling) {
    return { kind: 'superseded', line: `⚠ ${String(target)} points at ${String(dangling.to).replace(/^tool:/, '')}${dangling.date ? ` (${dangling.date})` : ''} — ${clean(dangling.why) || 'and that is not on disk'}`, edge: dangling };
  }
  if (replacedBy) {
    const to = String(replacedBy.to).replace(/^tool:/, '');
    return { kind: 'superseded', line: `⚠ ${String(target)} was replaced by ${path.basename(to)}${replacedBy.date ? ` (${replacedBy.date})` : ''} — the leg's end is ${path.basename(to)}`, edge: replacedBy };
  }
  if (member) {
    const to = String(member.to).replace(/^tool:/, '');
    return { kind: 'superseded', line: `⚠ ${String(target)} was struck with its batch${member.date ? ` (${member.date})` : ''} — this half lives on as ${path.basename(to)}`, edge: member };
  }
  const map = onMap(target, roster);
  if (map && map.ambiguous) {
    return { kind: 'ambiguous', line: `⚠ ${String(target)} names ${map.paths.length} files — ${map.paths.join(' · ')} — and the map does not say which`, edge: null };
  }
  if (map && map.exists) return { kind: 'current', line: '', edge: null };
  if (map && !map.exists) {
    return { kind: 'broken', line: `⚠ ${String(target)} is named on the map and is not on disk — the page and the machine disagree`, edge: null };
  }
  return { kind: 'unknown', line: '', edge: hits[0] };
}

export const clean = (s) => String(s || '')
  .replace(/\[\[([^\]]+)\]\]/g, '$1')
  .replace(/[`*]/g, '')
  .replace(/(^|[\s(])_([^_]{1,120})_(?=[\s.,;:)]|$)/g, '$1$2')
  .replace(/^[\s\-–—:]+/, '')
  .replace(/^([A-Za-z]:\\\S*|Tools\\\S*|\.dsh\\\S*)\s*[—–-]\s*/, '')
  .replace(/\s+/g, ' ')
  .trim();

/** The line for a path nothing declares. The old silence read as health for four files in five
 *  (P0b chair, F3) — so an unknown now says so, and only `current` is allowed to be quiet. */
export const notDeclared = (target) => `not declared — no page names \`${target}\` and no leg explains it`;
