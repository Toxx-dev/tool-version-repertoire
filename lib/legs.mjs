// lib/legs.mjs — the struck half, derived from the archive, the map and the log.
//
// A leg is one retired instance and the end it reaches: a live tool on disk, or RETIRED. Three
// rules keep a mark a mark rather than a word (P0b chair, F6/F7): a mark inside a dated instance
// belongs to that instance; a mark counts when the config calls its extension code **or** the map
// names it; and a mark at the archive root, or in an undated folder, is its own undated leg.

import fs from 'node:fs';
import path from 'node:path';
import { read, clip, lineOf } from './config.mjs';
import { isLive, resolveLiveTool, where } from './tree.mjs';
import { stamp } from './verdict.mjs';

export function struckInstances(ctx) {
  const out = [];
  for (const root of ctx.RETIRED_ROOTS) {
    let ents;
    try { ents = fs.readdirSync(root, { withFileTypes: true }); } catch { continue; }
    for (const e of ents) {
      if (!e.isDirectory()) continue;
      const m = e.name.match(ctx.DATE_RE);
      if (!m) continue;
      out.push({ folder: e.name, stem: m.groups.stem, date: m.groups.date, path: path.join(root, e.name) });
    }
  }

  const dated = out.map((i) => i.path.toLowerCase());
  const insideDated = (p) => {
    const q = p.toLowerCase();
    return dated.some((d) => q === d || q.startsWith(`${d}\\`));
  };
  const markFile = (full, name) => {
    if (insideDated(full)) return;
    if (!ctx.CODE.has(path.extname(name).toLowerCase()) && !lineOf(read(ctx.MAP_FILE), name)) return;
    out.push({ folder: name, stem: name.replace(/^RETIRED-/i, ''), date: '', path: full, file: true });
  };
  const walkStruck = (dir, depth) => {
    let ents;
    try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of ents) {
      const full = path.join(dir, e.name);
      const marked = /^RETIRED-/i.test(e.name);
      if (e.isDirectory()) {
        if (insideDated(full)) continue;
        if (marked) {
          out.push({ folder: e.name, stem: e.name.replace(/^RETIRED-/i, ''), date: '', path: full, dir: true });
          continue;                                   // the folder is the leg; its contents struck with it
        }
        if (ctx.RETIRED_ROOTS.some((r) => full.toLowerCase() === r.toLowerCase())) {
          if (depth < ctx.DEPTH) walkStruck(full, depth + 1);
          continue;
        }
        if (ctx.VENDOR.test(e.name) || ctx.VERSIONY.test(e.name)) continue;
        if (depth < ctx.DEPTH) walkStruck(full, depth + 1);
        continue;
      }
      if (marked) markFile(full, e.name);
    }
  };
  for (const root of ctx.SCAN) walkStruck(root, 0);

  return out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

/** A cue captures a command line as often as a name: `runner.mjs --json` is `runner.mjs`. */
const firstToken = (s) => String(s || '').trim().split(/\s+/)[0].replace(/[`'"]/g, '');

/** A successor is rejected only when it *is* the leg — identity, never containment. `lane` → `lane.mjs`
 *  is the natural shape, and the substring test was eating it along with the self-reference it meant
 *  to exclude (P0b chair, F1). */
export function successorIn(ctx, text, ownNames) {
  const norm = (s) => String(s || '').replace(/\\/g, '/').replace(/[`]/g, '').toLowerCase();
  const tail = (s) => norm(s).split('/').filter(Boolean).pop() || '';
  const ownTails = ownNames.map(tail);
  for (const re of ctx.CUES) {
    const m = String(text || '').match(re);
    if (!m || !m[1]) continue;
    if (ownTails.includes(tail(m[1]))) continue;
    return m[1];
  }
  return '';
}

/** The sentence a reader wants: the one around the struck instance's name, cut clean.
 *  With no sentence boundary before the needle, start at the needle — a numbered Log heading or a
 *  bullet whose subject is another tool must not be dragged in (P0b chair, F10). */
function sentenceWith(text, needle) {
  if (!needle) return '';
  for (const line of String(text).split(/\r?\n/)) {
    const i = line.indexOf(needle);
    if (i < 0) continue;
    const back = Math.max(line.lastIndexOf('. ', i), line.lastIndexOf('! ', i), line.lastIndexOf('? ', i));
    const start = back >= 0 ? back + 2 : (i > 60 ? i : 0);
    const stops = ['. ', '! ', '? '].map((s) => line.indexOf(s, i + needle.length)).filter((n) => n > 0);
    const end = stops.length ? Math.min(...stops) + 1 : line.length;
    return line.slice(start, end).trim()
      .replace(/^[*(\[]+|^[-–—]\s+/, '')
      .replace(/^[①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳]+\s*/, '')
      .replace(/\*\*/g, '')
      .trim();
  }
  return '';
}

export function deriveLegs(ctx, byName, struckList = struckInstances(ctx)) {
  const map = read(ctx.MAP_FILE);
  const log = read(ctx.LOG_FILE);
  const legs = [];
  for (const inst of struckList) {
    const mapLine = lineOf(map, inst.folder);
    const logLine = lineOf(log, inst.folder);
    const own = [inst.folder, inst.stem];
    const member = (mapLine.match(ctx.MEMBER) || logLine.match(ctx.MEMBER) || null);
    const succName = member ? '' : firstToken(successorIn(ctx, mapLine, own) || successorIn(ctx, logLine, own));
    const succPath = succName ? resolveLiveTool(ctx, succName, byName) : '';
    const reason = clip(sentenceWith(mapLine || logLine, inst.folder), 240);
    legs.push({
      stem: inst.stem,
      instance: inst.folder,
      retiredOn: inst.date,
      instancePath: inst.path,
      reason,
      declared: !!reason,
      entry: (logLine.match(/Entry (\d+)/) || [])[1] || '',
      successor: succPath ? { name: succName, path: succPath } : succName ? { name: succName, path: '', missing: true } : null,
      survivor: member ? { from: member[1], name: member[2], path: resolveLiveTool(ctx, member[2], byName) } : null,
    });
  }
  return legs;
}

/** A leg ends exactly once — at a tool on disk, or at RETIRED. */
export function ends(ctx, legs, extra = []) {
  return [...legs, ...extra].map((leg) => {
    if (leg.successor && isLive(ctx, leg.successor.path)) {
      return { leg, kind: 'current', at: leg.successor.path, why: 'the record names this as the live half, and the disk agrees' };
    }
    if (leg.successor) {
      const why = leg.successor.path
        ? 'the record names a successor that exists and is not a file — a folder is not a tool'
        : 'the record names a successor that is not on disk';
      return { leg, kind: 'dangling', at: leg.successor.name, why };
    }
    return { leg, kind: 'retired', at: 'RETIRED', why: `struck ${leg.retiredOn || 'undated'}, no successor named in the record` };
  });
}

export function edges(resolved) {
  const out = [];
  for (const { leg, kind, at, why } of resolved) {
    out.push({
      from: `retired:${leg.instance}`,
      to: kind === 'retired' ? 'RETIRED' : `tool:${at}`,
      label: kind === 'current' ? 'current' : kind === 'dangling' ? 'dangling' : `retired-${leg.retiredOn}`,
      date: leg.retiredOn,
      why: kind === 'current' ? why : (leg.reason || `struck ${leg.retiredOn || 'undated'} — no line in the map or the log names it (a gap, not a fault to hide)`),
    });
    if (kind === 'current') {
      out.push({ from: `retired:${leg.instance}`, to: `tool:${at}`, label: 'replaced-by', date: leg.retiredOn, why: `the record names ${leg.successor.name} as the live half` });
    }
    if (leg.survivor && leg.survivor.path) {
      out.push({ from: `retired:${leg.instance}/${leg.survivor.from}`, to: `tool:${leg.survivor.path}`, label: 'survives-as', date: leg.retiredOn, why: `${leg.survivor.from} outlived the batch — the record names ${leg.survivor.name} as its live half` });
    }
  }
  return out;
}

// ── THE SWEEP — every struck path must warn, every live path must read current ─────────────────────
export function sweep(ctx, legs, edgeList, roster) {
  // Every struck instance the tree yielded is put to the matcher a reader would get — not only the
  // ones whose edge happens to be labelled retired. Before this, `neg` was 0 by construction on any
  // tree, and the paths most worth asking (replaced by a successor, or whose successor vanished) were
  // never asked at all (P0b chair, F4).
  const struck = legs.map((r) => ({ target: r.leg.instance, because: 'struck' }));
  const fromGraph = edgeList.filter((e) => e.label === 'current' || e.label === 'survives-as')
    .map((e) => ({ target: e.to.replace(/^tool:/, ''), because: 'the end of a leg' }));
  const hand = ctx.SWEEP_LIVE.map((p) => ({ target: where(ctx, p), because: 'a live tool a boot reaches for' }));
  const live = [...fromGraph, ...hand];
  const rows = [];
  for (const s of struck) {
    const v = stamp(s.target, edgeList, roster);
    rows.push({ side: 'struck', target: s.target, kind: v.kind, line: v.line, ok: !!v.line });
  }
  for (const l of live) {
    const v = stamp(l.target, edgeList, roster);
    rows.push({ side: 'live', target: l.target, kind: v.kind, line: v.line, ok: v.kind === 'current' });
  }
  const neg = rows.filter((r) => r.side === 'struck' && !r.ok);
  const unanswered = rows.filter((r) => r.side === 'live' && !r.ok);
  return { struck, live, rows, neg, unanswered };
}
