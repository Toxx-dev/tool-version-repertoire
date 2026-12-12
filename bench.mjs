#!/usr/bin/env node
// bench.mjs — the repertoire's gate: the instrument's claims, driven through the CLI.
//
//   node bench.mjs            all cases
//   node bench.mjs --house    ...plus a baseline config, when one sits beside this file (house.config.json)
//
// Three ways this bench is kept from passing on nothing:
//   1. every case spawns `repertoire.mjs <fixture>/config.json` — the file a stranger runs, never a
//      copy of its logic;
//   2. the last fixture is **built at run time** with a name nothing can be keyed to, so a report
//      that prints a table instead of reading a tree cannot pass;
//   3. two cases assert the **human lines**, not only the JSON — the sentence a reader actually gets.
//
// Exit 0 when every case held · 1 when any missed.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CLI = path.join(HERE, 'repertoire.mjs');
const baseName = (p) => String(p).split(/[\\/]/).filter(Boolean).pop() || '';

const CASES = [
  // ── the five plain states ─────────────────────────────────────────────────────────────────────
  {
    name: 'a leg with a successor reads CURRENT and names it',
    fixture: 'successor',
    want: { roster: 1, legs: 1, kinds: ['current'], endTail: 'runner.mjs', struck: 1, neg: 0, unanswered: 0, warn: '', measured: true, unlisted: 0 },
    text: ['CURRENT  old-runner', '→ tools\\runner.mjs'],
  },
  {
    name: 'a RETIRED-* file is struck, not invisible',
    fixture: 'retired-file',
    want: { roster: 1, legs: 1, kinds: ['retired'], instance: 'RETIRED-draft.mjs', neg: 0, warn: '', measured: true, unlisted: 0 },
    ask: [['tools\\RETIRED-draft.mjs', 'was retired']],
  },
  {
    name: 'a wholly table-shaped map warns, never reads as empty',
    fixture: 'table-map',
    want: { roster: 0, warn: 'table', legs: 1, neg: 0, measured: true },
  },
  {
    name: 'no struck instance reads unmeasured',
    fixture: 'unmeasured',
    want: { roster: 1, legs: 0, measured: false, neg: 0, warn: '' },
    text: ['legs      unmeasured'],
  },

  // ── the natural shape: the successor shares the leg's name ─────────────────────────────────────
  {
    name: 'a successor named after the tool itself still reads CURRENT',
    fixture: 'namesake',
    want: { legs: 1, kinds: ['current'], endTail: 'runner.mjs', struck: 1 },
  },

  // ── the branches the five plain states never ask about ─────────────────────────────────────────
  {
    name: 'a named successor that is not on disk reads DANGLING',
    fixture: 'dangling',
    want: { legs: 1, kinds: ['dangling'], endTail: 'missing.mjs', neg: 0 },
  },
  {
    name: 'a struck instance no line names is a gap, not a silence',
    fixture: 'gap',
    want: { legs: 1, declaredFalse: 1 },
  },
  {
    name: 'a hand-typed live path that is missing is counted, not smoothed',
    fixture: 'missing-live',
    want: { unanswered: 1 },
  },
  {
    name: 'the true-negative needs no product switch: no cues, no CURRENT',
    fixture: 'no-cues',
    want: { legs: 1, kinds: ['retired'] },
  },

  // ── the page shapes a warning can miss ─────────────────────────────────────────────────────────
  {
    name: 'bullets beside a table still warn about the table',
    fixture: 'partial-table',
    want: { roster: 1, warn: 'table' },
  },

  // ── the marks the config's own code list does not cover ────────────────────────────────────────
  {
    name: 'a declared mark outside `code` is struck, not dropped',
    fixture: 'noncode-mark',
    want: { legs: 1, measured: true, instance: 'RETIRED-room.vbs' },
  },
  {
    name: 'a folder renamed with the mark is struck too',
    fixture: 'marked-folder',
    want: { legs: 1, measured: true, instance: 'RETIRED-oldbatch' },
  },
  {
    name: 'a mark at the archive root is its own undated leg',
    fixture: 'archive-root',
    want: { legs: 2, measured: true },
  },

  // ── the two-legged rename ─────────────────────────────────────────────────────────────────────
  {
    name: 'a RETIRED-* file that names its successor reads CURRENT',
    fixture: 'rename-successor',
    want: { legs: 1, kinds: ['current'], endTail: 'current.mjs', struck: 1 },
  },

  // ── the boundaries the branch list above never touches ────────────────────────────────────────
  {
    name: 'a successor that names a folder reads DANGLING — a folder is not a tool',
    fixture: 'folder-end',
    want: { legs: 1, kinds: ['dangling'], endTail: 'bundle' },
  },
  {
    name: 'one bare name answering two files is ambiguous, and never resolved',
    fixture: 'two-names',
    want: { roster: 1, ambiguousCount: 1, unlisted: 0 },
    ask: [['runner', 'names 2 files']],
  },
  {
    name: 'a map page that is not on disk warns, never reads as an empty repo',
    fixture: 'no-map',
    want: { roster: 0, warn: 'missing', measured: false },
    text: ['pages.map points at MAP.md, which is not on disk'],
  },
  {
    name: 'a record that names the leg itself reads RETIRED — identity, never containment',
    fixture: 'self-reference',
    want: { legs: 1, kinds: ['retired'], endTail: 'RETIRED' },
  },
];

// ── the run-time tree: nothing to key a fake report to ─────────────────────────────────────────
function generatedCase() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'repertoire-bench-'));
  const stem = `b${randomUUID().slice(0, 8)}`;
  const cfg = {
    _readme: 'built at run time by the bench',
    tree: '.',
    pages: { map: 'MAP.md', log: 'LOG.md' },
    scan: ['tools'],
    depth: 3,
    code: ['.mjs'],
    pathRoots: [{ prefix: 'tools\\', base: 'tools', strip: true }],
    retired: { roots: ['tools/_retired'], date: 'YYYY-MM-DD', marks: ['_retired'] },
    vendor: ['node_modules'],                      // note: `_retired` is NOT listed — the root decides
    successors: ['replaced by'],
    member: '`([^`]+)`\'s (?:live |last )?(?:half|part) survives as\\s+`([^`]+)`',
  };
  const files = {
    'config.json': JSON.stringify(cfg, null, 2),
    'MAP.md': `# MAP\n\n## Tools\n\n- \`tools\\_retired\\${stem}-2026-06-01\\\` — struck 2026-06-01 and replaced by \`${stem}.mjs\`.\n- \`tools\\${stem}.mjs\` — the tool in force.\n`,
    'LOG.md': `# LOG\n\n## 2026-06-01 — Entry 1\n\n\`tools\\_retired\\${stem}-2026-06-01\\\` — replaced by \`${stem}.mjs\`.\n`,
    [`tools/${stem}.mjs`]: `export const name = '${stem}';\n`,
    [`tools/_retired/${stem}-2026-06-01/${stem}.mjs`]: `export const name = 'old-${stem}';\n`,
  };
  for (const [rel, content] of Object.entries(files)) {
    const full = path.join(root, rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, content, 'utf8');
  }
  return { root, stem, cfg: path.join(root, 'config.json') };
}

// ── the plumbing ───────────────────────────────────────────────────────────────────────────────
function run(cfgPath, extra = []) {
  const r = spawnSync(process.execPath, [CLI, cfgPath, ...extra], { encoding: 'utf8' });
  return { status: r.status, out: r.stdout || '', err: r.stderr || '' };
}

/** The verb the tool is named for is driven too — the report alone never asks a question. */
function ask(cfgPath, target) {
  const r = spawnSync(process.execPath, [CLI, 'ask', target, '--config', cfgPath], { encoding: 'utf8' });
  return { status: r.status, out: (r.stdout || '').trim(), err: r.stderr || '' };
}

function report(cfgPath) {
  const r = run(cfgPath, ['--report']);
  if (r.status !== 0) return { err: (r.err || '').trim() || `exit ${r.status}` };
  try {
    return { rep: JSON.parse(r.out) };
  } catch {
    return { err: `unparseable report: ${String(r.out).slice(0, 200)}` };
  }
}

function check(want, rep) {
  const bad = [];
  const eq = (k, got, w) => { if (got !== w) bad.push(`${k} ${JSON.stringify(got)} ≠ ${JSON.stringify(w)}`); };
  if ('roster' in want) eq('roster', rep.roster.length, want.roster);
  if ('legs' in want) eq('legs', rep.legs.length, want.legs);
  if ('kinds' in want) eq('kinds', rep.legs.map((l) => l.kind).join(','), want.kinds.join(','));
  if ('endTail' in want) eq('end', baseName(String(rep.legs[0]?.at || '')), want.endTail);
  if ('instance' in want) eq('instance', rep.legs[0]?.instance, want.instance);
  if ('declaredFalse' in want) eq('declared:false', rep.legs.filter((l) => !l.declared).length, want.declaredFalse);
  if ('struck' in want) eq('struck', rep.sweep.struck, want.struck);
  if ('neg' in want) eq('unwarned', rep.sweep.neg, want.neg);
  if ('unanswered' in want) eq('unanswered', rep.sweep.unanswered, want.unanswered);
  if ('warn' in want) eq('warn', String(rep.map.warn), want.warn);
  if ('measured' in want) eq('measured', !!rep.measured, want.measured);
  if ('unlisted' in want) eq('unlisted', rep.counts.unlisted, want.unlisted);
  if ('ambiguousCount' in want) eq('ambiguous', rep.counts.ambiguous, want.ambiguousCount);
  return bad;
}

let missed = 0;
const fail = (name, detail) => { missed += 1; console.log(`  ✗ ${name}\n      ${detail}`); };

console.log(`repertoire — the bench · ${CASES.length + 1 + (process.argv.includes('--house') ? 1 : 0)} cases through the CLI`);

for (const c of CASES) {
  const cfg = path.join(HERE, 'fixtures', c.fixture, 'config.json');
  const { rep, err } = report(cfg);
  if (err) { fail(c.name, err); continue; }
  const bad = check(c.want, rep);
  const text = run(cfg).out;
  for (const needle of c.text || []) if (!text.includes(needle)) bad.push(`text missing: ${JSON.stringify(needle)}`);
  for (const [target, needle] of c.ask || []) {
    const a = ask(cfg, target);
    if (a.status !== 0) bad.push(`ask ${target} exited ${a.status}`);
    if (!a.out.includes(needle)) bad.push(`ask ${target}: ${JSON.stringify(a.out)} lacks ${JSON.stringify(needle)}`);
  }
  if (bad.length) fail(c.name, bad.join('\n      '));
  else console.log(`  ✓ ${c.name}`);
}

// ── the generated tree ────────────────────────────────────────────────────────────────────────
{
  const g = generatedCase();
  try {
    const { rep, err } = report(g.cfg);
    const name = 'a tree built at run time reads the same way (nothing to key a fake to)';
    if (err) fail(name, err);
    else {
      const bad = check({ roster: 1, legs: 1, kinds: ['current'], endTail: `${g.stem}.mjs`, struck: 1, warn: '', measured: true }, rep);
      if (bad.length) fail(name, bad.join('\n      '));
      else console.log(`  ✓ ${name}`);
    }
  } finally {
    fs.rmSync(g.root, { recursive: true, force: true });
  }
}

// ── the baseline (opt-in: it moves with the tree, never with this repo) ───────────────────────
if (process.argv.includes('--house')) {
  const name = 'the baseline reading against its recorded numbers';
  const base = path.join(HERE, 'house.config.json');
  const { rep, err } = report(base);
  if (err) fail(name, err);
  else {
    const bad = check({
      roster: 166, legs: 6, struck: 6, neg: 0, unanswered: 0,
    }, rep);
    if (rep.counts.missing !== 0) bad.push(`missing ${rep.counts.missing} ≠ 0`);
    if (rep.counts.unlisted !== 436) bad.push(`unlisted ${rep.counts.unlisted} ≠ 436`);
    if (rep.counts.ambiguous !== 3) bad.push(`ambiguous ${rep.counts.ambiguous} ≠ 3`);
    if (bad.length) fail(name, `${bad.join('\n      ')}\n      (a baseline is a reading with a date — re-record it when the tree moves)`);
    else console.log(`  ✓ ${name}`);
  }
} else {
  console.log('  – the baseline: not run (--house)');
}

console.log(`bench: ${CASES.length + 1 + (process.argv.includes('--house') ? 1 : 0) - missed} held · ${missed} missed`);
process.exit(missed ? 1 : 0);
