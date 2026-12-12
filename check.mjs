#!/usr/bin/env node
// check.mjs — the repo's own claims, self-tested.
//
//   node check.mjs
//
// Every claim here is checked against the thing it names: the number against the files that carry
// it, the example config against a run, the README's first screen against the demo's real output.
// Exit 0 when every claim holds · 1 when one fails. A reading is never a failure — only a claim is.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const CLI = path.join(ROOT, 'repertoire.mjs');
const readme = () => fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');
const readJson = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));

const run = (args, opts = {}) => {
  const r = spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8', cwd: ROOT, ...opts });
  return { status: r.status, out: (r.stdout || '').trimEnd(), err: (r.stderr || '').trimEnd() };
};

const results = [];
const claim = (name, fn) => {
  try {
    const note = fn();
    results.push({ name, ok: true, note: note || '' });
  } catch (e) {
    results.push({ name, ok: false, note: e.message });
  }
};
const eq = (what, got, want) => {
  if (got !== want) throw new Error(`${what}: ${JSON.stringify(got)} ≠ ${JSON.stringify(want)}`);
};
const say = (what, want) => {
  if (!what.includes(want)) throw new Error(`missing: ${JSON.stringify(want)}`);
};

// ── ① the number, in every place that carries it ────────────────────────────────────────────────
const pkg = readJson('package.json');
const VERSION = pkg.version;

claim('the number is semver', () => {
  if (!/^\d+\.\d+\.\d+$/.test(VERSION)) throw new Error(`package.json carries ${JSON.stringify(VERSION)} — a release number is x.y.z`);
  return VERSION;
});

claim('package.json and the CLI agree', () => {
  const r = run(['--version']);
  eq('exit', r.status, 0);
  eq('the CLI', r.out, VERSION);
  return `${VERSION} both`;
});

claim('the README carries the same number', () => {
  const m = /Version[ :*]*`([^`\n]+)`/.exec(readme());
  if (!m) throw new Error('the README has no `Version: ` line — the number lives in four places or it lives in none');
  eq('the README', m[1], VERSION);
  return `${VERSION} in the README`;
});

claim('the newest tag, when there is one, is the same number', () => {
  const r = spawnSync('git', ['tag', '--list'], { encoding: 'utf8', cwd: ROOT });
  if (r.status !== 0) return 'N/A — not a git checkout';
  const tags = (r.stdout || '').split('\n').map((s) => s.trim()).filter(Boolean);
  if (!tags.length) return 'N/A — no tag yet; the first tag is the release';
  const semver = tags.filter((t) => /^v?\d+\.\d+\.\d+$/.test(t)).map((t) => t.replace(/^v/, ''));
  if (!semver.length) throw new Error(`tags exist and none is a semver: ${tags.join(', ')}`);
  const newest = semver.sort((a, b) => {
    const [x, y, z] = a.split('.').map(Number);
    const [p, q, r2] = b.split('.').map(Number);
    return (p - x) || (q - y) || (r2 - z);
  })[0];
  eq('the newest tag', newest, VERSION);
  return newest;
});

// ── ② the example config is one the gate runs ───────────────────────────────────────────────────
claim('the example config loads and yields rows', () => {
  const r = run(['roster', '--json', '--config', 'repertoire.config.example.json']);
  eq('exit', r.status, 0);
  const doc = JSON.parse(r.out);
  if (!doc.rows || doc.rows.length === 0) throw new Error('the example config yielded no rows — a block that is typed rather than copied is a block nobody has run');
  eq('missing', doc.counts.missing, 0);
  eq('ambiguous', doc.counts.ambiguous, 0);
  return `${doc.counts.named} declarations · ${doc.counts.files} files · ${doc.counts.folders} folders`;
});

// ── ③ the demo's readings are the ones the README shows ────────────────────────────────────────
const DEMO = 'examples/one-tree/config.json';

claim('the demo reads as the demo should', () => {
  const r = run(['--report', '--config', DEMO]);
  eq('exit', r.status, 0);
  const rep = JSON.parse(r.out);
  eq('named', rep.counts.named, 2);
  eq('files', rep.counts.files, 2);
  eq('missing', rep.counts.missing, 0);
  eq('unlisted', rep.counts.unlisted, 0);
  eq('legs', rep.legs.length, 1);
  eq('the leg', rep.legs[0].kind, 'current');
  eq('struck', rep.sweep.struck, 1);
  eq('unwarned', rep.sweep.neg, 0);
  eq('unanswered', rep.sweep.unanswered, 0);
  return '2 named · 1 leg · current · 0 unwarned';
});

claim('silence means current, and only current', () => {
  const r = run(['ask', 'tools\\runner.mjs', '--config', DEMO]);
  eq('exit', r.status, 0);
  eq('output', r.out, '');
  return 'a live tool says nothing';
});

claim('a struck path answers with its leg', () => {
  const r = run(['ask', 'tools\\_retired\\runner-2025-11-02\\runner.mjs', '--config', DEMO]);
  eq('exit', r.status, 0);
  say(r.out, 'replaced by runner.mjs');
  return r.out;
});

claim('a path nothing declares says so', () => {
  const r = run(['ask', 'tools\\ghost.mjs', '--config', DEMO]);
  eq('exit', r.status, 0);
  say(r.out, 'not declared');
  return r.out;
});

// ── ④ the first screen is the demo's run, not a transcription ──────────────────────────────────
claim('the README\'s first screen is the demo\'s own output', () => {
  const block = [
    ['roster', '--config', DEMO],
    ['ask', 'tools\\runner.mjs', '--config', DEMO],
    ['ask', 'tools\\_retired\\runner-2025-11-02\\runner.mjs', '--config', DEMO],
  ].map((args) => {
    const r = run(args);
    return `$ node repertoire.mjs ${args.join(' ')}${r.out ? `\n${r.out}` : ''}`;
  }).join('\n\n');
  say(readme(), block);
  return `${block.split('\n').length} lines checked verbatim`;
});

// ── ⑤ the exits, as sentences ──────────────────────────────────────────────────────────────────
claim('--help is a report', () => {
  const r = run(['--help']);
  eq('exit', r.status, 0);
  say(r.out, 'usage:');
  return 'exit 0';
});

claim('a usage error is exit 2, as a sentence', () => {
  const r = run(['--nonsense']);
  eq('exit', r.status, 2);
  say(r.err, 'unknown option');
  return 'exit 2';
});

claim('a page that is a folder is a sentence, not a stack', () => {
  const cfg = path.join(os.tmpdir(), `repertoire-mapdir-${process.pid}.json`);
  fs.writeFileSync(cfg, JSON.stringify({ tree: ROOT, pages: { map: path.join(ROOT, 'lib'), log: path.join(ROOT, 'README.md') } }), 'utf8');
  try {
    const r = run(['roster', '--config', cfg]);
    eq('exit', r.status, 2);
    say(r.err, 'is a folder');
    return 'exit 2';
  } finally {
    fs.rmSync(cfg, { force: true });
  }
});

claim('the README shows this check\'s own summary', () => {
  const total = results.length + 1;                       // this claim counts itself
  const line = `check: ${total} of ${total} claims held`;
  say(readme(), line);
  return line;
});

// ── the report ──────────────────────────────────────────────────────────────────────────────────
const failed = results.filter((r) => !r.ok);
for (const r of results) console.log(`  ${r.ok ? 'ok  ' : 'FAIL'}  ${r.name}${r.note ? ` — ${r.note}` : ''}`);
console.log(`check: ${results.length - failed.length} of ${results.length} claims held`);
process.exit(failed.length ? 1 : 0);
