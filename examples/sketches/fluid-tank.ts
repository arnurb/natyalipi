import { type Color, Fluid, type FluidView, PauseMenu, type SketchSetup, dcos, drawFluid, dsin, hsl, platform, rgb } from '../../src';
import { ParamPanel, wrapText } from './sim-panel';

/**
 * Fluid tank: a playable stable-fluids showcase. Ink, smoke and wind swirl
 * through a grid of glyphs; drag to pour ink and stir, draw walls for the
 * flow to wrap around, and switch the view to see what the solver sees:
 * velocity as - | \ /, curl as red and blue spin, pressure.
 *
 * The fluid grid is square: 55 cells across and two fluid cells per screen
 * row, so a 55 x 45 view holds 55 x 90 cells.
 */

export const VIEW_COLS = 55;
const PANEL_X = VIEW_COLS + 1;
const PANEL_W = 23;

export interface Tank {
  fluid: Fluid;
  /** Preset strength knob: jet, burner or wind speed. */
  flow: number;
  /** Floating debris carried by the flow (cells). */
  bits: { x: number; y: number }[];
}

export interface TankPreset {
  name: string;
  blurb: string;
  setup: (f: Fluid) => void;
  /** Feed the tank each step: jets, burners, inflow. */
  drive: (t: Tank, dt: number) => void;
  vorticity: number;
  viscosity: number;
  fade: number;
  buoyancy: number;
  flow: number;
  bits?: number;
}

const ORANGE = rgb(255, 130, 40);
const CYAN = rgb(40, 200, 255);
const MAGENTA = rgb(240, 60, 200);

export const PRESETS: TankPreset[] = [
  {
    name: 'Ink jets',
    blurb: 'Three swaying jets of ink meet in a closed tank and curl into each other.',
    vorticity: 5,
    viscosity: 0,
    fade: 0.18,
    buoyancy: 0,
    flow: 34,
    setup: (f) => f.setEdges({ left: 'wall', right: 'wall', top: 'wall', bottom: 'wall' }),
    drive: ({ fluid: f, flow }) => {
      const t = f.time;
      const a = 0.55 * dsin(t * 0.9);
      f.setVelocity(3, f.height * 0.68, 2.5, flow * dcos(a), flow * dsin(a));
      f.addDye(3, f.height * 0.68, 2.5, ORANGE, 0.5);
      const b = 0.5 * dsin(t * 0.7 + 1.3);
      f.setVelocity(f.width - 3, f.height * 0.3, 2.5, -flow * dcos(b), flow * dsin(b));
      f.addDye(f.width - 3, f.height * 0.3, 2.5, CYAN, 0.5);
      const c = 0.4 * dsin(t * 0.5 + 2.1);
      f.setVelocity(f.width / 2, f.height - 3, 2.5, flow * dsin(c), -flow * dcos(c));
      f.addDye(f.width / 2, f.height - 3, 2.5, MAGENTA, 0.45);
    },
  },
  {
    name: 'Smoke',
    blurb: 'Hot smoke is lighter than air: it rises from three burners, rolls round a grate and up the chimney.',
    vorticity: 2,
    viscosity: 0,
    fade: 0.08,
    buoyancy: 60,
    flow: 1,
    setup: (f) => {
      // Open at the bottom too, like a chimney: fresh air is drawn in under the burners.
      f.setEdges({ left: 'wall', right: 'wall', top: 'open', bottom: 'open' });
      for (let x = 8; x < f.width - 6; x += 10) f.solidRect(x, f.height * 0.4, 4, 2);
      f.solidCircle(f.width * 0.32, f.height * 0.7, 3);
    },
    drive: ({ fluid: f, flow }) => {
      const t = f.time;
      const burners: [number, Color][] = [
        [f.width * 0.18, rgb(255, 150, 60)],
        [f.width * 0.5, rgb(255, 80, 40)],
        [f.width * 0.82, rgb(190, 195, 215)],
      ];
      burners.forEach(([x, color], i) => {
        // Flames lick: each burner pulses on its own beat.
        const pulse = 0.6 + 0.4 * dsin(t * (3 + i * 1.7) + i * 2);
        const bx = x + 1.5 * dsin(t * 1.3 + i);
        f.addDye(bx, f.height - 6, 2.5, color, 0.25 * pulse * flow);
        f.setVelocity(bx, f.height - 6, 2.5, 0, -30 * pulse * flow);
      });
    },
  },
  {
    name: 'Wind tunnel',
    blurb: 'Wind blows in from the left past a post. Eddies peel off each side in turn: a vortex street. Try the curl view (V).',
    vorticity: 2.5,
    viscosity: 0,
    fade: 0.5,
    buoyancy: 0,
    flow: 30,
    bits: 14,
    setup: (f) => {
      f.setEdges({ left: 'open', right: 'open', top: 'wall', bottom: 'wall' });
      // A hair off centre, so the wake picks a side to start shedding from.
      f.solidCircle(13, f.height / 2 + 0.6, 5);
    },
    drive: ({ fluid: f, flow }) => {
      for (let y = 0; y < f.height; y++) f.setVelocity(0.5, y + 0.5, 1.5, flow, 0);
      for (let y = 5, i = 0; y < f.height; y += 8, i++) f.addDye(1, y, 1.2, i % 2 ? CYAN : ORANGE, 0.035);
    },
  },
  {
    name: 'Paint',
    blurb: 'Still water and no fade: drag to pour ink and stir. Colors mix where they meet. C changes the ink.',
    vorticity: 3,
    viscosity: 0,
    fade: 0,
    buoyancy: 0,
    flow: 1,
    setup: (f) => f.setEdges({ left: 'wall', right: 'wall', top: 'wall', bottom: 'wall' }),
    drive: () => {},
  },
  {
    name: 'Baffles',
    blurb: 'Water pumped in at bottom left winds through the baffles to the top right, carrying debris. Draw walls to reroute it.',
    vorticity: 2,
    viscosity: 0,
    fade: 0.2,
    buoyancy: 0,
    flow: 24,
    bits: 18,
    setup: (f) => {
      f.setEdges({ left: 'open', right: 'open', top: 'wall', bottom: 'wall' });
      const H = f.height;
      [11, 22, 33, 44].forEach((x, i) => (i % 2 === 0 ? f.solidRect(x, 0, 3, H * 0.75) : f.solidRect(x, H * 0.25, 3, H * 0.75 + 1)));
      // The inlet is the bottom of the left edge and the outlet the top of the right edge.
      f.solidRect(0, 0, 1, H * 0.8);
      f.solidRect(f.width - 1, H * 0.2, 1, H);
    },
    drive: ({ fluid: f, flow }) => {
      const t = f.time;
      for (let y = Math.ceil(f.height * 0.8) + 1; y < f.height; y++) f.setVelocity(0.5, y + 0.5, 1.5, flow, 0);
      f.addDye(2, f.height * 0.9, 3, hsl((t * 0.05) % 1, 0.9, 0.55), 0.3);
    },
  },
];

export const TOOLS = ['ink', 'push', 'wall', 'erase'] as const;
export type Tool = (typeof TOOLS)[number];
export const VIEWS: FluidView[] = ['dye', 'velocity', 'curl', 'pressure'];
export const INKS: { name: string; color: Color | 'rainbow' }[] = [
  { name: 'rainbow', color: 'rainbow' },
  { name: 'amber', color: ORANGE },
  { name: 'cyan', color: CYAN },
  { name: 'magenta', color: MAGENTA },
  { name: 'lime', color: rgb(140, 255, 60) },
  { name: 'white', color: rgb(235, 235, 245) },
];

/** A fresh tank for preset i. */
export function newTank(i: number, height = 90): Tank {
  const pr = PRESETS[i]!;
  const fluid = new Fluid({ width: VIEW_COLS, height, vorticity: pr.vorticity, viscosity: pr.viscosity, fade: pr.fade, buoyancy: pr.buoyancy, iterations: 24 });
  pr.setup(fluid);
  const t: Tank = { fluid, flow: pr.flow, bits: [] };
  for (let k = 0; k < (pr.bits ?? 0); k++) t.bits.push(spawnBit(t, k));
  return t;
}

function spawnBit(t: Tank, k: number): { x: number; y: number } {
  const f = t.fluid;
  // Debris enters where the flow comes from.
  if (f.isSolid(0, 2)) return { x: 2 + (k % 3), y: f.height * 0.82 + ((k * 7) % Math.floor(f.height * 0.16)) };
  return { x: 1 + (k % 3), y: 3 + ((k * 37) % (f.height - 6)) };
}

export const fluidTank: SketchSetup = (g) => {
  g.input.bind('view', ['KeyV']);
  g.input.bind('tool', ['Tab']);
  g.input.bind('ink', ['KeyC']);
  g.input.bind('run', ['Space']);
  g.input.bind('step', ['KeyN']);
  g.input.bind('reset', ['KeyR']);
  g.input.bind('bits', ['KeyB']);
  g.input.bind('clearDye', ['KeyX']);
  for (let i = 0; i < PRESETS.length; i++) g.input.bind(`preset${i}`, [`Digit${i + 1}`]);
  const pause = new PauseMenu({ credits: g.credits, cols: g.cols, rows: g.rows, restart: true, titleLabel: 'Reset tank' });

  const H = g.rows * 2;
  let presetIx = 0;
  let tank = newTank(0, H);
  let view = 0;
  let toolIx = 0;
  let inkIx = 0;
  let brush = 3;
  let running = true;
  let stepOnce = false;
  let showBits = true;
  let auto = true;
  let autoClock = 0;
  let stepMs = 0;
  let last: { x: number; y: number } | undefined;

  const load = (i: number) => {
    presetIx = (i + PRESETS.length) % PRESETS.length;
    tank = newTank(presetIx, H);
    last = undefined;
  };

  const panel = new ParamPanel(
    [
      { label: 'swirl', min: 0, max: 15, step: 0.5, get: () => tank.fluid.vorticity, set: (v) => (tank.fluid.vorticity = v) },
      { label: 'thick', min: 0, max: 3, step: 0.1, get: () => tank.fluid.viscosity, set: (v) => (tank.fluid.viscosity = v) },
      { label: 'fade', min: 0, max: 1, step: 0.05, get: () => tank.fluid.fade, set: (v) => (tank.fluid.fade = v) },
      { label: 'lift', min: -10, max: 30, step: 1, get: () => tank.fluid.buoyancy, set: (v) => (tank.fluid.buoyancy = v) },
      { label: 'flow', min: 0, max: 2, step: 0.1, get: () => tank.flow / PRESETS[presetIx]!.flow, set: (v) => (tank.flow = v * PRESETS[presetIx]!.flow) },
      { label: 'brush', min: 1, max: 8, step: 0.5, get: () => brush, set: (v) => (brush = v) },
      { label: 'solver', min: 2, max: 60, step: 2, get: () => tank.fluid.iterations, set: (v) => (tank.fluid.iterations = v) },
    ],
    PANEL_X,
    20,
    PANEL_W,
  );

  const inkColor = (): Color => {
    const c = INKS[inkIx]!.color;
    return c === 'rainbow' ? hsl((tank.fluid.time * 0.12) % 1, 0.95, 0.55) : c;
  };

  /** Apply the current tool at sim point (x, y), moving by (dx, dy) since last step. */
  const paint = (tool: Tool, x: number, y: number, dx: number, dy: number, dt: number) => {
    const f = tank.fluid;
    const cap = 160;
    const vx = Math.max(-cap, Math.min(cap, (dx / dt) * 0.7));
    const vy = Math.max(-cap, Math.min(cap, (dy / dt) * 0.7));
    if (tool === 'ink' || tool === 'push') f.addForce(x, y, brush, vx, vy);
    if (tool === 'ink') f.addDye(x, y, brush, inkColor(), 0.9);
    if (tool === 'wall' || tool === 'erase') {
      // Stamp along the drag so fast strokes leave no gaps.
      const n = Math.max(1, Math.ceil(Math.sqrt(dx * dx + dy * dy)));
      for (let k = 0; k < n; k++) f.solidCircle(x - (dx * k) / n, y - (dy * k) / n, brush * 0.6, tool === 'wall');
    }
  };

  g.update = (dt) => {
    if (pause.open) {
      const a = pause.update(g);
      if (a === 'restart' || a === 'title') load(presetIx);
      return;
    }
    if (g.pressed('pause')) return pause.show();
    for (let i = 0; i < PRESETS.length; i++) if (g.pressed(`preset${i}`)) (load(i), (auto = false));
    if (g.pressed('view')) view = (view + 1) % VIEWS.length;
    if (g.pressed('tool')) toolIx = (toolIx + 1) % TOOLS.length;
    if (g.pressed('ink')) inkIx = (inkIx + 1) % INKS.length;
    if (g.pressed('reset')) load(presetIx);
    if (g.pressed('bits')) showBits = !showBits;
    if (g.pressed('clearDye')) for (const c of [tank.fluid.r, tank.fluid.g, tank.fluid.b]) c.fill(0);
    if (g.pressed('run')) running = !running;
    if (g.pressed('step')) (running = false), (stepOnce = true);
    if (panel.update(g, dt)) auto = false;

    const p = g.pointer;
    // Panel: click a preset name to load it.
    if (p.pressed && p.inside && p.x >= PANEL_X) {
      const row = Math.floor(p.y) - 3;
      if (row >= 0 && row < PRESETS.length) (load(row), (auto = false));
    }
    const inView = p.inside && p.x >= 0 && p.x < VIEW_COLS && p.y >= 0 && p.y < g.rows;
    const sx = p.x;
    const sy = p.y * 2;
    if ((p.down || p.rightDown) && inView) {
      auto = false;
      const dx = last ? sx - last.x : 0;
      const dy = last ? sy - last.y : 0;
      paint(p.rightDown ? 'push' : TOOLS[toolIx]!, sx, sy, dx, dy, dt);
      last = { x: sx, y: sy };
    } else {
      last = undefined;
    }

    if (auto) {
      autoClock += dt;
      if (autoClock > 14) {
        autoClock = 0;
        load(presetIx + 1);
      }
      // In the paint tank, an invisible hand draws loops so there is something to see.
      if (presetIx === 3) {
        const t = tank.fluid.time;
        const f = tank.fluid;
        const x = f.width / 2 + f.width * 0.32 * dsin(t * 0.9);
        const y = f.height / 2 + f.height * 0.3 * dsin(t * 1.3 + 0.5);
        const vx = f.width * 0.32 * 0.9 * dcos(t * 0.9);
        const vy = f.height * 0.3 * 1.3 * dcos(t * 1.3 + 0.5);
        f.addForce(x, y, 3, vx * 0.7, vy * 0.7);
        f.addDye(x, y, 3, hsl((t * 0.12) % 1, 0.95, 0.55), 0.35);
      }
    }

    if (running || stepOnce) {
      const t0 = platform.now();
      PRESETS[presetIx]!.drive(tank, dt);
      tank.fluid.step(dt);
      if (showBits) {
        tank.bits.forEach((b, k) => {
          tank.fluid.advect(b, dt);
          const f = tank.fluid;
          // Debris that leaves through an open edge (or gets stuck in the still corners) starts again.
          if (b.x >= f.width - 1.2 || b.y <= 0.5 || f.speed(b.x, b.y) < 0.3) Object.assign(b, spawnBit(tank, k + Math.floor(f.time * 7)));
        });
      }
      stepMs = stepMs * 0.9 + (platform.now() - t0) * 0.1;
      stepOnce = false;
    }
  };

  g.draw = () => {
    g.clear();
    const f = tank.fluid;
    drawFluid(g.buffer, f, { view: VIEWS[view] });
    if (showBits) for (const b of tank.bits) g.char(b.x, b.y / 2, 'o', rgb(255, 240, 170));
    const p = g.pointer;
    if (p.inside && p.x < VIEW_COLS) g.char(p.x, p.y, '+', rgb(255, 255, 255));

    // Panel.
    const bg = rgb(12, 14, 18);
    const dim = rgb(110, 115, 130);
    const hi = rgb(120, 210, 255);
    g.rect(VIEW_COLS, 0, g.cols - VIEW_COLS, g.rows, ' ', dim, bg);
    for (let y = 0; y < g.rows; y++) g.char(VIEW_COLS, y, '│', rgb(40, 44, 54), bg);
    g.text(PANEL_X + 1, 1, 'FLUID TANK', hi, bg);
    PRESETS.forEach((s, i) => {
      const on = i === presetIx;
      g.text(PANEL_X, 3 + i, `${on ? '>' : ' '}${i + 1} ${s.name}`.padEnd(g.cols - PANEL_X), on ? rgb(255, 255, 255) : dim, on ? rgb(40, 46, 60) : bg);
    });
    wrapText(g, PRESETS[presetIx]!.blurb, PANEL_X + 1, 9, PANEL_W - 1, rgb(160, 165, 180), bg);
    const row = (y: number, k: string, label: string, v: string, color: Color = rgb(200, 205, 215)) => {
      g.text(PANEL_X + 1, y, k, rgb(150, 190, 255), bg);
      g.text(PANEL_X + 5, y, label, dim, bg);
      g.text(PANEL_X + 11, y, v, color, bg);
    };
    row(16, 'V', 'view', VIEWS[view]!);
    row(17, 'Tab', 'tool', TOOLS[toolIx]!);
    const ink = INKS[inkIx]!;
    row(18, 'C', 'ink', ink.name, ink.color === 'rainbow' ? inkColor() : ink.color);
    panel.draw(g, bg);
    let y = 28;
    // Wall-clock time differs run to run, so headless runs (tests, golden frames) show a placeholder.
    g.text(PANEL_X + 1, y++, `${running ? 'running' : 'paused '}  ${platform.hasFrames() ? stepMs.toFixed(1) : '-'} ms`, dim, bg);
    g.text(PANEL_X + 1, y++, `dye ${f.totalDye().toFixed(0).padStart(5)}  cells ${f.width}x${f.height}`, dim, bg);
    y++;
    const keys = [
      ['drag', 'use tool'],
      ['right drag', 'push'],
      ['1-5', 'preset'],
      ['up/down', 'pick slider'],
      ['lt/rt', 'adjust'],
      ['Space N', 'pause, step'],
      ['X', 'clear ink'],
      [`B ${showBits ? '*' : ' '}`, 'debris'],
      ['R', 'reset'],
    ];
    for (const [k, v] of keys) {
      if (y >= g.rows) break;
      g.text(PANEL_X + 1, y, k!, rgb(150, 190, 255), bg);
      g.text(PANEL_X + 12, y++, v!, dim, bg);
    }
    pause.draw(g.buffer);
  };
};

/** The same tank a game would build: exported for tests. */
export function runTank(i: number, steps: number, dt = 1 / 60): Tank {
  const t = newTank(i);
  for (let s = 0; s < steps; s++) {
    PRESETS[i]!.drive(t, dt);
    t.fluid.step(dt);
  }
  return t;
}

