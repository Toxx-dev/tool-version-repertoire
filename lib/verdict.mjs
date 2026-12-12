// lib/verdict.mjs — the stamp's precedence, unchanged.
//
// The order is the whole design: the end of a leg, then retired, then dangling, then replaced-by,
// then the member edge, then the map. Silence means current, and only current — the two silences
// (a live tool and a path nobody ever heard of) were indistinguishable once, and one of them is
// worthless (found in review).

import { baseName } from './tree.mjs';

const bare = (s) => String(s || '').replace(/[`"'\\]/g, (c) => (c === '\\' ? '/' : '')).toLowerCase();
const tail = (s) => bare(s).split('/').filter(Boolean).pop() || '';
const nameOf = (s) => { const parts = String(s).split(/[\\/]/).filter(Boolean); return (parts.pop() || '').toLowerCase(); };

/** An edge matches a target by **whole name**, never by substring. A fragment of a live path is not
 *  the path: `t`, `tools` and `mjs` declare nothing, and the old substring test stamped every one of
 *  them `current` — silence for things that were never declared. */
const edgeMatches = (e, t) => {
  const from = bare(e.from);
  const to = bare(e.to);
  if (from === `retired:${t}` || from.startsWith(`retired:${t}/`)) return true;
  if (to === `tool:${t}` || to.endsWith(`/${t}`)) return true;
  return !t.includes('/') && nameOf(to) === t;
};

/** The end of a leg is tested on the edge's `to` only — an instance edge matches by its own name
 *  and still ends at a live tool, so testing the whole edge here silenced a struck path's own ask. */
const endsAt = (e, t) => {
  const to = bare(e.to);
  return to === `tool:${t}` || to.endsWith(`/${t}`) || (!t.includes('/') && nameOf(to) === t);
};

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
  if (!t || !Array.isArray(edgeList)) return { kind: 'unknown', line: '', edge: null };
  const hits = edgeList.filter((e) => edgeMatches(e, t));
  const atTheEnd = hits.find((e) => (e.label === 'current' || e.label === 'survives-as') && endsAt(e, t));
  const retired = hits.find((e) => String(e.label).startsWith('retired-'));
  const dangling = hits.find((e) => e.label === 'dangling');
  const replacedBy = hits.find((e) => e.label === 'replaced-by');
  const member = hits.find((e) => e.label === 'survives-as');
  if (atTheEnd) return { kind: 'current', line: '', edge: atTheEnd };
  if (retired) {
    const why = clean(retired.why);
    const short = why.length > 140 ? `${why.slice(0, 139)}…` : why;
    // The folder's date is the archive date. When the record names a different retirement date,
    // say both with their labels rather than printing a contradiction (found in review).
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
    return { kind: 'superseded', line: `⚠ ${String(target)} was replaced by ${baseName(to)}${replacedBy.date ? ` (${replacedBy.date})` : ''} — the leg's end is ${baseName(to)}`, edge: replacedBy };
  }
  if (member) {
    const to = String(member.to).replace(/^tool:/, '');
    return { kind: 'superseded', line: `⚠ ${String(target)} was struck with its batch${member.date ? ` (${member.date})` : ''} — this half lives on as ${baseName(to)}`, edge: member };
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
  .replace(/^([A-Za-z]:\\\S*|(?:[\w.-]+\\)+\S*)\s*[—–-]\s*/, '')
  .replace(/\s+/g, ' ')
  .trim();

/** The line for a path nothing declares. The old silence read as health for four files in five
 *  (found in review) — so an unknown now says so, and only `current` is allowed to be quiet. */
export const notDeclared = (target) => `not declared — no page names \`${target}\` and no leg explains it`;
