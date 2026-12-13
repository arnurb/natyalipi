/**
 * Small SVG charts for the research page: no dependencies, dark theme, a
 * hover layer on every chart (crosshair + tooltip on lines, per-mark tooltip
 * on dots). Colors follow the entity (the director), never its rank.
 */

export const SERIES: Record<string, { color: string; label: string }> = {
  focus: { color: '#338ced', label: 'focus (adaptive, per dial)' },
  random: { color: '#e76624', label: 'random waves' },
  staircase: { color: '#00a888', label: 'staircase (adaptive, one level)' },
  fixed: { color: '#d28e05', label: 'fixed at the target' },
};

const NS = 'http://www.w3.org/2000/svg';
const GRID = '#1c222b';
const AXIS = '#7d8794';
const TEXT = '#c3cad3';

function el<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>, parent?: Element): SVGElementTagNameMap[K] {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  parent?.append(e);
  return e;
}

function text(parent: Element, x: number, y: number, str: string, attrs: Record<string, string | number> = {}): SVGTextElement {
  const t = el('text', { x, y, fill: AXIS, 'font-size': 11, 'font-family': 'inherit', ...attrs }, parent);
  t.textContent = str;
  return t;
}

let tip: HTMLDivElement | undefined;
function tooltip(): HTMLDivElement {
  if (!tip) {
    tip = document.createElement('div');
    tip.className = 'viz-tip';
    tip.hidden = true;
    document.body.append(tip);
  }
  return tip;
}
function showTip(html: string, ev: MouseEvent): void {
  const t = tooltip();
  t.innerHTML = html;
  t.hidden = false;
  const pad = 14;
  const w = t.offsetWidth;
  const x = ev.clientX + pad + w > window.innerWidth ? ev.clientX - pad - w : ev.clientX + pad;
  t.style.left = `${x + window.scrollX}px`;
  t.style.top = `${ev.clientY + window.scrollY + pad}px`;
}
function hideTip(): void {
  tooltip().hidden = true;
}

const swatch = (color: string) => `<i style="background:${color}"></i>`;

export function legend(keys: string[]): HTMLElement {
  const div = document.createElement('div');
  div.className = 'viz-legend';
  div.innerHTML = keys.map((k) => `<span>${swatch(SERIES[k]!.color)}${SERIES[k]!.label}</span>`).join('');
  return div;
}

export interface Line {
  key: string;
  mean: number[];
  lo?: number[];
  hi?: number[];
}

export interface LineChartOpts {
  xs: number[];
  lines: Line[];
  yMin?: number;
  yMax?: number;
  yLabel: string;
  xLabel?: string;
  /** Horizontal reference lines, dashed and labelled. */
  refs?: { y: number; label: string }[];
  height?: number;
  width?: number;
  fmtX?: (x: number) => string;
  fmtY?: (y: number) => string;
  /** Label line ends with series names (only when few and well apart). */
  endLabels?: boolean;
  title?: string;
}

/** Round tick values (1, 2 or 5 times a power of ten) covering [a, b]. */
function niceTicks(a: number, b: number, count: number): number[] {
  const raw = (b - a) / count;
  const p = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((k) => k * p).find((s) => s >= raw)!;
  const out: number[] = [];
  for (let x = Math.ceil(a / step) * step; x <= b + 1e-9; x += step) out.push(x);
  return out;
}

const millions = (x: number) => (x === 0 ? '0' : `${+(x / 1e6).toFixed(1)}M`);

export function lineChart(o: LineChartOpts): SVGSVGElement {
  const W = o.width ?? 720;
  const H = o.height ?? 300;
  const m = { l: 46, r: o.endLabels ? 92 : 16, t: o.title ? 22 : 10, b: 34 };
  const yMin = o.yMin ?? 0;
  const yMax = o.yMax ?? 1;
  const x0 = o.xs[0]!;
  const x1 = o.xs[o.xs.length - 1]!;
  const fx = (x: number) => m.l + ((x - x0) / (x1 - x0 || 1)) * (W - m.l - m.r);
  const fy = (y: number) => m.t + (1 - (y - yMin) / (yMax - yMin)) * (H - m.t - m.b);
  const fmtX = o.fmtX ?? millions;
  const fmtY = o.fmtY ?? ((y: number) => y.toFixed(2));
  const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, class: 'viz', role: 'img', 'aria-label': `${o.title ?? o.yLabel} over ${o.xLabel ?? 'training steps'}` });
  if (o.title) text(svg, m.l, 13, o.title, { fill: TEXT, 'font-size': 12 });
  // Grid and axes.
  const ticks = 5;
  for (let i = 0; i <= ticks; i++) {
    const y = yMin + ((yMax - yMin) * i) / ticks;
    el('line', { x1: m.l, x2: W - m.r, y1: fy(y), y2: fy(y), stroke: GRID }, svg);
    text(svg, m.l - 6, fy(y) + 4, fmtY(y), { 'text-anchor': 'end' });
  }
  for (const x of niceTicks(x0, x1, W < 400 ? 3 : 6)) text(svg, fx(x), H - m.b + 16, fmtX(x), { 'text-anchor': 'middle' });
  text(svg, (m.l + W - m.r) / 2, H - 4, o.xLabel ?? 'training steps', { 'text-anchor': 'middle' });
  text(svg, 12, (m.t + H - m.b) / 2, o.yLabel, { 'text-anchor': 'middle', transform: `rotate(-90 12 ${(m.t + H - m.b) / 2})` });
  for (const r of o.refs ?? []) {
    el('line', { x1: m.l, x2: W - m.r, y1: fy(r.y), y2: fy(r.y), stroke: AXIS, 'stroke-dasharray': '4 4', 'stroke-width': 1 }, svg);
    text(svg, m.l + 6, fy(r.y) - 5, r.label, { 'font-size': 10 });
  }
  // Bands, then lines on top.
  for (const ln of o.lines) {
    if (!ln.lo || !ln.hi) continue;
    const pts = [...o.xs.map((x, i) => `${fx(x)},${fy(ln.hi![i]!)}`), ...o.xs.map((x, i) => `${fx(x)},${fy(ln.lo![i]!)}`).reverse()];
    el('polygon', { points: pts.join(' '), fill: SERIES[ln.key]!.color, opacity: 0.14 }, svg);
  }
  for (const ln of o.lines) {
    el('polyline', {
      points: o.xs.map((x, i) => `${fx(x)},${fy(ln.mean[i]!)}`).join(' '),
      fill: 'none',
      stroke: SERIES[ln.key]!.color,
      'stroke-width': 2,
      'stroke-linejoin': 'round',
      'stroke-linecap': 'round',
    }, svg);
  }
  if (o.endLabels) {
    // Nudge end labels apart so they never overlap.
    const ends = o.lines.map((ln) => ({ key: ln.key, y: fy(ln.mean[ln.mean.length - 1]!) })).sort((a, b) => a.y - b.y);
    for (let i = 1; i < ends.length; i++) ends[i]!.y = Math.max(ends[i]!.y, ends[i - 1]!.y + 13);
    for (const e of ends) text(svg, W - m.r + 6, e.y + 4, e.key, { fill: TEXT });
  }
  // Hover: crosshair snapped to the nearest evaluation.
  const cross = el('line', { y1: m.t, y2: H - m.b, stroke: AXIS, 'stroke-width': 1, visibility: 'hidden' }, svg);
  const dots = o.lines.map((ln) => el('circle', { r: 4, fill: SERIES[ln.key]!.color, stroke: '#0b0d10', 'stroke-width': 2, visibility: 'hidden' }, svg));
  const hit = el('rect', { x: m.l, y: m.t, width: W - m.l - m.r, height: H - m.t - m.b, fill: 'transparent' }, svg);
  hit.addEventListener('mousemove', (ev) => {
    const box = svg.getBoundingClientRect();
    const px = ((ev.clientX - box.left) / box.width) * W;
    let i = 0;
    for (let k = 1; k < o.xs.length; k++) if (Math.abs(fx(o.xs[k]!) - px) < Math.abs(fx(o.xs[i]!) - px)) i = k;
    cross.setAttribute('x1', String(fx(o.xs[i]!)));
    cross.setAttribute('x2', String(fx(o.xs[i]!)));
    cross.setAttribute('visibility', 'visible');
    o.lines.forEach((ln, k) => {
      dots[k]!.setAttribute('cx', String(fx(o.xs[i]!)));
      dots[k]!.setAttribute('cy', String(fy(ln.mean[i]!)));
      dots[k]!.setAttribute('visibility', 'visible');
    });
    const rows = [...o.lines]
      .sort((a, b) => b.mean[i]! - a.mean[i]!)
      .map((ln) => {
        const range = ln.lo && ln.hi ? ` <span class="dim">${fmtY(ln.lo[i]!)} to ${fmtY(ln.hi[i]!)}</span>` : '';
        return `<div>${swatch(SERIES[ln.key]!.color)}${ln.key} <b>${fmtY(ln.mean[i]!)}</b>${range}</div>`;
      });
    showTip(`<div class="dim">${fmtX(o.xs[i]!)} steps</div>${rows.join('')}`, ev);
  });
  hit.addEventListener('mouseleave', () => {
    cross.setAttribute('visibility', 'hidden');
    for (const d of dots) d.setAttribute('visibility', 'hidden');
    hideTip();
  });
  return svg;
}

export interface DotRow {
  label: string;
  /** Per-series values: a mean marker plus each seed as a small dot. */
  points: { key: string; mean: number | null; seeds: (number | null)[] }[];
}

/** Rows of dots on one shared x scale: one row per category, one dot per series (and faint per-seed dots). */
export function dotPlot(o: { rows: DotRow[]; xMin: number; xMax: number; xLabel: string; fmt: (x: number) => string; width?: number; missing?: string }): SVGSVGElement {
  const W = o.width ?? 720;
  const rowH = 26 + 6 * Math.max(...o.rows.map((r) => r.points.length));
  const m = { l: 130, r: o.missing ? 90 : 20, t: o.missing ? 24 : 8, b: 34 };
  const H = m.t + m.b + rowH * o.rows.length;
  const fx = (x: number) => m.l + ((x - o.xMin) / (o.xMax - o.xMin)) * (W - m.l - m.r);
  const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, class: 'viz', role: 'img', 'aria-label': o.xLabel });
  for (const x of niceTicks(o.xMin, o.xMax, 5)) {
    el('line', { x1: fx(x), x2: fx(x), y1: m.t, y2: H - m.b, stroke: GRID }, svg);
    text(svg, fx(x), H - m.b + 16, o.fmt(x), { 'text-anchor': 'middle' });
  }
  text(svg, (m.l + W - m.r) / 2, H - 4, o.xLabel, { 'text-anchor': 'middle' });
  if (o.missing) text(svg, W - m.r + 10, 14, o.missing, { 'font-size': 10 });
  o.rows.forEach((row, ri) => {
    const y0 = m.t + ri * rowH;
    text(svg, m.l - 10, y0 + rowH / 2 + 4, row.label, { 'text-anchor': 'end', fill: TEXT });
    row.points.forEach((p, k) => {
      const y = y0 + 12 + k * 6 + (rowH - 12 - 6 * row.points.length) / 2;
      const color = SERIES[p.key]!.color;
      const at = (v: number | null) => (v === null ? W - m.r + 30 + 4 * k : fx(v));
      for (const s of p.seeds) el('circle', { cx: at(s), cy: y, r: 2.5, fill: color, opacity: 0.55 }, svg);
      if (p.mean !== null) {
        const dot = el('circle', { cx: fx(p.mean), cy: y, r: 5, fill: color, stroke: '#0b0d10', 'stroke-width': 2 }, svg);
        const hit = el('circle', { cx: fx(p.mean), cy: y, r: 11, fill: 'transparent' }, svg);
        const seeds = p.seeds.map((s) => (s === null ? 'not reached' : o.fmt(s))).join(', ');
        hit.addEventListener('mousemove', (ev) =>
          showTip(`<div class="dim">${row.label}</div><div>${swatch(color)}${p.key} <b>${o.fmt(p.mean!)}</b></div><div class="dim">seeds: ${seeds}</div>`, ev),
        );
        hit.addEventListener('mouseleave', hideTip);
        void dot;
      }
    });
  });
  return svg;
}
