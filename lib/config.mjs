// lib/config.mjs — the config, loaded once and resolved.
//
// Everything the reads need, in one object: the tree, the pages, the archive roots, the path
// rules and the successor cues. A config is a stranger's declaration — nothing here knows the
// house, and every path the tool touches is a value in this file.

import fs from 'node:fs';
import path from 'node:path';

/** Read a file, or an empty string — a missing page is a reading, not a crash, and a folder where a
 *  page should be is not a page (the old read crashed with EISDIR and exit 1, which the exit table
 *  promises never happens). */
export const read = (p) => {
  try { return fs.statSync(p).isFile() ? fs.readFileSync(p, 'utf8') : ''; } catch { return ''; }
};

/** One line, squeezed and cut — the shape a report wants. */
export const clip = (s, n = 240) => {
  const t = String(s || '').replace(/\s+/g, ' ').trim();
  return t.length > n ? `${t.slice(0, n - 1)}…` : t;
};

/** The first line of a page that carries a needle — a declaration is found by what names it. */
export const lineOf = (text, needle) => {
  if (!needle) return '';
  const lines = String(text).split(/\r?\n/);
  const i = lines.findIndex((l) => l.includes(needle));
  return i < 0 ? '' : lines[i];
};

/**
 * Load and resolve a config file.
 *
 * `tree` is the code tree; `scan` and `retired.roots` are tree-relative; `pages` are relative to
 * the config file or absolute; `pathRoots` say how a token on the map resolves on disk
 * (`strip`: a prefix that names the root itself).
 */
export function loadConfig(configPath) {
  const CFG_PATH = path.resolve(configPath);
  const BASE = path.dirname(CFG_PATH);

  let cfg;
  try {
    cfg = JSON.parse(fs.readFileSync(CFG_PATH, 'utf8'));
  } catch (e) {
    throw new Error(`the config at ${CFG_PATH} could not be read — ${e.message}`);
  }
  if (!cfg.pages || typeof cfg.pages.map !== 'string' || typeof cfg.pages.log !== 'string') {
    throw new Error('the config names no `pages.map` and `pages.log` — the map is where tools are declared, and the log is where a settlement is recorded');
  }

  // A malformed-but-parseable config is a usage error, and the exit table says a usage error is a
  // sentence — not a TypeError from three files down.
  const isList = (v) => Array.isArray(v) && v.every((x) => typeof x === 'string');
  const expect = (ok, message) => { if (!ok) throw new Error(message); };
  expect(cfg.scan === undefined || isList(cfg.scan), '`scan` is a list of folders, e.g. ["tools"]');
  expect(cfg.code === undefined || isList(cfg.code), '`code` is a list of extensions, e.g. [".mjs"]');
  expect(cfg.pathRoots === undefined || Array.isArray(cfg.pathRoots), '`pathRoots` is a list of { prefix, base, strip } objects');
  expect(!cfg.retired || cfg.retired.roots === undefined || isList(cfg.retired.roots), '`retired.roots` is a list of folders');
  expect(!cfg.retired || cfg.retired.marks === undefined || isList(cfg.retired.marks), '`retired.marks` is a list of names');
  expect(cfg.vendor === undefined || isList(cfg.vendor), '`vendor` is a list of folder names');
  expect(cfg.successors === undefined || isList(cfg.successors), '`successors` is a list of cue patterns');
  expect(cfg.member === undefined || typeof cfg.member === 'string', '`member` is one pattern string');
  expect(!cfg.sweep || cfg.sweep.live === undefined || isList(cfg.sweep.live), '`sweep.live` is a list of paths');
  expect(!cfg.render || cfg.render.command === undefined || typeof cfg.render.command === 'string', '`render.command` is one command string');

  const TREE = path.isAbsolute(cfg.tree || '.') ? cfg.tree : path.resolve(BASE, cfg.tree || '.');
  const absBase = (p) => (path.isAbsolute(p) ? p : path.resolve(BASE, p));
  const absTree = (p) => (path.isAbsolute(p) ? p : path.resolve(TREE, p));

  const MAP_FILE = absBase(cfg.pages.map);
  const LOG_FILE = absBase(cfg.pages.log);
  for (const [label, p] of [['pages.map', MAP_FILE], ['pages.log', LOG_FILE]]) {
    if (fs.existsSync(p) && !fs.statSync(p).isFile()) {
      throw new Error(`${label} points at ${p}, which is a folder — a page is a file`);
    }
  }
  const RETIRED_ROOTS = (cfg.retired && cfg.retired.roots ? cfg.retired.roots : []).map(absTree);

  /** The archive is never live. A config that declares `retired.roots` and forgets the same name in
   *  `vendor` walked its own archive as a live tree — the one mistake the published example made, and
   *  it turned a `CURRENT` leg into `DANGLING` (found in review). So the root decides, not the list. */
  const isInArchive = (p) => RETIRED_ROOTS.some((r) => {
    const q = p.toLowerCase();
    const root = r.toLowerCase();
    return q === root || q.startsWith(`${root}\\`);
  });

  const SCAN = (cfg.scan || ['.']).map(absTree);
  const DEPTH = cfg.depth ?? 3;
  const CODE = new Set((cfg.code || ['.mjs']).map((e) => e.toLowerCase()));
  const ROOTS = cfg.pathRoots || [];

  const marks = ((cfg.retired && cfg.retired.marks) || ['_retired'])
    .map((m) => new RegExp(`[\\\\/]${m.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[\\\\/]`, 'i'));

  // `YYYY-MM-DD` is the declared shape of an archive folder's date; anything else is the user's.
  const dateShape = String((cfg.retired && cfg.retired.date) || 'YYYY-MM-DD')
    .replace('YYYY', '\\d{4}').replace('MM', '\\d{2}').replace('DD', '\\d{2}');

  return {
    cfg,
    CFG_PATH,
    BASE,
    TREE,
    absBase,
    absTree,
    MAP_FILE,
    LOG_FILE,
    RETIRED_ROOTS,
    isInArchive,
    SCAN,
    DEPTH,
    CODE,
    EXTS: [...CODE],
    ROOTS,
    MARKS: marks,
    DATE_RE: new RegExp(`^(?<stem>.+)-(?<date>${dateShape})$`),
    VENDOR: new RegExp(`^(${(cfg.vendor || []).join('|')})$`, 'i'),
    VERSIONY: /-\d+\.\d+(\.\d+)?(-|$)|-windows-|-x64|-portable/i,
    CUES: (cfg.successors || []).map((c) => new RegExp(`(?:${c})\\s+\`([^\`]+)\``, 'i')),
    MEMBER: cfg.member ? new RegExp(cfg.member, 'i') : null,
    SWEEP_LIVE: (cfg.sweep && Array.isArray(cfg.sweep.live) ? cfg.sweep.live : []),
  };
}
