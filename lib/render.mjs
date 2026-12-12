// lib/render.mjs — the human half: the readings screen, the one line an ask returns, and the
// glance. The screen's shape is the one the bench asserts, so it is not a style choice.

import path from 'node:path';
import { relOr } from './tree.mjs';
import { notDeclared } from './verdict.mjs';

const pad = (s, n) => String(s).padEnd(n);

/** The readings screen — the four readings, printed the way a person reads them. */
export function screen(r) {
  const out = [];
  out.push(`repertoire — tree ${r.ctx.TREE}`);
  out.push(`  roster    ${r.roster.length} named · ${r.roster.length - r.missing.length - r.ambiguous.length} on disk · ${r.missing.length} missing · ${r.unlisted.length} unlisted · ${r.ambiguous.length} ambiguous`);
  for (const a of r.ambiguous) out.push(`    ambiguous ${a.path} → ${a.candidates.join(' · ')}`);

  if (!r.struck.length) {
    out.push(`  legs      unmeasured — no dated instance under ${r.ctx.RETIRED_ROOTS.length ? r.ctx.RETIRED_ROOTS.map((p) => path.relative(r.ctx.TREE, p)).join(' · ') : '(no retired roots declared)'} and no RETIRED-* file: a tree with no archive has not been cleared, it has not been tested`);
  } else {
    out.push(`  legs      ${r.legs.length} leg${r.legs.length === 1 ? '' : 's'} · ${r.legs.filter((x) => x.kind === 'dangling').length} dangling · ${r.legs.filter((x) => !x.leg.declared).length} gaps`);
    for (const x of r.legs) out.push(`    ${x.kind === 'current' ? 'CURRENT ' : x.kind === 'dangling' ? 'DANGLING' : 'RETIRED '} ${pad(x.leg.stem, 22)} ${x.leg.retiredOn || 'undated   '}  → ${x.kind === 'retired' ? 'RETIRED' : relOr(r.ctx, x.at)}`);
  }

  if (r.mapWarn === 'missing') out.push(`  ⚠ map     pages.map points at ${path.basename(r.ctx.MAP_FILE)}, which is not on disk — nothing was declared, and that is not the same as nothing to declare`);
  else if (r.mapWarn === 'table') out.push(`  ⚠ map     ${r.tableRows} table row${r.tableRows === 1 ? '' : 's'} not read — this reader reads one bullet per tool (a path in backticks, then what it is); a table reads as empty, which is not the same as a repo with nothing in it`);
  else if (r.mapWarn === 'shape') out.push(`  ⚠ map     ${path.basename(r.ctx.MAP_FILE)} has neither a bullet list nor a table — nothing on it can be read as a declaration`);

  out.push(`  sweep     ${r.sweep.struck.length} struck · ${r.sweep.live.length} live · unwarned ${r.sweep.neg.length} · unanswered ${r.sweep.unanswered.length} · verdicts ${Object.entries(r.verdicts).map(([k, n]) => `${k} ${n}`).join(' · ') || 'none'}`);
  for (const x of [...r.sweep.neg, ...r.sweep.unanswered]) out.push(`    FAIL ${x.side} ${path.basename(x.target)} → ${x.kind} ${x.line ? `— ${x.line.slice(0, 90)}` : ''}`);
  return out.join('\n');
}

/** The one line an ask returns. Only `current` is silent — an unknown speaks, or silence reads as health. */
export function askLine(verdict, target) {
  if (verdict.kind === 'current') return '';
  if (verdict.kind === 'unknown') return notDeclared(target);
  return verdict.line;
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const short = (s, n) => (String(s).length > n ? `${String(s).slice(0, n - 1)}…` : String(s));

/** The glance — one column per leg, the end at the bottom, RETIRED as the one terminal node.
 *  The SVG needs nothing: no renderer, no font, no network. */
export function glanceSvg(ctx, resolved) {
  const colW = 176;
  const margin = 42;
  const topY = 92;
  const endY = 216;
  const barY = 316;
  const barH = 44;
  const n = Math.max(1, resolved.length);
  const width = Math.max(560, margin * 2 + n * colW);
  const height = barY + barH + 46;
  const current = resolved.filter((x) => x.kind === 'current').length;
  const dangling = resolved.filter((x) => x.kind === 'dangling').length;
  const retired = resolved.length - current - dangling;

  const L = [];
  L.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="the legs — ${resolved.length} struck instance(s)">`);
  L.push(`<rect width="${width}" height="${height}" fill="#fbfaf7" />`);
  L.push(`<style>
    text { font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif; fill: #0f172a; }
    .title { font-size: 18px; font-weight: 600; }
    .sub { font-size: 12px; fill: #475569; }
    .stem { font-size: 13px; font-weight: 600; }
    .date { font-size: 11px; fill: #64748b; }
    .leg { stroke: #94a3b8; stroke-width: 1.6; }
    .leg-current { stroke: #0f766e; stroke-width: 2; }
    .leg-dangling { stroke: #b91c1c; stroke-width: 1.6; stroke-dasharray: 5 4; }
    .node { fill: #f0fdfa; stroke: #0f766e; stroke-width: 1.6; }
    .node-text { font-size: 12px; fill: #0f766e; }
    .node-missing { fill: #fff7ed; stroke: #b91c1c; stroke-width: 1.6; stroke-dasharray: 5 4; }
    .node-missing-text { font-size: 12px; fill: #b91c1c; }
    .retired-bar { fill: #fef2f2; stroke: #b91c1c; stroke-width: 1.6; }
    .retired-text { font-size: 13px; fill: #b91c1c; font-weight: 600; }
  </style>`);
  L.push(`<text class="title" x="${margin}" y="34">the legs</text>`);
  L.push(`<text class="sub" x="${margin}" y="54">every struck instance and the end it reaches — ${current} current · ${dangling} dangling · ${retired} retired</text>`);

  resolved.forEach((x, i) => {
    const cx = margin + i * colW + colW / 2;
    const label = short(x.leg.stem || x.leg.instance, 20);
    L.push(`<text class="stem" x="${cx}" y="${topY - 22}" text-anchor="middle">${esc(label)}</text>`);
    L.push(`<text class="date" x="${cx}" y="${topY - 6}" text-anchor="middle">${esc(x.leg.retiredOn || 'undated')}</text>`);
    if (x.kind === 'current') {
      const tail = path.basename(String(x.at));
      L.push(`<line class="leg-current" x1="${cx}" y1="${topY}" x2="${cx}" y2="${endY}" />`);
      L.push(`<rect class="node" x="${cx - 68}" y="${endY}" width="136" height="42" rx="6" />`);
      L.push(`<text class="node-text" x="${cx}" y="${endY + 18}" text-anchor="middle">${esc(short(tail, 20))}</text>`);
      L.push(`<text class="node-text" x="${cx}" y="${endY + 33}" text-anchor="middle" style="font-size:10px">use this</text>`);
    } else if (x.kind === 'dangling') {
      const tail = path.basename(String(x.at));
      L.push(`<line class="leg-dangling" x1="${cx}" y1="${topY}" x2="${cx}" y2="${endY}" />`);
      L.push(`<rect class="node-missing" x="${cx - 68}" y="${endY}" width="136" height="42" rx="6" />`);
      L.push(`<text class="node-missing-text" x="${cx}" y="${endY + 18}" text-anchor="middle">${esc(short(tail, 20))}</text>`);
      L.push(`<text class="node-missing-text" x="${cx}" y="${endY + 33}" text-anchor="middle" style="font-size:10px">not on disk</text>`);
    } else {
      L.push(`<line class="leg" x1="${cx}" y1="${topY}" x2="${cx}" y2="${barY}" />`);
    }
  });

  L.push(`<rect class="retired-bar" x="${margin}" y="${barY}" width="${width - margin * 2}" height="${barH}" rx="8" />`);
  L.push(`<text class="retired-text" x="${width / 2}" y="${barY + 27}" text-anchor="middle">RETIRED</text>`);
  L.push(`</svg>`);
  return L.join('\n');
}
