import { sketch } from '../../src';
import article from '../../docs/research/adaptive-waves.md?raw';
import data from '../../docs/research/adaptive-waves.json';
import { renderMarkdown } from '../docs/markdown';
import { startAnalytics } from '../site/analytics';
import { gameCredits } from '../sketches/credits';
import { makeRingward } from '../sketches/ringward';
import { cpuControls, type RingControls, type RingState } from '../sketches/ringward';
import { DIAL_INFO, DIALS, type DirectorKind, DRILL_OBS, drillControls, makeDirector, observeDrill, TARGET } from '../sketches/ringward/drill';
import agentUrl from '../../docs/research/agents/focus.json?url';
import { type MlpJson, mlpPolicy } from './policy';
import { dotPlot, legend, lineChart, SERIES } from './charts';

startAnalytics('/research/adaptive-waves', 'Adaptive waves');

/**
 * The adaptive-waves research page: docs/research/adaptive-waves.md rendered
 * in the docs style, with a playable adaptive drill and charts drawn from the
 * experiment results (docs/research/adaptive-waves.json, written by
 * rl/benchmarks/adaptive_summary.py). Placeholders in the article, each on a
 * line of its own, mark where they go: {{drill}}, {{chart:...}}, {{table:...}}.
 */

const REPO = 'https://github.com/arnurb/Natyalipi/blob/main/';
const resolve = (url: string) => (/^(https?:|#|mailto:|\.\.?\/)/.test(url) ? url : new URL(url, `${REPO}docs/research/`).href);
const { html, headings } = renderMarkdown(article, resolve);
const doc = document.getElementById('doc')!;
doc.innerHTML = html;

const toc = document.getElementById('toc')!;
for (const h of headings) {
  if (h.level < 2 || h.level > 3) continue;
  const a = document.createElement('a');
  a.href = `#${h.id}`;
  a.textContent = h.level === 2 ? h.text : `  ${h.text}`;
  a.className = `toc-h${h.level}`;
  toc.append(a);
}

interface DirectorData {
  seeds: number[];
  steps: number[];
  curves: Record<string, number[][]>;
  stats: Record<string, (number | null)[]>;
  final?: Record<string, number>[];
}
interface Results {
  directors: Record<string, DirectorData>;
  baselines?: Record<string, number | string>[];
  tests_vs_random?: Record<string, Record<string, { diff: number; p: number }>>;
  config?: { timesteps: number; n_envs: number };
}
const R = data as unknown as Results;
const ORDER = ['focus', 'staircase', 'random', 'fixed'].filter((k) => R.directors[k]);
/** Evaluations every director has (all of them, once every run is done). */
const N = Math.min(...ORDER.map((k) => R.directors[k]!.steps.length));
const XS = R.directors[ORDER[0]!]!.steps.slice(0, N);

const mean = (xs: number[]) => xs.reduce((t, x) => t + x, 0) / xs.length;
const pct = (x: number) => `${Math.round(x * 100)}%`;
const col = (rows: number[][], i: number) => rows.map((r) => r[i]!);

function seriesOf(key: string, d: DirectorData) {
  const rows = d.curves[key]!;
  const idx = Array.from({ length: N }, (_, i) => i);
  return {
    mean: idx.map((i) => mean(col(rows, i))),
    lo: idx.map((i) => Math.min(...col(rows, i))),
    hi: idx.map((i) => Math.max(...col(rows, i))),
  };
}

const cpu = R.baselines?.find((b) => b.policy === 'builtin_cpu');
const randomPolicy = R.baselines?.find((b) => b.policy === 'random');

function figure(nodes: Node[], caption: string): HTMLElement {
  const f = document.createElement('figure');
  f.className = 'viz-figure';
  f.append(...nodes);
  const c = document.createElement('figcaption');
  c.innerHTML = caption;
  f.append(c);
  return f;
}

function table(head: string[], rows: string[][]): HTMLTableElement {
  const t = document.createElement('table');
  t.innerHTML = `<thead><tr>${head.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows
    .map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`)
    .join('')}</tbody></table>`;
  return t;
}

const fmtRange = (xs: number[], f: (x: number) => string) => `<b>${f(mean(xs))}</b> <span class="dim">(${f(Math.min(...xs))} to ${f(Math.max(...xs))})</span>`;
const fmtP = (p: number) => (p < 0.01 ? 'p < 0.01' : `p = ${p.toFixed(2)}`);
const millions = (x: number) => `${+(x / 1e6).toFixed(2)}M`;

const blocks: Record<string, () => HTMLElement> = {
  drill: drillBlock,
  'chart:curves': () => {
    const xs = XS;
    const refs = cpu ? [{ y: Number(cpu.exam_hold), label: `built-in CPU pilot ${pct(Number(cpu.exam_hold))}` }] : [];
    const svg = lineChart({
      xs,
      lines: ORDER.map((k) => ({ key: k, ...seriesOf('exam_hold', R.directors[k]!) })),
      yLabel: 'exam hold rate',
      refs,
      endLabels: true,
    });
    return figure(
      [legend(ORDER), svg],
      'Skill on the exam (32 held-out waves at the target level, every dial 0.6) every 100k training steps. Line: mean of 10 seeds; band: lowest to highest seed. Hover for values.',
    );
  },
  'chart:probes': () => {
    const xs = XS;
    const svg = lineChart({ xs, lines: ORDER.map((k) => ({ key: k, ...seriesOf('probe_mean', R.directors[k]!) })), yLabel: 'probe hold rate', endLabels: true, height: 240 });
    return figure([legend(ORDER), svg], 'Mean hold on the probe battery (seven waves, each with one dial at 1.0 and the rest at 0.25), same evaluations.');
  },
  'chart:reach': () => {
    const rows = [0.7, 0.8, 0.9].map((thr) => ({
      label: `exam hold ${thr}`,
      points: ORDER.map((k) => {
        const seeds = R.directors[k]!.stats[`reach_${thr}`] as (number | null)[];
        const got = seeds.filter((s): s is number => s !== null);
        return { key: k, mean: got.length === seeds.length ? mean(got) : null, seeds };
      }),
    }));
    const svg = dotPlot({ rows, xMin: 0, xMax: XS[XS.length - 1]!, xLabel: 'training steps until the exam hold first reaches the threshold', fmt: millions, missing: 'not reached' });
    return figure([legend(ORDER), svg], 'Small dots: each seed. Big dot: mean, shown only when every seed got there; seeds that never did sit in the right-hand column.');
  },
  'chart:final': () => {
    const batteries: [string, string, number][] = [
      ['exam_hold', 'exam (all 0.6)', 0],
      ['hard_hold', 'hard (all 1.0)', 0],
      ['probe_mean', 'probes', 0],
    ];
    const rows = batteries
      .filter(([key]) => ORDER.every((k) => R.directors[k]!.final?.[0]?.[key] !== undefined))
      .map(([key, label]) => ({
        label,
        points: ORDER.map((k) => {
          const seeds = R.directors[k]!.final!.map((f) => f[key]!);
          return { key: k, mean: mean(seeds), seeds };
        }),
      }));
    const svg = dotPlot({ rows, xMin: 0, xMax: 1, xLabel: 'hold rate of the final players on held-out waves', fmt: (x) => x.toFixed(2) });
    const three = (b: Record<string, number | string>) => `${Number(b.exam_hold).toFixed(2)}, ${Number(b.hard_hold).toFixed(2)} and ${Number(b.probe_mean).toFixed(2)}`;
    const note = cpu && randomPolicy ? ` For reference, on the same waves the built-in CPU pilot holds ${three(cpu)}, and random actions ${three(randomPolicy)}.` : '';
    return figure([legend(ORDER), svg], `Final players after 3M steps: 256 exam waves, 256 hard waves and 224 probe waves each, from seeds never trained on. Small dots: seeds; big dot: mean.${note}`);
  },
  'chart:profile': () => {
    const rows = DIALS.map((dial) => ({
      label: DIAL_INFO[dial].label,
      points: ORDER.map((k) => {
        const final = R.directors[k]!.final;
        const seeds = final ? final.map((f) => f[`probe_${dial}`]!) : R.directors[k]!.curves[`probe_${dial}`]!.map((r) => r[N - 1]!);
        return { key: k, mean: mean(seeds), seeds };
      }),
    }));
    const svg = dotPlot({ rows, xMin: 0.5, xMax: 1, xLabel: 'hold rate on the probe wave for each dial (final models, 32 waves per dial)', fmt: (x) => x.toFixed(2) });
    return figure([legend(ORDER), svg], 'Skill profile of the final players: each probe wave pushes one dial to its hardest and keeps the rest easy.');
  },
  'chart:curriculum': () => {
    const wrap = document.createElement('div');
    wrap.className = 'viz-multiples';
    const keys = ['focus', 'staircase'].filter((k) => R.directors[k]);
    for (const dial of DIALS) {
      const xs = XS;
      wrap.append(
        lineChart({
          xs,
          lines: keys.map((k) => ({ key: k, ...seriesOf(`level_${dial}`, R.directors[k]!) })),
          yLabel: 'level',
          title: DIAL_INFO[dial].label,
          refs: [{ y: TARGET, label: 'target' }],
          width: 300,
          height: 170,
        }),
      );
    }
    return figure([legend(keys), wrap], 'What the adaptive directors asked for: each dial\'s level over training (mean of 10 seeds, band: lowest to highest). Dashed: the exam\'s target level.');
  },
  'table:results': () => {
    const head = ['Director', 'Mean exam hold over training', 'Exam hold at the end of training', 'Final exam (256 waves)', 'Final hard exam (256 waves)', 'Final probes (224 waves)', 'Seeds reaching exam hold 0.8'];
    const rows = ORDER.map((k) => {
      const st = R.directors[k]!.stats;
      const final = R.directors[k]!.final;
      const reach = (st['reach_0.8'] as (number | null)[]).filter((x) => x !== null) as number[];
      return [
        `<span class="key" style="--c:${SERIES[k]!.color}"></span>${k}`,
        fmtRange(st.auc as number[], (x) => x.toFixed(3)),
        fmtRange(st.final_curve as number[], (x) => x.toFixed(3)),
        final ? fmtRange(final.map((f) => f.exam_hold!), (x) => x.toFixed(3)) : '-',
        final?.[0]?.hard_hold !== undefined ? fmtRange(final.map((f) => f.hard_hold!), (x) => x.toFixed(3)) : '-',
        final ? fmtRange(final.map((f) => f.probe_mean!), (x) => x.toFixed(3)) : '-',
        `${reach.length} of ${st['reach_0.8']!.length}${reach.length ? `, at ${millions(mean(reach))} on average` : ''}`,
      ];
    });
    for (const [name, b] of [
      ['built-in CPU pilot', cpu],
      ['random actions', randomPolicy],
    ] as const) {
      if (b) rows.push([name, '-', '-', Number(b.exam_hold).toFixed(3), b.hard_hold === undefined ? '-' : Number(b.hard_hold).toFixed(3), Number(b.probe_mean).toFixed(3), '-']);
    }
    return table(head, rows);
  },
  'table:tests': () => {
    const t = R.tests_vs_random ?? {};
    const label: Record<string, string> = { auc: 'mean exam hold over training', final_curve: 'exam hold at the end', final_exam: 'final exam', final_hard: 'final hard exam', final_probes: 'final probes' };
    const keys = Object.keys(label);
    return table(
      ['Director vs random waves', ...keys.map((k) => label[k]!)],
      ORDER.filter((k) => t[k]).map((k) => [k, ...keys.map((m) => (t[k]![m] ? `${t[k]![m]!.diff >= 0 ? '+' : ''}${t[k]![m]!.diff.toFixed(3)} <span class="dim">(${fmtP(t[k]![m]!.p)})</span>` : '-'))]),
    );
  },
  'table:dials': () =>
    table(
      ['Dial', 'Level 0 (easy)', 'Level 1 (hard)'],
      DIALS.map((d) => [DIAL_INFO[d].label, DIAL_INFO[d].easy, DIAL_INFO[d].hard]),
    ),
};

/** The playable drill: the game, a director picker, the live dials and a log of waves. */
function drillBlock(): HTMLElement {
  const box = document.createElement('div');
  box.className = 'drill';
  box.innerHTML = `
    <div class="drill-stage" id="drill-stage"></div>
    <aside class="drill-side">
      <label>player <select id="drill-player">
        <option value="you">you</option>
        <option value="agent">trained PPO agent</option>
        <option value="cpu">built-in CPU pilot</option>
      </select></label>
      <label>director <select id="drill-director">
        <option value="focus">focus (adaptive, per dial)</option>
        <option value="staircase">staircase (adaptive, one level)</option>
        <option value="random">random waves</option>
        <option value="fixed">fixed at the target</option>
      </select></label>
      <div class="drill-dials" id="drill-dials"></div>
      <div class="drill-log" id="drill-log"><span class="dim">Press Space or click the game to start. Every wave is scored by how much of its bite you keep off the core.</span></div>
    </aside>`;
  queueMicrotask(() => {
    const select = box.querySelector<HTMLSelectElement>('#drill-director')!;
    const player = box.querySelector<HTMLSelectElement>('#drill-player')!;
    // The agent acts every 4 frames, as in training; its network is fetched on first use.
    let agent: ((obs: Float32Array) => number) | undefined;
    const obs = new Float32Array(DRILL_OBS.length);
    let held: RingControls = drillControls(0);
    let frame = 0;
    const agentPilot = (s: RingState): RingControls => {
      if (frame++ % 4 === 0 && agent) {
        observeDrill(s, obs, 0);
        held = drillControls(agent(obs));
      }
      return held;
    };
    const dials = box.querySelector<HTMLDivElement>('#drill-dials')!;
    const log = box.querySelector<HTMLDivElement>('#drill-log')!;
    let restart: (() => void) | undefined;
    let seed = (Date.now() & 0xffff) + 1;
    const showDials = (levels: Record<string, number>, focus?: string) => {
      dials.innerHTML = DIALS.map((d) => {
        const v = levels[d] ?? 0;
        return `<div class="${d === focus ? 'on' : ''}"><span>${DIAL_INFO[d].label}</span><span class="bar"><i style="width:${v * 100}%"></i></span><span>${v.toFixed(1)}</span></div>`;
      }).join('');
    };
    showDials(Object.fromEntries(DIALS.map((d) => [d, 0])));
    const setup = makeRingward({
      drill: {
        director: () => makeDirector(select.value as DirectorKind, seed++),
        pilot: () => (player.value === 'agent' && agent ? agentPilot : player.value === 'cpu' ? cpuControls : undefined),
        onReady: (api) => (restart = api.restart),
        onWave: (w) => {
          showDials(w.levels, w.director.focus);
          if (w.n === 1 && w.hold === undefined) log.innerHTML = '<span class="dim">wave 1 under way</span>';
          if (w.hold === undefined) return;
          for (const n of Array.from(log.children)) if (n.tagName === 'SPAN') n.remove();
          const row = document.createElement('div');
          const verdict = w.hold >= 0.8 ? 'held' : w.hold >= 0.6 ? 'close' : 'slipped';
          row.innerHTML = `wave ${w.n}: <b class="${verdict}">${pct(w.hold)}</b> ${verdict}${w.director.focus ? ` <span class="dim">· probed ${DIAL_INFO[w.director.focus as keyof typeof DIAL_INFO].label}</span>` : ''}`;
          log.prepend(row);
        },
      },
    });
    sketch({ cols: 80, rows: 45, fontSize: 12, credits: gameCredits(), splash: false }, setup, box.querySelector<HTMLDivElement>('#drill-stage')!);
    player.addEventListener('change', async () => {
      if (player.value === 'agent' && !agent) {
        log.innerHTML = '<span class="dim">Loading the agent…</span>';
        try {
          const res = await fetch(agentUrl);
          agent = mlpPolicy((await res.json()) as MlpJson);
        } catch {
          log.innerHTML = '<span class="dim">Could not load the agent.</span>';
          player.value = 'you';
          return;
        }
      }
      log.innerHTML = `<span class="dim">${player.value === 'you' ? 'Your turn: a fresh session starts.' : 'Watching: a fresh session starts.'}</span>`;
      frame = 0;
      restart?.();
    });
    select.addEventListener('change', () => {
      log.innerHTML = '<span class="dim">New director: a fresh session starts.</span>';
      restart?.();
    });
  });
  return box;
}

// Swap each placeholder paragraph for its block.
for (const p of Array.from(doc.querySelectorAll('p'))) {
  const m = /^\{\{([a-z:]+)\}\}$/.exec(p.textContent?.trim() ?? '');
  const make = m && blocks[m[1]!];
  if (make) p.replaceWith(make());
}
if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
