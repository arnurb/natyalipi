import { type Color, Flock, type FlockEdges, PauseMenu, type SketchSetup, Trail, dcos, drawFlock, dsin, platform, rgb } from '../../src';
import { ParamPanel, wrapText } from './sim-panel';

/**
 * Flocking: a playable boids showcase. Every glyph is a bird or a fish
 * steering by three local rules (keep apart, line up, stay together), with
 * hawks to flee, rocks to swerve around, waypoints to follow and canyon
 * walls to thread. Tune the rules on sliders while it runs, and inspect one
 * boid to see its field of view and the neighbours it reacts to.
 *
 * World units are square: a column is 1 and a row is 2.
 */

export const VIEW_COLS = 55;
const PANEL_X = VIEW_COLS + 1;
const PANEL_W = 23;

export const SPECIES_COLORS: Color[] = [rgb(140, 220, 255), rgb(255, 190, 90), rgb(150, 255, 140), rgb(255, 130, 200)];

export interface Sky {
  flock: Flock;
  /** Migration waypoints, visited in turn. */
  waypoints: { x: number; y: number }[];
  waypoint: number;
  /** Boids the hawks have caught. */
  caught: number;
}

export interface SkyPreset {
  name: string;
  blurb: string;
  edges: FlockEdges;
  count: number;
  build: (s: Sky) => void;
  /** Per step: steer goals, respawn prey. */
  drive?: (s: Sky) => void;
  /** Solid cells (in world units) for canyons. */
  solid?: (w: number, h: number) => (x: number, y: number) => boolean;
}

/** Canyon walls that wind down the screen, with a few boulders in the river. */
export function canyon(w: number, h: number): (x: number, y: number) => boolean {
  return (x, y) => {
    const yy = ((y % h) + h) % h;
    const left = 7 + 5 * dsin((yy / h) * 2 * Math.PI) + 2 * dsin((yy / h) * 6 * Math.PI + 1);
    const right = w - 7 + 5 * dsin((yy / h) * 2 * Math.PI + 0.8) - 2 * dsin((yy / h) * 4 * Math.PI);
    if (x < left || x > right) return true;
    const mid = w / 2 + 6 * dsin((yy / h) * 2 * Math.PI + 0.4);
    // Two islands mid stream.
    for (const cy of [h * 0.3, h * 0.75]) {
      const dx = x - mid;
      const dy = (yy - cy) / 2.2;
      if (dx * dx + dy * dy < 9) return true;
    }
    return false;
  };
}

export const PRESETS: SkyPreset[] = [
  {
    name: 'Murmuration',
    blurb: 'One big flock on a sky that wraps around. Nobody leads: the shapes come from each bird watching a few neighbours.',
    edges: 'wrap',
    count: 120,
    build: () => {},
  },
  {
    name: 'Hawks',
    blurb: 'Two hawks (@) chase the nearest bird they can see. The flock splits, flashes and closes up behind them.',
    edges: 'steer',
    count: 110,
    build: (s) => {
      s.flock.addPredator(8, 10, 10, 6);
      s.flock.addPredator(s.flock.width - 8, s.flock.height - 10, -10, -6);
    },
    drive: (s) => {
      // New birds arrive from the edges to replace the caught ones.
      const f = s.flock;
      s.caught += f.caught.length;
      for (const c of f.caught) {
        const fromLeft = c.boid.id % 2 === 0;
        f.add(fromLeft ? 1 : f.width - 1, f.random.range(5, f.height - 5), fromLeft ? f.maxSpeed : -f.maxSpeed, 0, 0);
      }
    },
  },
  {
    name: 'Reef',
    blurb: 'Three schools of fish share a reef. Each school sticks together and gives the others room, and all swerve round the rocks.',
    edges: 'steer',
    count: 120,
    build: (s) => {
      const f = s.flock;
      f.obstacles.push({ x: 14, y: 24, r: 5 }, { x: 40, y: 20, r: 4 }, { x: 28, y: 48, r: 6 }, { x: 10, y: 70, r: 4 }, { x: 44, y: 70, r: 5 });
    },
  },
  {
    name: 'Migration',
    blurb: 'The flock flies a loop of waypoints (+). When most of it arrives, the next one lights up.',
    edges: 'steer',
    count: 90,
    build: (s) => {
      const f = s.flock;
      s.waypoints = [
        { x: 12, y: 14 },
        { x: f.width - 12, y: 26 },
        { x: f.width - 14, y: f.height - 14 },
        { x: 14, y: f.height - 24 },
      ];
      f.goals.push({ x: 12, y: 14, strength: 0.8 });
    },
    drive: (s) => {
      const f = s.flock;
      const wp = s.waypoints[s.waypoint]!;
      let near = 0;
      for (const b of f.boids) if ((b.x - wp.x) ** 2 + (b.y - wp.y) ** 2 < 14 * 14) near++;
      if (near > f.boids.length * 0.4) {
        s.waypoint = (s.waypoint + 1) % s.waypoints.length;
        Object.assign(f.goals[0]!, s.waypoints[s.waypoint]!);
      }
    },
  },
  {
    name: 'Canyon',
    blurb: 'Birds thread a winding canyon that wraps top to bottom, looking ahead to turn before the walls and parting round the islands.',
    edges: 'wrap',
    count: 80,
    build: (s) => s.flock.goals.push({ x: s.flock.width / 2, y: -1000, strength: 0.25 }),
    solid: canyon,
  },
];

/** A fresh sky for preset i. */
export function newSky(i: number, height = 90, seed = 7): Sky {
  const pr = PRESETS[i]!;
  const solid = pr.solid?.(VIEW_COLS, height);
  const flock = new Flock({ width: VIEW_COLS, height, edges: pr.edges, seed: seed + i, solid });
  const s: Sky = { flock, waypoints: [], waypoint: 0, caught: 0 };
  pr.build(s);
  if (i === 2) {
    // Reef: three schools, each starting in its own corner.
    for (let k = 0; k < 3; k++) flock.spawn(pr.count / 3, { species: k, x: k * 18 + 2, y: 30 + k * 10, w: 14, h: 20 });
  } else {
    flock.spawn(pr.count);
  }
  return s;
}

export const TOOLS = ['lure', 'scare', 'rock', 'hawk'] as const;
export type Tool = (typeof TOOLS)[number];

export const flocking: SketchSetup = (g) => {
  g.input.bind('tool', ['Tab']);
  g.input.bind('trails', ['KeyT']);
  g.input.bind('inspect', ['KeyI']);
  g.input.bind('run', ['Space']);
  g.input.bind('reset', ['KeyR']);
  for (let i = 0; i < PRESETS.length; i++) g.input.bind(`preset${i}`, [`Digit${i + 1}`]);
  const pause = new PauseMenu({ credits: g.credits, cols: g.cols, rows: g.rows, restart: true, titleLabel: 'Reset sky' });

  const H = g.rows * 2;
  let presetIx = 0;
  let sky = newSky(0, H);
  let toolIx = 0;
  let running = true;
  let trailsOn = true;
  let inspect = false;
  let auto = true;
  let autoClock = 0;
  let stepMs = 0;
  const trail = new Trail(VIEW_COLS, g.rows);
  /** Goal that follows the pointer while lure or scare is held. */
  const hand = { x: 0, y: 0, strength: 0, radius: 26 };

  const load = (i: number) => {
    presetIx = (i + PRESETS.length) % PRESETS.length;
    sky = newSky(presetIx, H);
    trail.clear();
  };

  const f = () => sky.flock;
  const panel = new ParamPanel(
    [
      { label: 'apart', min: 0, max: 5, step: 0.1, get: () => f().separation, set: (v) => (f().separation = v) },
      { label: 'align', min: 0, max: 5, step: 0.1, get: () => f().alignment, set: (v) => (f().alignment = v) },
      { label: 'gather', min: 0, max: 5, step: 0.1, get: () => f().cohesion, set: (v) => (f().cohesion = v) },
      { label: 'sight', min: 2, max: 30, step: 1, get: () => f().perception, set: (v) => (f().perception = v) },
      { label: 'view', min: 30, max: 360, step: 10, get: () => Math.round((f().viewAngle * 180) / Math.PI), set: (v) => (f().viewAngle = (v * Math.PI) / 180), format: (v) => `${Math.round(v)}°` },
      { label: 'speed', min: 4, max: 50, step: 1, get: () => f().maxSpeed, set: (v) => ((f().maxSpeed = v), (f().minSpeed = Math.min(f().minSpeed, v))) },
      { label: 'flee', min: 0, max: 10, step: 0.5, get: () => f().flee, set: (v) => (f().flee = v) },
      {
        label: 'birds',
        min: 0,
        max: 300,
        step: 10,
        get: () => f().boids.length,
        set: (v) => {
          const fl = f();
          if (fl.boids.length < v) fl.spawn(v - fl.boids.length, { species: 0 });
          while (fl.boids.length > v) fl.remove(fl.boids[fl.boids.length - 1]!);
        },
      },
    ],
    PANEL_X,
    18,
    PANEL_W,
  );

  g.update = (dt) => {
    if (pause.open) {
      const a = pause.update(g);
      if (a === 'restart' || a === 'title') load(presetIx);
      return;
    }
    if (g.pressed('pause')) return pause.show();
    for (let i = 0; i < PRESETS.length; i++) if (g.pressed(`preset${i}`)) (load(i), (auto = false));
    if (g.pressed('tool')) toolIx = (toolIx + 1) % TOOLS.length;
    if (g.pressed('trails')) (trailsOn = !trailsOn), trail.clear();
    if (g.pressed('inspect')) inspect = !inspect;
    if (g.pressed('reset')) load(presetIx);
    if (g.pressed('run')) running = !running;
    if (panel.update(g, dt)) auto = false;

    const fl = f();
    const p = g.pointer;
    if (p.pressed && p.inside && p.x >= PANEL_X) {
      const row = Math.floor(p.y) - 3;
      if (row >= 0 && row < PRESETS.length) (load(row), (auto = false));
    }
    const inView = p.inside && p.x >= 0 && p.x < VIEW_COLS && p.y >= 0 && p.y < g.rows;
    const wx = p.x;
    const wy = p.y * 2;
    const tool = TOOLS[toolIx]!;
    // Lure and scare: a goal that follows the pointer while the button is held.
    const gi = fl.goals.indexOf(hand);
    const holding = inView && p.down && (tool === 'lure' || tool === 'scare');
    if (holding) {
      auto = false;
      hand.x = wx;
      hand.y = wy;
      hand.strength = tool === 'lure' ? 2.2 : -5;
      if (gi < 0) fl.goals.push(hand);
    } else if (gi >= 0) {
      fl.goals.splice(gi, 1);
    }
    if (inView && p.pressed && tool === 'rock') (fl.obstacles.push({ x: wx, y: wy, r: 3.5 }), (auto = false));
    if (inView && p.pressed && tool === 'hawk') (fl.addPredator(wx, wy, 0, 0), (auto = false));
    if (inView && p.rightPressed) {
      auto = false;
      // Right click removes the rock or hawk under the pointer.
      const rock = fl.obstacles.findIndex((o) => (o.x - wx) ** 2 + (o.y - wy) ** 2 < (o.r + 1) ** 2);
      if (rock >= 0) fl.obstacles.splice(rock, 1);
      else {
        const hawk = fl.predators.find((h) => (h.x - wx) ** 2 + (h.y - wy) ** 2 < 25);
        if (hawk) fl.removePredator(hawk);
      }
    }

    if (auto) {
      autoClock += dt;
      if (autoClock > 14) {
        autoClock = 0;
        load(presetIx + 1);
      }
    }

    if (running) {
      const t0 = platform.now();
      PRESETS[presetIx]!.drive?.(sky);
      fl.step(dt);
      if (trailsOn) {
        trail.fade(0.88);
        trail.markFlock(fl, SPECIES_COLORS, {}, 0.4);
      }
      stepMs = stepMs * 0.9 + (platform.now() - t0) * 0.1;
    }
  };

  g.draw = () => {
    g.clear();
    const fl = f();
    const solid = fl.solid;
    if (solid) {
      // Canyon walls: sample the middle of each cell.
      for (let y = 0; y < g.rows; y++) {
        for (let x = 0; x < VIEW_COLS; x++) {
          if (!solid(x + 0.5, y * 2 + 1)) continue;
          const edge = !solid(x - 0.5, y * 2 + 1) || !solid(x + 1.5, y * 2 + 1);
          g.char(x, y, edge ? '%' : ':', edge ? rgb(170, 130, 95) : rgb(95, 72, 55), rgb(38, 28, 22));
        }
      }
    }
    if (trailsOn) trail.draw(g.buffer);
    if (presetIx === 3) {
      sky.waypoints.forEach((w, i) => g.char(w.x, w.y / 2, '+', i === sky.waypoint ? rgb(255, 240, 120) : rgb(80, 80, 90)));
    }
    let inspected = fl.boids[0];
    if (inspect && inspected) {
      // The inspected boid's sight: a ring of dots at its perception radius, its neighbours in white.
      const r = fl.perception;
      for (let k = 0; k < 64; k++) {
        const a = (k / 64) * 2 * Math.PI;
        g.char(inspected.x + r * dcos(a), (inspected.y + r * dsin(a)) / 2, '.', rgb(255, 230, 120));
      }
    } else {
      inspected = undefined;
    }
    drawFlock(g.buffer, fl, { colors: SPECIES_COLORS, obstacle: { glyph: '#', fg: rgb(120, 140, 160), bg: rgb(30, 38, 48) } });
    if (inspected) {
      for (const n of fl.neighborsOf(inspected)) g.char(n.x, n.y / 2, g.buffer.getGlyph(Math.floor(n.x), Math.floor(n.y / 2)), rgb(255, 255, 255));
      g.char(inspected.x, inspected.y / 2, 'O', rgb(255, 230, 120));
    }
    const p = g.pointer;
    if (p.inside && p.x < VIEW_COLS) g.char(p.x, p.y, '+', rgb(255, 255, 255));

    // Panel.
    const bg = rgb(12, 14, 18);
    const dim = rgb(110, 115, 130);
    g.rect(VIEW_COLS, 0, g.cols - VIEW_COLS, g.rows, ' ', dim, bg);
    for (let y = 0; y < g.rows; y++) g.char(VIEW_COLS, y, '│', rgb(40, 44, 54), bg);
    g.text(PANEL_X + 1, 1, 'FLOCKING', rgb(140, 220, 255), bg);
    PRESETS.forEach((s, i) => {
      const on = i === presetIx;
      g.text(PANEL_X, 3 + i, `${on ? '>' : ' '}${i + 1} ${s.name}`.padEnd(g.cols - PANEL_X), on ? rgb(255, 255, 255) : dim, on ? rgb(40, 46, 60) : bg);
    });
    wrapText(g, PRESETS[presetIx]!.blurb, PANEL_X + 1, 9, PANEL_W - 1, rgb(160, 165, 180), bg);
    g.text(PANEL_X + 1, 16, 'Tab', rgb(150, 190, 255), bg);
    g.text(PANEL_X + 5, 16, 'tool', dim, bg);
    g.text(PANEL_X + 11, 16, TOOLS[toolIx]!, rgb(200, 205, 215), bg);
    panel.draw(g, bg);
    let y = 27;
    const pol = Math.round(fl.polarization() * 100);
    g.text(PANEL_X + 1, y++, `${running ? 'running' : 'paused '}  ${platform.hasFrames() ? stepMs.toFixed(2) : '-'} ms`, dim, bg);
    g.text(PANEL_X + 1, y++, `in step ${String(pol).padStart(3)}%  hawks ${fl.predators.length}`, dim, bg);
    if (presetIx === 1) g.text(PANEL_X + 1, y, `caught ${sky.caught}`, dim, bg);
    y += 2;
    const keys = [
      ['drag', toolHelp[TOOLS[toolIx]!]],
      ['right clk', 'remove'],
      ['1-5', 'preset'],
      ['up/down', 'pick slider'],
      ['lt/rt', 'adjust'],
      [`T ${trailsOn ? '*' : ' '}`, 'trails'],
      [`I ${inspect ? '*' : ' '}`, 'inspect'],
      ['Space', 'pause'],
      ['R', 'reset'],
    ];
    for (const [k, v] of keys) {
      if (y >= g.rows) break;
      g.text(PANEL_X + 1, y, k!, rgb(150, 190, 255), bg);
      g.text(PANEL_X + 11, y++, v!, dim, bg);
    }
    pause.draw(g.buffer);
  };
};

const toolHelp: Record<Tool, string> = {
  lure: 'lure flock',
  scare: 'scare flock',
  rock: 'place rock',
  hawk: 'add hawk',
};
