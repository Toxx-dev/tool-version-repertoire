#!/usr/bin/env node
// repertoire.mjs — where does this path sit on its leg, and what replaced it?
//
//   repertoire ask <path|name>        one line; silence means current
//   repertoire roster [--json]        every declaration the map page holds, and whether the disk agrees
//   repertoire legs [--json]          every struck instance, the end it reaches, and the gaps
//   repertoire glance [--png [file]]  the legs as a picture (the SVG needs no renderer)
//   repertoire [config]               the readings together
//
// Read-only. It writes nothing but the `--png` file you ask for.
//
// The one rule the CLI keeps: **silence means current, and only current.** Every other state —
// retired, replaced, dangling, ambiguous, named-and-missing, and a path nothing declares — gets a
// line, because a silent unknown reads as health.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { loadConfig, read } from './lib/config.mjs';
import { liveOnDisk, indexByName, where, relOr, resolveBare } from './lib/tree.mjs';
import { deriveRoster, rosterCounts } from './lib/roster.mjs';
import { struckInstances, deriveLegs, ends, edges, sweep } from './lib/legs.mjs';
import { stamp, clean } from './lib/verdict.mjs';
import { screen, askLine, glanceSvg } from './lib/render.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const COMMANDS = new Set(['ask', 'roster', 'legs', 'glance']);

// The exit table is a promise: a reading exits 0 or 2, never 1, and never with a stack trace. Any
// exception that escapes is a usage-shaped fault, so it leaves as one sentence.
process.on('uncaughtException', (e) => {
  console.error(`repertoire: ${e && e.message ? e.message : e}`);
  process.exit(2);
});

const USAGE = `repertoire — where does this path sit on its leg, and what replaced it?

usage:
  repertoire ask <path|name>        one line; silence means current
  repertoire roster [--json]        every declaration the map page holds
  repertoire legs [--json]          every struck instance, its end, and the gaps
  repertoire glance [--png [file]]  the legs as a picture (the SVG needs no renderer)
  repertoire [config]               the readings together

options:
  --config <path>   the config file (default: ./repertoire.config.json)
  --json            roster or legs, as JSON
  --report          the machine report (the bench reads this)
  --help · --version

exit: 0 a report (silence is a report) · 2 a usage error, as a sentence`;

function die(msg, code = 2) {
  console.error(`repertoire: ${msg}`);
  process.exit(code);
}

// ── the arguments ────────────────────────────────────────────────────────────────────────────────
let cmd = null;
let target = null;
let configPath = null;
let json = false;
let report = false;
let png = null;
let wantHelp = false;
let wantVersion = false;

const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i += 1) {
  const a = argv[i];
  if (a === '--help' || a === '-h') wantHelp = true;
  else if (a === '--version' || a === '-v') wantVersion = true;
  else if (a === '--json') json = true;
  else if (a === '--report') report = true;
  else if (a === '--png') { png = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : ''; }
  else if (a === '--config') { configPath = argv[++i]; if (!configPath) die('--config wants a path'); }
  else if (a.startsWith('--config=')) configPath = a.slice('--config='.length);
  else if (a.startsWith('-')) die(`unknown option \`${a}\` — try --help`);
  else if (!cmd && COMMANDS.has(a)) cmd = a;
  else if (!cmd) configPath = configPath || a;      // the bare form: `<config>` is the old shape, kept
  else if (!target) target = a;
  else die(`more than one target — \`${a}\` is extra`);
}

if (wantHelp) { console.log(USAGE); process.exit(0); }

if (wantVersion) {
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(HERE, 'package.json'), 'utf8'));
    console.log(pkg.version);
  } catch {
    console.log('unknown — package.json could not be read beside the CLI');
  }
  process.exit(0);
}

if (json && cmd !== 'roster' && cmd !== 'legs') die('--json belongs to `roster` or `legs` — name one');

// ── the config ───────────────────────────────────────────────────────────────────────────────────
const CONFIG = configPath || 'repertoire.config.json';
if (!fs.existsSync(path.resolve(CONFIG)) && !configPath) {
  die(`no config — name one with --config <path>, or put \`repertoire.config.json\` in the working directory\n\n${USAGE}`);
}
let ctx;
try {
  ctx = loadConfig(CONFIG);
} catch (e) {
  die(e.message);
}

// ── the readings, read once ─────────────────────────────────────────────────────────────────────
function readings() {
  const onDisk = liveOnDisk(ctx);
  const byName = indexByName(onDisk);
  const roster = deriveRoster(ctx, byName);
  const struck = struckInstances(ctx);
  const legs = ends(ctx, deriveLegs(ctx, byName, struck));
  const lineList = edges(legs);

  const mapText = read(ctx.MAP_FILE);
  const mapExists = fs.existsSync(ctx.MAP_FILE);
  // A table row is a line with a declaration in it — the header and the separator are not rows the
  // reader skipped, and counting them overstated the skip by two.
  const tableRows = (mapText.match(/^\s*\|.*`.*\|\s*$/gm) || []).length
    || (mapText.match(/^\s*\|.*\|\s*$/gm) || []).filter((l) => !/^\s*\|[\s:|-]+\|\s*$/.test(l)).length;
  const hasBullets = /^\s*[-*]\s+\S/m.test(mapText);
  const mapWarn = !mapExists ? 'missing'
    : tableRows > 0 ? 'table'
      : (!hasBullets && mapText.trim().length > 0) ? 'shape'
        : '';

  const named = new Set(roster.map((r) => path.resolve(where(ctx, r.path)).toLowerCase()));
  for (const r of roster) if (r.ambiguous) for (const c of r.candidates) named.add(path.resolve(where(ctx, c)).toLowerCase());
  const unlisted = onDisk.filter((f) => !named.has(path.resolve(f).toLowerCase()));
  const missing = roster.filter((r) => !r.exists && !r.ambiguous);
  const ambiguous = roster.filter((r) => r.ambiguous);

  const s = sweep(ctx, legs, lineList, roster);
  const verdicts = s.rows.reduce((m, r) => ({ ...m, [r.kind]: (m[r.kind] || 0) + 1 }), {});
  return { ctx, roster, missing, unlisted, ambiguous, byName, struck, legs, lineList, mapWarn, tableRows, sweep: s, verdicts };
}

// ── ask · the verdict, one line ─────────────────────────────────────────────────────────────────
if (cmd === 'ask') {
  if (!target) die('`ask` wants a path or a name — e.g. repertoire ask tools\\runner.mjs');
  const r = readings();
  const askedName = String(target).replace(/[`]/g, '').trim();
  let asked = askedName;

  if (/[\\/]/.test(askedName)) {
    // A path inside a struck instance is asked about as that instance — the archived file answers
    // through its leg, never through a tail that happens to match the live half's name.
    const parts = askedName.split(/[\\/]/).filter(Boolean);
    const instance = r.legs.find((x) => parts.includes(x.leg.instance));
    if (instance) asked = instance.leg.instance;
  } else {
    // A bare name resolves against the disk the way the map's bare names resolve — never by guessing.
    const resolved = resolveBare(ctx, askedName, r.byName);
    const byStem = r.legs.filter((x) => x.leg.stem.toLowerCase() === askedName.toLowerCase());
    if (resolved && !resolved.ambiguous) asked = resolved.reads;
    else if (!resolved && byStem.length === 1) asked = byStem[0].leg.instance;
    else if (!resolved && byStem.length > 1) {
      // more than one leg answers the same stem — say so, never pick one
      const lines = byStem.map((x) => `${x.leg.instance} (${x.leg.retiredOn || 'undated'} → ${x.kind === 'current' ? relOr(ctx, x.at) : 'RETIRED'})`);
      console.log(`⚠ ${askedName} names ${byStem.length} legs — ${lines.join(' · ')} — the record does not say which`);
      process.exit(0);
    }
  }

  const line = askLine(stamp(asked, r.lineList, r.roster), target);
  if (line) console.log(line);
  process.exit(0);
}

// ── roster · the living half ────────────────────────────────────────────────────────────────────
if (cmd === 'roster') {
  const r = readings();
  const counts = rosterCounts(ctx, r.roster);
  if (json) {
    console.log(JSON.stringify({ tree: ctx.TREE, counts, rows: r.roster }, null, 2));
    process.exit(0);
  }
  const out = [];
  out.push(`roster — ${counts.named} named · ${counts.files} file${counts.files === 1 ? '' : 's'} · ${counts.folders} folder${counts.folders === 1 ? '' : 's'} · ${counts.missing} missing · ${counts.ambiguous} ambiguous`);
  let area = null;
  for (const row of r.roster) {
    if (row.area !== area) { area = row.area; if (area) out.push(`  ${area}`); }
    out.push(`    ${row.kind.padEnd(9)} ${row.path}${row.kind === 'ambiguous' || row.kind === 'missing' ? '  ⚠' : ''}${row.says ? ` — ${row.says}` : ''}`);
  }
  if (r.mapWarn === 'table') out.push('  ⚠ the map holds a table — this reader reads one bullet per tool; the table was not read');
  if (r.mapWarn === 'shape') out.push('  ⚠ the map has neither a bullet list nor a table — nothing on it can be read as a declaration');
  if (r.mapWarn === 'missing') out.push(`  ⚠ pages.map points at ${path.basename(ctx.MAP_FILE)}, which is not on disk`);
  console.log(out.join('\n'));
  process.exit(0);
}

// ── legs · the struck half ──────────────────────────────────────────────────────────────────────
if (cmd === 'legs') {
  const r = readings();
  const dangling = r.legs.filter((x) => x.kind === 'dangling').length;
  const gaps = r.legs.filter((x) => !x.leg.declared).length;
  if (json) {
    console.log(JSON.stringify({
      tree: ctx.TREE,
      measured: r.struck.length > 0,
      legs: r.legs.map((x) => ({
        stem: x.leg.stem, instance: x.leg.instance, retiredOn: x.leg.retiredOn,
        declared: x.leg.declared, entry: x.leg.entry, reason: x.leg.reason,
        kind: x.kind, at: x.at, why: x.why, successor: x.leg.successor, survivor: x.leg.survivor,
      })),
      dangling,
      gaps,
    }, null, 2));
    process.exit(0);
  }
  const out = [];
  if (!r.struck.length) {
    out.push(`legs — unmeasured: no dated instance under ${ctx.RETIRED_ROOTS.length ? ctx.RETIRED_ROOTS.map((p) => path.relative(ctx.TREE, p)).join(' · ') : '(no retired roots declared)'} and no RETIRED-* file. A tree with no archive has not been cleared; it has not been tested.`);
  } else {
    out.push(`legs — ${r.legs.length} leg${r.legs.length === 1 ? '' : 's'} · ${dangling} dangling · ${gaps} gap${gaps === 1 ? '' : 's'}`);
    for (const x of r.legs) {
      const end = x.kind === 'retired' ? 'RETIRED' : relOr(ctx, x.at);
      out.push(`  ${x.kind === 'current' ? 'CURRENT ' : x.kind === 'dangling' ? 'DANGLING' : 'RETIRED '} ${x.leg.stem.padEnd(22)} ${x.leg.retiredOn || 'undated   '}  → ${end}${x.leg.declared ? '' : '  [gap — no line in the map or the log names it]'}`);
      if (x.leg.reason) out.push(`      ${clean(x.leg.reason)}`);
    }
  }
  console.log(out.join('\n'));
  process.exit(0);
}

// ── glance · the legs as a picture ──────────────────────────────────────────────────────────────
if (cmd === 'glance') {
  const r = readings();
  const svg = glanceSvg(ctx, r.legs);
  if (png === null) { console.log(svg); process.exit(0); }

  const command = ctx.cfg.render && ctx.cfg.render.command;
  if (!command) die('no renderer declared — set `render.command` in the config, or use the SVG, which needs nothing');

  const outPath = path.resolve(png || 'repertoire.png');
  const svgPath = path.join(os.tmpdir(), `repertoire-glance-${process.pid}.svg`);
  fs.writeFileSync(svgPath, svg, 'utf8');
  const line = String(command).replace(/\{svg\}/g, svgPath).replace(/\{png\}/g, outPath);
  const run = spawnSync(line, { shell: true, encoding: 'utf8' });
  fs.rmSync(svgPath, { force: true });
  if (run.status !== 0) die(`the renderer failed — \`${command}\` exited ${run.status}${run.stderr ? `: ${String(run.stderr).trim().split('\n')[0]}` : ''}`);
  if (!fs.existsSync(outPath)) die(`the renderer ran and wrote no file at ${outPath}`);
  console.log(`glance — ${outPath}`);
  process.exit(0);
}

// ── the readings together — the bare form, and the bench's machine half ───────────────────
const r = readings();

if (report) {
  console.log(JSON.stringify({
    tree: ctx.TREE,
    map: { exists: fs.existsSync(ctx.MAP_FILE), empty: !read(ctx.MAP_FILE).trim(), warn: r.mapWarn },
    measured: r.struck.length > 0,
    counts: {
      named: r.roster.length,
      files: rosterCounts(ctx, r.roster).files,
      folders: rosterCounts(ctx, r.roster).folders,
      missing: r.missing.length,
      unlisted: r.unlisted.length,
      ambiguous: r.ambiguous.length,
    },
    roster: r.roster.map((x) => ({ path: x.path, area: x.area, exists: !!x.exists, kind: x.kind, ambiguous: !!x.ambiguous })),
    legs: r.legs.map((x) => ({ stem: x.leg.stem, instance: x.leg.instance, retiredOn: x.leg.retiredOn, declared: !!x.leg.declared, kind: x.kind, at: x.at })),
    sweep: { struck: r.sweep.struck.length, live: r.sweep.live.length, neg: r.sweep.neg.length, unanswered: r.sweep.unanswered.length, verdicts: r.verdicts },
  }, null, 2));
  process.exit(0);
}

console.log(screen(r));
process.exit(0);
