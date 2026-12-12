# Tool Version Repertoire

Where does a tool path sit on its leg, and what replaced it?

*A **leg** is one retirement and the end it reaches: a tool that was struck — archived under its date, renamed with a marker, or settled in a log — and either a live tool on disk or `RETIRED`. The repertoire answers for one path at a time, by reading the three things a hand-kept toolset already has: a page that names the tools, a log that records the settlements, and an archive that dates each retirement.*

**Version:** `0.1.0`

[![ci](https://github.com/Toxx-dev/tool-version-repertoire/actions/workflows/ci.yml/badge.svg)](https://github.com/Toxx-dev/tool-version-repertoire/actions/workflows/ci.yml)

**Run it, in a browser:** [huggingface.co/spaces/Toxx-dev/tool-version-repertoire](https://huggingface.co/spaces/Toxx-dev/tool-version-repertoire) — this CLI, run against two sample trees, with the command printed beside its output.

## The first screen

*From a clone, with nothing installed:*

```console
$ node repertoire.mjs roster --config examples/one-tree/config.json
roster — 2 named · 2 files · 0 folders · 0 missing · 0 ambiguous
  The tools
    file      tools\runner.mjs — the runner in force.
    file      tools\ledger.mjs — the ledger, still in force.

$ node repertoire.mjs ask tools\runner.mjs --config examples/one-tree/config.json

$ node repertoire.mjs ask tools\_retired\runner-2025-11-02\runner.mjs --config examples/one-tree/config.json
⚠ runner-2025-11-02 was replaced by runner.mjs (2025-11-02) — the leg's end is runner.mjs
```

Naming a live tool prints nothing — **silence means current, and only current.** Every other answer gets a line: replaced, retired, dangling (a successor the record names and the disk does not have), ambiguous (one name, two files), named-and-missing, or *not declared*.

That last line is the point: a path nothing declares used to be silent, and silence read as health for four files in five.

## What it reads

- **A map page** — one bullet per tool, its path in backticks, then what it is. The sentence after the path becomes the description. Headings carry the area.
- **A log page** — the settlement sentences: *replaced by X*, *survives as X*, *re-homes into X*. A struck instance that no line names is counted as a **gap**, never smoothed.
- **An archive** — dated folders (`<stem>-YYYY-MM-DD`), or files and folders renamed with `RETIRED-`. A rename is a retirement too, and a mark at the archive root is its own undated leg.

If the tool page is written as a table, the reader does not read it — and it says so, with the number of rows it skipped. It does not report an empty repo when the page is only shaped differently.

## The four reads

Shown as the installed `repertoire`; from a clone, `node repertoire.mjs` takes its place.

| command | what it answers |
| --- | --- |
| `repertoire ask <path\|name>` | one line — or silence, when the path is current |
| `repertoire roster [--json]` | every declaration the map page holds, its area, its sentence, and whether the disk agrees |
| `repertoire legs [--json]` | every struck instance, the end it reaches, the dangling legs flagged, the gaps printed |
| `repertoire glance [--png [file]]` | the legs as a picture: one column per leg, the end at the bottom, `RETIRED` as the one terminal node. The SVG needs no renderer |

`repertoire <config>` with no command prints the roster, the legs and the sweep together; `--report` prints the same readings as JSON.

## Install

Two ways in.

```console
# from a clone
git clone https://github.com/Toxx-dev/tool-version-repertoire.git
cd tool-version-repertoire
node repertoire.mjs --help

# or installed, as `repertoire`
npm install -g github:Toxx-dev/tool-version-repertoire
repertoire --help
```

The package ships the CLI, `lib/` and the config example — not `examples/`, so an installed user points `--config` at their own file. (Pointed at the shipped example path, it says the page is not on disk, which is the truthful answer.)

## The config

Copy `repertoire.config.example.json` beside your tree and point it at yours. Every path the tool reads is a value in here:

| key | what it means |
| --- | --- |
| `tree` | the code tree. `scan`, `retired.roots` and `pathRoots` resolve against it |
| `pages.map` · `pages.log` | the two pages, relative to the config file or absolute |
| `scan` | the folders the live walk starts from |
| `depth` | how deep the walk goes |
| `code` | the extensions that count as code — a file of another kind is not a declaration |
| `pathRoots` | how a token on the map resolves on disk: a prefix, the folder it means, and whether the prefix names the root itself (`strip`) |
| `retired.roots` · `retired.date` · `retired.marks` | where the archive lives, the date shape of its folders, and the marks that strike a name |
| `vendor` | folders the walk never enters (dependencies, environments) |
| `successors` | the cues a settlement is written with — *replaced by*, *survives as*, and your own |
| `member` | the possessive shape: *X's live half survives as Y* |
| `sweep.live` | paths you type by hand as known-live — the false-positive half of the check |
| `render.command` | optional: a command that turns the glance's SVG into a PNG (`{svg}` and `{png}` are substituted) |

The archive is excluded from the live walk **by the root**, never by `vendor` — a config where the two must agree is a config that will eventually disagree.

## Exit codes

| code | when |
| --- | --- |
| `0` | a report: a line, a silence, `roster`, `legs`, `glance`, `--help`, `--version` |
| `2` | a usage error, as a sentence — a missing config, an unknown option, a renderer that failed |
| `1` | only `node check.mjs` — the repo's own self-test. A reading never exits `1` |

A finding is a report. If you want your CI to gate on one, build it from `--json`.

## What it does not do

- **No storage, no model, no embeddings, no network.** It reads files and prints; it writes nothing but the PNG you ask for.
- **It cannot see a tool nobody declared** — and it says so, instead of guessing.
- **It does not guess an ambiguity.** Two files answering one name are reported with both paths; it never picks one.
- **It does not read a table** as a declaration — it warns about the shape it could not read.
- **It does not invent an edge.** A successor is recorded only where the record names one in a shape the config calls a cue.

## The road, and where we left it

We read what the field had first. [docrot](https://pypi.org/project/docrot/) and [docproof](https://pypi.org/project/docproof/) check a repository's prose against its code and say when a reference no longer resolves, with the commit that broke it; [docs-drift](https://pypi.org/project/docs-drift/) answers the same at the read path through MCP; the [MCP gateway registry's server-versioning](https://github.com/agentic-community/mcp-gateway-registry/blob/main/docs/design/server-versioning.md) says which version of a registered tool is in force, with `deprecated` and `sunset_date`; [synthadoc](https://pypi.org/project/synthadoc/) and [pluto](https://pkg.go.dev/github.com/fairwindsops/pluto/v5) gate a read path by a lifecycle. The storage half is built twice over ([Kumiho](https://ar5iv.labs.arxiv.org/html/2603.17244)'s revision chains, Anthropic's Memory Versions beta), and dependency tools answer package currency against a registry.

Each answers a question we had. The one we kept coming back to was ours: *in a tool tree kept by hand — a page that names the tools, a log that records the settlements, an archive folder that dates each retirement — where does this path sit on its leg, and what replaced it?* We could not find a route that reads that store and answers with the successor, so we built the piece that was missing. **Not because it is new — because it was the way to get what we wanted.**

If a shipped tool does this, the honest answer is that this repo narrows again, or folds into a doc checker as its missing half. That would be a true sentence too, and it goes here.

**Where it comes from:** this is the public build of a reading the house it grew in runs on its own tree — a stamp, a roster and a graph answering the same question for a hand-kept toolset. The house's copies stay live until it adopts this one; this repo is the public build, and `0.1.0` is the number the set ships at.

## The picture

![the demo's legs — one current leg travelling to the tool it was replaced by](docs/glance.png)

`repertoire glance` prints an SVG — one column per leg, the end at the bottom, `RETIRED` as the one terminal node. It needs no renderer, no font and no network; `--png` runs the renderer your config declares.

## Languages

- **EN** — Where does a tool path sit on its leg, and what replaced it? Reads a hand-kept map page, a settlement log and a dated archive, and answers for one path at a time. Silence means current, and only current.
- **zh-CN** — 一个工具路径处在生命周期的哪个阶段，又是被什么替代的？该工具会读取手工维护的工具清单页面、退役记录和按日期归档的目录，每次只针对一个路径作答。没有输出意味着它仍是现行版本——而且只有在这种情况下才会没有输出。
- **ja** — ツールのパスはライフサイクルのどの段階にあり、何に置き換えられたのでしょうか。手作業で管理されたツール一覧ページ、退役を記録したログ、日付ごとのアーカイブを読み、一度に一つのパスについてだけ答えます。何も出力しないことは「現行」を意味し、それ以外の場合には出力が空になることはありません。
- **ko** — 도구 경로는 수명 주기의 어느 단계에 있고, 무엇으로 대체되었나요? 수작업으로 관리하는 도구 목록 페이지와 퇴역 기록, 날짜별 아카이브를 읽어 한 번에 하나의 경로에 대해서만 답합니다. 아무것도 출력하지 않는다는 것은 현행 버전을 뜻하며, 그 경우에만 아무것도 출력하지 않습니다.

The English is the claim; the other three are summaries, kept short on purpose — each read back into English by a reader who did not see the source, and corrected where it drifted.

## Tests

```console
$ node check.mjs
check: 14 of 14 claims held

$ node bench.mjs
bench: 19 held · 0 missed
```

`check.mjs` holds the claims; `bench.mjs` is the gate — eighteen planted trees, nineteen cases. `bench/mutate.mjs` plants a defect in the source and runs both gates against it: a mutant that passes is a blind spot, not a pass. CI runs all three on Ubuntu and Windows, because one boundary only one platform can see.

## Credits

Built in a house that files its own tools by hand, where a retirement is a dated folder and a settlement is a sentence. The neighbours above taught it what the question was not.

## License

MIT — see [LICENSE](LICENSE).
