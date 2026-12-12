#!/usr/bin/env node
// build.mjs — the fixtures, written from one table.
//
//   node fixtures/build.mjs        (idempotent; overwrites the trees it owns)
//
// Every tree is a *stranger's* tree: a map page, a log page, tools, and an archive — the shape the
// config's own keys describe. Nothing here is shaped like the tree this tool grew up in, and that
// is the point: the bench proves the instrument on trees its author's data cannot supply.
//
// Note what the configs do NOT carry: `_retired` in `vendor`. The instrument excludes the archive
// from the live walk by itself, because a config where `retired.roots` and `vendor` must agree is
// a config that will eventually disagree.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));

const config = (readme, extra = {}) => `${JSON.stringify({
  _readme: readme,
  tree: '.',
  pages: { map: 'MAP.md', log: 'LOG.md' },
  scan: ['tools'],
  depth: 3,
  code: ['.mjs'],
  pathRoots: [{ prefix: 'tools\\', base: 'tools', strip: true }],
  retired: { roots: ['tools/_retired'], date: 'YYYY-MM-DD', marks: ['_retired'] },
  vendor: ['node_modules', 'venv', '.venv', 'site-packages', '__pycache__'],
  successors: ['survives as', 're-homes? into', 'replaced by', 'taken? (?:over )?by', 'succeeds?'],
  member: "`([^`]+)`'s (?:live |last )?(?:half|part) survives as\\s+`([^`]+)`",
  ...extra,
}, null, 2)}\n`;

const tool = (name) => `// a fixture tool — no behaviour, only a name.\nexport const name = '${name}';\n`;

const TREES = {
  // the natural shape: the successor shares the leg's name. `runner-2026-01-05` → `runner.mjs`.
  namesake: {
    'config.json': config('A successor whose name is the tool\'s own — the shape a substring test refuses.'),
    'MAP.md': `# MAP — the namesake fixture\n\n## The tools\n\n- \`tools\\_retired\\runner-2026-01-05\\\` — the runner that was, struck 2026-01-05 and replaced by \`runner.mjs\`.\n- \`tools\\runner.mjs\` — the runner in force.\n`,
    'LOG.md': `# LOG — the namesake fixture\n\n## 2026-01-05 — Entry 1 · the runner is replaced\n\n\`tools\\_retired\\runner-2026-01-05\\\` — struck 2026-01-05; replaced by \`runner.mjs\`.\n`,
    'tools/runner.mjs': tool('runner'),
    'tools/_retired/runner-2026-01-05/runner.mjs': tool('old-runner'),
  },

  // a leg whose successor is named and not on disk.
  dangling: {
    'config.json': config('A leg whose named successor is not on disk — the dangling branch.'),
    'MAP.md': `# MAP — the dangling fixture\n\n## The tools\n\n- \`tools\\_retired\\old-2026-01-05\\\` — struck 2026-01-05 and replaced by \`missing.mjs\`.\n`,
    'LOG.md': `# LOG — the dangling fixture\n\n## 2026-01-05 — Entry 1 · the replacement was never written\n\n\`tools\\_retired\\old-2026-01-05\\\` — struck 2026-01-05; replaced by \`missing.mjs\`, which is not on this tree.\n`,
    'tools/_retired/old-2026-01-05/old.mjs': tool('old'),
  },

  // a struck instance no line names: a gap, not a fault to hide.
  gap: {
    'config.json': config('A struck folder the record never mentions — the gap counter.'),
    'MAP.md': `# MAP — the gap fixture\n\n## The tools\n\n- \`tools\\live.mjs\` — the tool in force.\n`,
    'LOG.md': `# LOG — the gap fixture\n\n## 2026-02-01 — Entry 1 · nothing is said here\n\nNo line on this page names the archive beside it.\n`,
    'tools/live.mjs': tool('live'),
    'tools/_retired/quiet-2026-02-01/quiet.mjs': tool('quiet'),
  },

  // a hand-typed live path that is not on disk: the case that asserts a count is nonzero.
  'missing-live': {
    'config.json': config('A hand-typed live path that is missing — the false-positive side can fail.', {
      sweep: { live: ['tools\\live.mjs', 'tools\\gone.mjs'] },
    }),
    'MAP.md': `# MAP — the missing-live fixture\n\n## The tools\n\n- \`tools\\live.mjs\` — the tool in force.\n`,
    'LOG.md': `# LOG — the missing-live fixture\n\n## 2026-03-01 — Entry 1 · a path a boot still reaches for\n\n\`tools\\gone.mjs\` was deleted and the sweep still asks about it.\n`,
    'tools/live.mjs': tool('live'),
  },

  // a two-legged rename: a RETIRED-* file that names its successor.
  'rename-successor': {
    'config.json': config('A rename that names a successor — the two-legged path.'),
    'MAP.md': `# MAP — the rename-successor fixture\n\n## The tools\n\n- \`tools\\RETIRED-draft.mjs\` — the draft, struck by rename and replaced by \`current.mjs\`.\n- \`tools\\current.mjs\` — the tool in force.\n`,
    'LOG.md': `# LOG — the rename-successor fixture\n\n## 2026-02-01 — Entry 1 · the draft is renamed\n\n\`tools\\RETIRED-draft.mjs\` — struck by rename 2026-02-01; replaced by \`current.mjs\`.\n`,
    'tools/RETIRED-draft.mjs': tool('draft'),
    'tools/current.mjs': tool('current'),
  },

  // the true-negative without a product switch: the same tree, no cues declared.
  'no-cues': {
    'config.json': config('The successor tree with `successors: []` — the true-negative a user can reach.', {
      successors: [],
    }),
    'MAP.md': `# MAP — the no-cues fixture\n\n## The tools\n\n- \`tools\\_retired\\runner-2026-01-05\\\` — the runner that was, struck 2026-01-05 and replaced by \`runner.mjs\`.\n- \`tools\\runner.mjs\` — the runner in force.\n`,
    'LOG.md': `# LOG — the no-cues fixture\n\n## 2026-01-05 — Entry 1 · the runner is replaced\n\n\`tools\\_retired\\runner-2026-01-05\\\` — struck 2026-01-05; replaced by \`runner.mjs\`.\n`,
    'tools/runner.mjs': tool('runner'),
    'tools/_retired/runner-2026-01-05/runner.mjs': tool('old-runner'),
  },

  // a page mid-migration: a few bullets and a table. The table must not read as nothing.
  'partial-table': {
    'config.json': config('A page with bullets and a table — the shape a warning can miss.'),
    'MAP.md': `# MAP — the partial-table fixture\n\n*Someone started converting this page and stopped half way.*\n\n## The tools\n\n- \`tools\\a.mjs\` — the tool in force.\n\n| path | what it is |\n| --- | --- |\n| \`tools\\b.mjs\` | the tool the table holds |\n| \`tools\\_retired\\b-2026-05-01\` | the same tool, struck |\n`,
    'LOG.md': `# LOG — the partial-table fixture\n\n## 2026-05-01 — Entry 1 · one tool is struck\n\n\`tools\\_retired\\b-2026-05-01\\\` — struck 2026-05-01.\n`,
    'tools/a.mjs': tool('a'),
    'tools/b.mjs': tool('b'),
    'tools/_retired/b-2026-05-01/b.mjs': tool('old-b'),
  },

  // a mark the config does not call code, declared on the map: a Startup entry's shape.
  'noncode-mark': {
    'config.json': config('A declared retirement whose extension is not in `code` — the map is the declaration.'),
    'MAP.md': `# MAP — the noncode fixture\n\n## The tools\n\n- \`tools\\RETIRED-room.vbs\` — the Startup entry that was, struck by rename 2026-02-01.\n`,
    'LOG.md': `# LOG — the noncode fixture\n\n## 2026-02-01 — Entry 1 · the Startup entry is retired\n\n\`tools\\RETIRED-room.vbs\` — struck by rename 2026-02-01.\n`,
    'tools/RETIRED-room.vbs': `' a fixture Startup entry — struck by its name.\n`,
  },

  // a folder renamed with the mark: invisible in both halves before the rule.
  'marked-folder': {
    'config.json': config('A folder renamed with the mark — struck by its name, not its place.'),
    'MAP.md': `# MAP — the marked-folder fixture\n\n## The tools\n\n- \`tools\\RETIRED-oldbatch\\\` — the batch folder that was, struck by rename 2026-02-01.\n- \`tools\\solo.mjs\` — the tool in force.\n`,
    'LOG.md': `# LOG — the marked-folder fixture\n\n## 2026-02-01 — Entry 1 · the batch is renamed\n\n\`tools\\RETIRED-oldbatch\\\` — struck by rename 2026-02-01.\n`,
    'tools/RETIRED-oldbatch/one.mjs': tool('one'),
    'tools/solo.mjs': tool('solo'),
  },

  // a successor that names a folder: a leg ends at a file, never a directory.
  'folder-end': {
    'config.json': config('A successor that names a folder — a folder is not a tool.'),
    'MAP.md': `# MAP — the folder-end fixture\n\n## The tools\n\n- \`tools\\_retired\\old-2026-01-05\\\` — struck 2026-01-05 and replaced by \`tools\\bundle\`.\n- \`tools\\bundle\\x.mjs\` — the tool inside the bundle folder.\n`,
    'LOG.md': `# LOG — the folder-end fixture\n\n## 2026-01-05 — Entry 1 · the replacement was a folder\n\n\`tools\\_retired\\old-2026-01-05\\\` — struck 2026-01-05; replaced by \`tools\\bundle\`, which is a folder.\n`,
    'tools/bundle/x.mjs': tool('x'),
    'tools/_retired/old-2026-01-05/old.mjs': tool('old'),
  },

  // one bare name, two files: the map must not pick one.
  'two-names': {
    'config.json': config('One bare name answering two files — the ambiguity the map must not resolve.'),
    'MAP.md': `# MAP — the two-names fixture\n\n## The tools\n\n- \`runner\` — the runner, declared by its bare name.\n`,
    'LOG.md': `# LOG — the two-names fixture\n\n## 2026-01-05 — Entry 1 · nothing to settle\n`,
    'tools/a/runner.mjs': tool('runner-a'),
    'tools/b/runner.mjs': tool('runner-b'),
  },

  // a map page that is not on disk: nothing declared is not nothing to declare.
  'no-map': {
    'config.json': config('A page that is not on disk — the warning, never an empty repo.'),
    'LOG.md': `# LOG — the no-map fixture\n\n## 2026-01-05 — Entry 1 · the map went missing\n\nThe page that names the tools is not here.\n`,
    'tools/live.mjs': tool('live'),
  },

  // the record names the leg itself: identity, not containment.
  'self-reference': {
    'config.json': config('A leg whose record names its own stem as the successor — identity, not a live half.'),
    'MAP.md': `# MAP — the self-reference fixture\n\n## The tools\n\n- \`tools\\_retired\\runner-2026-01-05\\\` — struck 2026-01-05 and replaced by \`runner\`.\n- \`tools\\runner.mjs\` — the runner in force.\n`,
    'LOG.md': `# LOG — the self-reference fixture\n\n## 2026-01-05 — Entry 1 · the runner is replaced\n\n\`tools\\_retired\\runner-2026-01-05\\\` — struck 2026-01-05; replaced by \`runner\`.\n`,
    'tools/runner.mjs': tool('runner'),
    'tools/_retired/runner-2026-01-05/runner.mjs': tool('old-runner'),
  },
};

const LEGACY = {
  // the plain successor tree, kept identical in spirit so its case still means what it did.
  successor: {
    'config.json': config('A leg with a successor the author\'s own data cannot supply.'),
    'MAP.md': `# MAP — the successor fixture\n\n*A map page in the shape the reader reads: one bullet per tool, its path first.*\n\n## The tools\n\n- \`tools\\_retired\\old-runner-2026-01-05\\\` — the runner that was, struck 2026-01-05 and replaced by \`runner.mjs\`.\n- \`tools\\runner.mjs\` — the runner in force.\n`,
    'LOG.md': `# LOG — the successor fixture\n\n## 2026-01-05 — Entry 1 · the runner is replaced\n\n\`tools\\_retired\\old-runner-2026-01-05\\\` — struck 2026-01-05; replaced by \`runner.mjs\`.\n`,
    'tools/runner.mjs': tool('runner'),
    'tools/_retired/old-runner-2026-01-05/runner.mjs': tool('old-runner'),
  },
  'retired-file': {
    'config.json': config('A retirement by rename: `RETIRED-draft.mjs` is struck, not invisible.'),
    'MAP.md': `# MAP — the renamed fixture\n\n*The tool was never archived: it was renamed in place, and the mark is the retirement.*\n\n## The tools\n\n- \`tools\\RETIRED-draft.mjs\` — the draft, struck by rename 2026-02-01; the work moved to \`current.mjs\`.\n- \`tools\\current.mjs\` — the tool in force.\n`,
    'LOG.md': `# LOG — the renamed fixture\n\n## 2026-02-01 — Entry 1 · the draft is renamed\n\n\`tools\\RETIRED-draft.mjs\` — struck by rename 2026-02-01; no successor named in the record.\n`,
    'tools/RETIRED-draft.mjs': tool('draft'),
    'tools/current.mjs': tool('current'),
  },
  'table-map': {
    'config.json': config('A wholly table-shaped map: it must warn, never read as an empty repo.'),
    'MAP.md': `# MAP — the table fixture\n\n*A page with tools on it, written as a table — the first shape a stranger writes.*\n\n## The tools\n\n| path | what it is |\n| --- | --- |\n| \`tools\\thing.mjs\` | the thing in force |\n| \`tools\\_retired\\thing-2026-03-01\` | the thing that was |\n`,
    'LOG.md': `# LOG — the table fixture\n\n## 2026-03-01 — Entry 1 · the thing is struck\n\n\`tools\\_retired\\thing-2026-03-01\\\` — struck 2026-03-01; no successor named in the record.\n`,
    'tools/thing.mjs': tool('thing'),
    'tools/_retired/thing-2026-03-01/thing.mjs': tool('old-thing'),
  },
  unmeasured: {
    'config.json': config('A tree with nothing struck — the reading is `unmeasured`, never a clean zero.'),
    'MAP.md': `# MAP — the unmeasured fixture\n\n*A tidy page on a tidy tree: one tool, nothing retired.*\n\n## The tools\n\n- \`tools\\only.mjs\` — the only tool on this tree.\n`,
    'LOG.md': `# LOG — the unmeasured fixture\n\n## 2026-04-01 — Entry 1 · nothing has been retired yet\n\nA tree with no archive has not been cleared; it has not been tested.\n`,
    'tools/only.mjs': tool('only'),
    'tools/retired-things-20261017-2313.txt': `a report whose name begins with the word "retired" — not a retired tool.\n`,
  },
  'archive-root': {
    'config.json': config('A mark parked at the archive root — one dated leg and one undated mark.'),
    'MAP.md': `# MAP — the archive-root fixture\n\n## The tools\n\n- \`tools\\_retired\\dated-2026-03-01\\\` — struck 2026-03-01, no successor named.\n- \`tools\\_retired\\RETIRED-old.ps1\\\` — a Startup script parked with the mark on it.\n`,
    'LOG.md': `# LOG — the archive-root fixture\n\n## 2026-03-01 — Entry 1 · two retirements, one dated\n\n\`tools\\_retired\\dated-2026-03-01\\\` — struck 2026-03-01. And \`tools\\_retired\\RETIRED-old.ps1\` — parked.\n`,
    'tools/_retired/dated-2026-03-01/dated.mjs': tool('dated'),
    'tools/_retired/RETIRED-old.ps1': `# a fixture Startup script, struck by its name.\n`,
  },
};

const ALL = { ...LEGACY, ...TREES };
let wrote = 0;
for (const [name, files] of Object.entries(ALL)) {
  const dir = path.join(HERE, name);
  fs.mkdirSync(dir, { recursive: true });
  for (const [rel, content] of Object.entries(files)) {
    const full = path.join(dir, rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, content, 'utf8');
    wrote += 1;
  }
}
console.log(`fixtures — ${Object.keys(ALL).length} trees · ${wrote} files written under ${path.relative(process.cwd(), HERE) || '.'}`);
