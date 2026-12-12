#!/usr/bin/env node
// bench/mutate.mjs — the mutation bench: plant a defect in the source, run the gates, count what
// they see.
//
//   node bench/mutate.mjs
//
// A mutant that passes every gate is a blind spot, not a pass. Each row starts from a fresh copy of
// the repo, applies one defect that a rule exists to prevent, and runs the two gates a stranger
// runs: `check.mjs` and `bench.mjs`. Caught means at least one gate failed — which is the gate
// working. Missed means the defect survives every claim; that is a failing bench, not a passing one.
//
// Two shapes are not counted as misses, and each says so in its own row:
//   N/A    — the platform cannot show the difference (a separator that is already native there).
//   equiv  — no input can tell the mutant from the original; the row documents the boundary.
//
// Exit 0 when every mutant is caught (or N/A/equiv) · 1 when any is missed.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '..');
const GATES = ['check.mjs', 'bench.mjs'];
const COPY = [
  'repertoire.mjs', 'lib', 'fixtures', 'bench.mjs', 'check.mjs',
  'package.json', 'README.md', 'examples', 'repertoire.config.example.json',
];

const MUTATIONS = [
  {
    id: 'M1', file: 'lib/roster.mjs',
    find: 'if (isStruck(ctx, t)) continue;',
    replace: '',
    label: 'the roster stops skipping struck tokens',
    sees: 'retired-file (roster would count the struck name)',
  },
  {
    id: 'M2', file: 'lib/tree.mjs',
    find: 'if (/RETIRED-/i.test(e.name)) continue;',
    replace: '',
    label: 'a RETIRED-* file is walked as a live tool',
    sees: 'retired-file (unlisted would be 1)',
  },
  {
    id: 'M3', file: 'repertoire.mjs',
    find: ": tableRows > 0 ? 'table'",
    replace: ": false ? 'table'",
    label: 'the table warning is pinned off',
    sees: 'table-map (warn table)',
  },
  {
    id: 'M4', file: 'repertoire.mjs',
    find: '    measured: r.struck.length > 0,\n    counts: {',
    replace: '    measured: true,\n    counts: {',
    label: 'measured is pinned true',
    sees: 'unmeasured (measured false)',
  },
  {
    id: 'M5', file: 'lib/legs.mjs',
    find: 'if (leg.successor && isLive(ctx, leg.successor.path)) {',
    replace: 'if (false) {',
    label: 'a leg never reads a live successor',
    sees: 'successor (CURRENT)',
  },
  {
    id: 'M6', file: 'lib/tree.mjs',
    find: 'export const isLive = (ctx, p) => !!p && fs.existsSync(p) && safeIsFile(p) && !ctx.MARKS.some((re) => re.test(p));',
    replace: 'export const isLive = (ctx, p) => !!p && fs.existsSync(p) && !ctx.MARKS.some((re) => re.test(p));',
    label: 'a folder counts as the end of a leg',
    sees: 'folder-end (DANGLING)',
  },
  {
    id: 'M7', file: 'lib/legs.mjs',
    find: 'if (ownTails.includes(tail(m[1]))) continue;',
    replace: 'if (ownTails.some((t) => tail(m[1]).includes(t))) continue;',
    label: 'the successor test is containment, not identity',
    sees: 'namesake (CURRENT)',
  },
  {
    id: 'M8', file: 'lib/legs.mjs',
    find: 'if (ownTails.includes(tail(m[1]))) continue;',
    replace: 'if (false) continue;',
    label: 'a leg may name itself as its successor',
    sees: 'self-reference (RETIRED)',
  },
  {
    id: 'M9', file: 'lib/verdict.mjs',
    find: 'if (rows.length > 1 || rows.some((r) => r.ambiguous)) {',
    replace: 'if (rows.length > 1) {',
    label: 'one ambiguous row is resolved instead of reported',
    sees: 'two-names (ask names 2 files)',
  },
  {
    id: 'M10', file: 'lib/legs.mjs',
    find: 'if (!ctx.CODE.has(path.extname(name).toLowerCase()) && !lineOf(read(ctx.MAP_FILE), name)) return;',
    replace: 'if (!ctx.CODE.has(path.extname(name).toLowerCase())) return;',
    label: 'a mark outside code is dropped unless it is a file name',
    sees: 'noncode-mark (the map is the declaration)',
  },
  {
    id: 'M11', file: 'lib/tree.mjs',
    find: 'if (ctx.isInArchive(full)) continue;',
    replace: 'if (false) continue;',
    label: 'the archive is walked as live',
    sees: 'successor (unlisted would be 1)',
  },
  {
    id: 'M12', file: 'lib/verdict.mjs',
    find: "if (atTheEnd) return { kind: 'current', line: '', edge: atTheEnd };",
    replace: "if (false) return { kind: 'current', line: '', edge: atTheEnd };",
    label: 'a live tool answers as replaced instead of current',
    sees: 'successor (unanswered would be 1)',
  },
  {
    id: 'M13', file: 'lib/render.mjs',
    find: "if (verdict.kind === 'unknown') return notDeclared(target);",
    replace: "if (verdict.kind === 'unknown') return '';",
    label: 'an undeclared path is silent again',
    sees: 'check.mjs (the ghost ask)',
  },
  {
    id: 'M14', file: 'lib/tree.mjs',
    find: String.raw`return r && !r.startsWith('..') ? r.replace(/\//g, '\\') : p;`,
    replace: 'r',
    label: 'a relative path keeps the platform separator',
    sees: 'bench.mjs on POSIX (the screen shows /); win32 cannot see it',
    naOn: ['win32'],
  },
  {
    id: 'M15', file: 'lib/legs.mjs',
    find: "const neg = rows.filter((r) => r.side === 'struck' && !r.ok);",
    replace: 'const neg = [];',
    label: 'the false-negative count is forced empty',
    sees: 'nothing — the matcher warns every struck path by construction, so the count is 0 on every tree',
    equiv: true,
  },
  {
    id: 'M16', file: 'lib/verdict.mjs',
    find: '  if (from === `retired:${t}` || from.startsWith(`retired:${t}/`)) return true;\n  if (to === `tool:${t}` || to.endsWith(`/${t}`)) return true;\n  return !t.includes(\'/\') && nameOf(to) === t;',
    replace: '  return from.includes(t) || to.includes(t);',
    label: 'the edge matcher is back to substrings',
    sees: 'successor (ask t must speak; ask on the archive must name its leg)',
  },
];

const copyRepo = (dir) => {
  for (const item of COPY) fs.cpSync(path.join(REPO, item), path.join(dir, item), { recursive: true });
};

const runGate = (gate, cwd) => spawnSync(process.execPath, [gate], { cwd, encoding: 'utf8', timeout: 120000 }).status;

const rows = [];
for (const m of MUTATIONS) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'repertoire-mut-'));
  try {
    copyRepo(dir);
    const file = path.join(dir, m.file);
    const text = fs.readFileSync(file, 'utf8');
    const hits = text.split(m.find).length - 1;
    if (hits !== 1) {
      rows.push({ m, verdict: 'broken', detail: `anchor found ${hits} times in ${m.file}` });
      continue;
    }
    fs.writeFileSync(file, text.replace(m.find, m.replace), 'utf8');

    if (m.naOn && m.naOn.includes(process.platform)) {
      rows.push({ m, verdict: 'na', detail: `${process.platform} cannot show it` });
      continue;
    }
    if (m.equiv) {
      rows.push({ m, verdict: 'equiv', detail: 'the count is 0 on every tree by construction' });
      continue;
    }

    const statuses = GATES.map((g) => runGate(g, dir));
    const caught = statuses.some((s) => s !== 0);
    rows.push({
      m,
      verdict: caught ? 'caught' : 'missed',
      detail: GATES.map((g, i) => `${g.replace('.mjs', '')} ${statuses[i]}`).join(' · '),
    });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

const width = Math.max(...MUTATIONS.map((m) => m.id.length + 1 + m.label.length));
console.log(`repertoire — the mutation bench · ${MUTATIONS.length} mutations · platform ${process.platform}`);
for (const { m, verdict, detail } of rows) {
  const mark = verdict === 'caught' ? '✓ caught' : verdict === 'missed' ? '✗ MISSED' : verdict === 'na' ? '– N/A   ' : verdict === 'equiv' ? '– equiv ' : '! broken';
  console.log(`  ${mark} ${`${m.id} ${m.label}`.padEnd(width)}  ${detail}`);
  if (verdict === 'missed') console.log(`           expected to be seen by: ${m.sees}`);
  if (verdict === 'broken') console.log(`           ${m.file} — the anchor moved; the bench is reading a file that changed`);
}

const missed = rows.filter((r) => r.verdict === 'missed').length;
const broken = rows.filter((r) => r.verdict === 'broken').length;
const caught = rows.filter((r) => r.verdict === 'caught').length;
const na = rows.filter((r) => r.verdict === 'na').length;
const equiv = rows.filter((r) => r.verdict === 'equiv').length;
console.log(`mutation bench: ${caught} caught · ${missed} missed · ${na} N/A · ${equiv} equivalent${broken ? ` · ${broken} broken` : ''}`);
process.exit(missed || broken ? 1 : 0);
