import { Camera3D, type CellBuffer, type Color, drawBox, drawVoxels, type FaceNormal, type FaceStyle, flowGlyph, rgb, shade, type V3, VoxelGrid } from '../../../src';
import { type BState, CELL, type CraneState, FH, FW, MAP_H, MAP_W, PADDLE } from './rules';

/**
 * Brimswing drawing: the cistern as a floating voxel aqueduct seen from a
 * three-quarter view, the solution drawn on the glass plane inside it, the
 * cranes and paddles as 3D boxes, and flasks hanging under the floor.
 *
 * World units: one map character is one unit. The tank's map column c sits at
 * x = c + 1 (a spring tower fills x = 0), its map row r at y = TOP - 1 - r,
 * and the solution plane at z = PLANE, between the open front (z = 1) and
 * the tiled back wall (z = 2).
 */

export const WORLD_TOP = 2;
export const WORLD_BOTTOM = 40;
/** y of the tank's top edge (the bottom of the floor row is FLOOR). */
export const TOP = 13;
export const FLOOR = TOP - MAP_H;
export const PLANE = 1.5;
const GW = MAP_W + 2;

export const C = {
  hud: rgb(236, 226, 236),
  hudBg: rgb(30, 22, 42),
  dim: rgb(160, 140, 170),
  title: rgb(255, 214, 170),
  accent: rgb(150, 230, 220),
  cobalt: rgb(80, 150, 255),
  saffron: rgb(255, 196, 70),
  verdigris: rgb(90, 232, 150),
  steel: rgb(200, 196, 214),
  steelBg: rgb(66, 60, 84),
  gold: rgb(255, 214, 120),
  goldBg: rgb(110, 76, 30),
  glass: rgb(190, 220, 240),
  bad: rgb(255, 120, 110),
};

const enum Kind {
  Empty = 0,
  Stone,
  Tile,
  Floor,
  Tower,
  Beam,
}

const KIND_STYLE: Record<number, { fg: Color; bg: Color; art: string[][]; top?: string }> = {
  [Kind.Stone]: { fg: rgb(255, 224, 214), bg: rgb(214, 130, 130), art: [['    ', ' .  '], ['  . ', '    ']], top: '    ' },
  [Kind.Floor]: { fg: rgb(255, 230, 220), bg: rgb(226, 150, 136), art: [['    ', '  . '], [' .  ', '    ']], top: '    ' },
  [Kind.Tower]: { fg: rgb(240, 214, 240), bg: rgb(150, 112, 176), art: [['    ', ' [] '], ['    ', '    ']], top: '    ' },
  [Kind.Tile]: { fg: rgb(92, 104, 150), bg: rgb(40, 44, 78), art: [['    ', '    '], ['    ', '  . '], ['    ', '    ']] },
  [Kind.Beam]: { fg: rgb(255, 220, 170), bg: rgb(150, 96, 70), art: [['-  -', '-  -']], top: '    ' },
};

const hash3 = (x: number, y: number, z: number) => ((x * 73856093) ^ (y * 19349663) ^ (z * 83492791)) >>> 0;

/** Where the camera looks from: yaw around the vertical, pitch down onto the tops. */
export interface ViewAngle {
  yaw: number;
  pitch: number;
}

/** The three views Q and E step through: left three-quarter, straight on, right three-quarter. */
export const VIEWS: readonly (ViewAngle & { name: string })[] = [
  { name: 'left', yaw: -0.38, pitch: 0.4 },
  { name: 'front', yaw: 0, pitch: 0.14 },
  { name: 'right', yaw: 0.38, pitch: 0.4 },
];

/** The voxel world for a level: tank walls and ledges, the back wall, the spring tower and pillars. */
const worlds = new WeakMap<BState, VoxelGrid>();
export function worldGrid(s: BState): VoxelGrid {
  let g = worlds.get(s);
  if (g) return g;
  g = new VoxelGrid(GW, TOP + 1, 3);
  const map = s.level.map;
  // Back wall behind the water.
  g.fill(1, FLOOR, 2, MAP_W, TOP - 1, 2, Kind.Tile);
  for (let r = 0; r < MAP_H; r++) {
    for (let c = 0; c < MAP_W; c++) {
      const ch = map[r]![c]!;
      const y = TOP - 1 - r;
      if (r === MAP_H - 1) {
        // The floor is a thick trough; holes go right through it.
        if (ch === '#' || ch === ' ') g.fill(c + 1, y, 0, c + 1, y, 2, Kind.Floor);
        else g.set(c + 1, y, 2, Kind.Empty);
      } else if (ch === '#') g.fill(c + 1, y, 1, c + 1, y, 2, Kind.Stone);
    }
  }
  // Spring tower on the left, a pillar under the right end.
  g.fill(0, 0, 0, 0, TOP, 2, Kind.Tower);
  g.fill(GW - 1, 0, 1, GW - 1, FLOOR, 2, Kind.Tower);
  if (map.every((row) => row[MAP_W - 1] === '#')) g.fill(GW - 1, FLOOR, 1, GW - 1, TOP - 1, 2, Kind.Tower);
  // A beam along the top, where the cranes hang.
  g.fill(1, TOP, 2, MAP_W, TOP, 2, Kind.Beam);
  worlds.set(s, g);
  return g;
}

export function cameraFor(view: ViewAngle): Camera3D {
  const cam = new Camera3D();
  cam.yaw = view.yaw;
  cam.pitch = view.pitch;
  cam.scale = 3.5;
  cam.pivot = [GW / 2, TOP / 2, 1.5];
  cam.screenX = 40;
  cam.screenY = 22;
  return cam;
}

/** Fluid cell (x right, y down) to world point on the plane. */
export function toWorld(fx: number, fy: number, z = PLANE): V3 {
  return [fx / CELL + 1, TOP - fy / CELL, z];
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const mixRgb = (c0: Color, c1: Color, t: number): Color =>
  rgb(
    Math.round(lerp((c0 >>> 24) & 255, (c1 >>> 24) & 255, t)),
    Math.round(lerp((c0 >>> 16) & 255, (c1 >>> 16) & 255, t)),
    Math.round(lerp((c0 >>> 8) & 255, (c1 >>> 8) & 255, t)),
  );

/** Color of a solution from its share of saffron: cobalt, through verdigris, to saffron. */
export function mixColor(share: number): Color {
  return share < 0.5 ? mixRgb(C.cobalt, C.verdigris, share * 2) : mixRgb(C.verdigris, C.saffron, (share - 0.5) * 2);
}

function faceStyle(kind: number, n: FaceNormal, x: number, y: number, z: number, g: VoxelGrid): FaceStyle | undefined {
  const st = KIND_STYLE[kind] ?? KIND_STYLE[Kind.Stone]!;
  const h = hash3(x, y, z);
  let art = st.art[h % st.art.length]!;
  if (n[1] === 1) art = [st.top ?? art[0]!, st.top ?? art[1]!];
  else if (n[1] === 0 && st.top && g.get(x, y + 1, z) === Kind.Empty && kind !== Kind.Tile) art = [st.top, art[1]!];
  return { art, fg: st.fg, bg: st.bg };
}

/** Soft dusk sky with slow clouds of dashes. */
function drawSky(buf: CellBuffer, time: number, yaw: number): void {
  const top = [58, 40, 92];
  const mid = [196, 120, 150];
  const low = [250, 190, 150];
  for (let y = 0; y < buf.rows; y++) {
    const k = y / (buf.rows - 1);
    const a = k < 0.6 ? top : mid;
    const b = k < 0.6 ? mid : low;
    const t = k < 0.6 ? k / 0.6 : (k - 0.6) / 0.4;
    const bg = rgb(Math.round(lerp(a[0]!, b[0]!, t)), Math.round(lerp(a[1]!, b[1]!, t)), Math.round(lerp(a[2]!, b[2]!, t)));
    for (let x = 0; x < buf.cols; x++) buf.set(x, y, ' ', C.hud, bg);
  }
  const shift = yaw * 40;
  for (let i = 0; i < 9; i++) {
    const h = hash3(i, 3, 11);
    const len = 6 + (h % 10);
    const y = 3 + ((h >>> 5) % 34);
    const x0 = ((((h >>> 9) % 120) + time * (0.6 + (i % 3) * 0.3) - shift) % 120 + 120) % 120 - 20;
    for (let k = 0; k < len; k++) {
      const x = Math.floor(x0 + k);
      if (x < 0 || x >= buf.cols) continue;
      const i0 = buf.index(x, y);
      buf.glyph[i0] = (k === 0 || k === len - 1 ? '.' : '-').codePointAt(0)!;
      buf.fg[i0] = shade(buf.bg[i0]!, 1.35);
    }
  }
}

export interface DrawOptions {
  view: ViewAngle;
  /** Highlight this crane (mouse hover). */
  hover?: number;
  /** Seconds, for blinking. */
  time: number;
}

/** Draw the whole scene. Returns the camera used, for picking. */
export function drawWorld(buf: CellBuffer, s: BState, o: DrawOptions): Camera3D {
  const cam = cameraFor(o.view);
  drawSky(buf, o.time, o.view.yaw);
  buf.depth.fill(Infinity);
  const g = worldGrid(s);
  drawVoxels(buf, g, cam, { style: (k, n, x, y, z) => faceStyle(k, n, x, y, z, g), fog: () => 1 });
  drawSolution(buf, s, cam, o.time);
  drawGlass(buf, cam);
  drawSprings(buf, s, cam, o.time);
  s.cranes.forEach((c, i) => drawCrane(buf, s, c, i, cam, o));
  drawFlasks(buf, s, cam, o.time);
  return cam;
}

/**
 * The solution on the plane: each screen cell maps back to a point on the
 * plane (the projection of a plane is affine, so the inverse is exact) and
 * shows the liquid there: '~' on its surface, '|' where it falls, flow
 * strokes where it runs fast, spray at the edges and a colored body where it
 * rests, tinted from cobalt through verdigris to saffron by its mix.
 */
function drawSolution(buf: CellBuffer, s: BState, cam: Camera3D, time: number): void {
  const liq = s.liquid;
  const grid = liq.grid;
  const p0 = cam.project(toWorld(0, 0));
  const px = cam.project(toWorld(1, 0));
  const py = cam.project(toWorld(0, 1));
  const ax = px[0] - p0[0];
  const ay = px[1] - p0[1];
  const bx = py[0] - p0[0];
  const by = py[1] - p0[1];
  const det = ax * by - bx * ay;
  if (Math.abs(det) < 1e-9) return;
  const corners = [toWorld(0, 0), toWorld(FW, 0), toWorld(0, FH), toWorld(FW, FH)].map((w) => cam.project(w));
  const x0 = Math.max(0, Math.floor(Math.min(...corners.map((c) => c[0]))));
  const x1 = Math.min(buf.cols - 1, Math.ceil(Math.max(...corners.map((c) => c[0]))));
  const y0 = Math.max(0, Math.floor(Math.min(...corners.map((c) => c[1]))));
  const y1 = Math.min(buf.rows - 1, Math.ceil(Math.max(...corners.map((c) => c[1]))));
  // Fluid cells per screen row: look that far up for the surface.
  const rowCells = Math.max(1, Math.round(Math.abs(1 / by)));
  for (let sy = y0; sy <= y1; sy++) {
    for (let sx = x0; sx <= x1; sx++) {
      const dx = sx + 0.5 - p0[0];
      const dy = sy + 0.5 - p0[1];
      const fx = (dx * by - bx * dy) / det;
      const fy = (ax * dy - dx * ay) / det;
      if (fx < 0 || fy < 0 || fx >= FW || fy >= FH) continue;
      const cx = Math.floor(fx);
      const cy = Math.floor(fy);
      if (grid.isSolid(cx, cy)) continue;
      // The liquid in the screen cell: the fluid cells it spans.
      let n = 0;
      let tag = 0;
      for (let k = 0; k < rowCells; k++) {
        const c = liq.particlesIn(cx, cy - (rowCells >> 1) + k);
        n += c;
        if (c) tag += liq.meanTag(cx, cy - (rowCells >> 1) + k) * c;
      }
      if (n === 0) continue;
      const fill = n / (liq.perCell * rowCells);
      const share = tag / n;
      const color = mixColor(share);
      let above = 0;
      for (let k = 1; k <= rowCells; k++) above += liq.particlesIn(cx, cy - (rowCells >> 1) - k);
      const v = grid.cellVelocity(cx, cy);
      let ch: string;
      let bgK: number;
      let fgK = 1.05;
      if (fill < 0.34) {
        ch = v.y > 12 ? "'" : v.y < -6 ? ',' : '.';
        bgK = 0;
        fgK = 0.95;
      } else if (v.y > 16 && Math.abs(v.y) > Math.abs(v.x) * 1.5) {
        ch = '|';
        bgK = 0.35;
      } else if (above < fill * liq.perCell * 0.4) {
        ch = '~';
        bgK = 0.45;
        fgK = 1.25;
      } else if (Math.abs(v.x) > 12) {
        ch = flowGlyph(v.x, v.y);
        bgK = 0.55;
      } else {
        // Resting solution: a calm body with slow bubbles.
        const h = hash3(cx >> 1, cy >> 1, Math.floor(time * 1.2 + ((cx * 7 + cy * 3) % 13)));
        ch = h % 17 === 0 ? 'o' : h % 7 === 0 ? '.' : ' ';
        bgK = 0.62;
      }
      const z = p0[2] + fx * (px[2] - p0[2]) + fy * (py[2] - p0[2]);
      const under = buf.bg[buf.index(sx, sy)] ?? 0;
      buf.setDepth(sx, sy, z, ch, shade(color, fgK), bgK > 0 ? mixRgb(under, shade(color, 0.78), Math.min(0.92, bgK * 1.45)) : under);
    }
  }
}

/** The glass front: a faint frame along the tank's open front edge. */
function drawGlass(buf: CellBuffer, cam: Camera3D): void {
  const z = 1;
  const corners: V3[] = [toWorld(0, 0, z), toWorld(FW, 0, z), toWorld(FW, FH - CELL, z), toWorld(0, FH - CELL, z)];
  const edges: [number, number][] = [[0, 1], [1, 2], [3, 0]];
  for (const [i, j] of edges) line(buf, cam, corners[i]!, corners[j]!, shade(C.glass, 0.8), -0.05);
}

/** A depth-tested line of - | / \ between two world points. */
function line(buf: CellBuffer, cam: Camera3D, a: V3, b: V3, fg: Color, bias = 0, bg?: Color): void {
  const pa = cam.project(a);
  const pb = cam.project(b);
  const n = Math.max(2, Math.ceil(Math.max(Math.abs(pb[0] - pa[0]), Math.abs(pb[1] - pa[1]) * 2)) * 2);
  const ch = flowGlyph(pb[0] - pa[0], (pb[1] - pa[1]) * 2);
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const x = Math.floor(lerp(pa[0], pb[0], t));
    const y = Math.floor(lerp(pa[1], pb[1], t));
    buf.setDepth(x, y, lerp(pa[2], pb[2], t) + bias, ch, fg, bg);
  }
}

function drawSprings(buf: CellBuffer, s: BState, cam: Camera3D, time: number): void {
  for (const sp of s.springs) {
    const w = toWorld(0, sp.y, PLANE);
    const p = cam.project([w[0] - 0.15, w[1], 0.9]);
    const color = sp.dye === 'cobalt' ? C.cobalt : C.saffron;
    const open = s.valve && sp.left > 0;
    const wheel = open ? '|/-\\'[Math.floor(time * 10) % 4]! : sp.left > 0 ? '+' : 'x';
    const x = Math.round(p[0]);
    const y = Math.round(p[1]);
    buf.setDepth(x - 2, y - 1, p[2] - 1, '(', C.steel, C.steelBg);
    buf.setDepth(x - 1, y - 1, p[2] - 1, wheel, open ? color : C.steel, C.steelBg);
    buf.setDepth(x, y - 1, p[2] - 1, ')', C.steel, C.steelBg);
    buf.setDepth(x - 1, y, p[2] - 1, '=', C.steel, C.steelBg);
    buf.setDepth(x, y, p[2] - 1, sp.left > 0 ? '>' : '.', color, C.steelBg);
  }
}

/** Paddle box in world space. */
export function paddleBox(c: CraneState): { center: V3; axes: [V3, V3, V3] } {
  const [x, y, w, h] = c.rect;
  const center = toWorld(x + w / 2, y + h / 2);
  return { center, axes: [[w / 2 / CELL, 0, 0], [0, h / 2 / CELL, 0], [0, 0, 0.42]] };
}

/** Screen point of a crane's pivot, for labels and mouse picking. */
export function pivotScreen(c: CraneState, cam: Camera3D): V3 {
  return cam.project(toWorld(c.def.x * CELL, c.def.y * CELL));
}

function drawCrane(buf: CellBuffer, s: BState, c: CraneState, i: number, cam: Camera3D, o: DrawOptions): void {
  const blink = c.catching && Math.floor(o.time * 6) % 2 === 0;
  const held = c.locked || blink;
  const hover = o.hover === i;
  const pivot = toWorld(c.def.x * CELL, c.def.y * CELL);
  const [x, y, w] = c.rect;
  const end = toWorld(x + w / 2, y);
  const armFg = held ? C.gold : hover ? C.accent : C.steel;
  line(buf, cam, pivot, end, armFg, -0.6);
  const box = paddleBox(c);
  const face: FaceStyle =
    c.def.paddle === 'lid'
      ? { art: ['=#=#=#=', '#=#=#=#'], fg: held ? C.gold : C.steel, bg: held ? C.goldBg : C.steelBg }
      : { art: ['|#|', '#|#'], fg: held ? C.gold : C.steel, bg: held ? C.goldBg : C.steelBg };
  drawBox(buf, cam, box.center, box.axes, face);
  // The hub on the beam, with the crane's number on it.
  drawBox(buf, cam, pivot, [[0.3, 0, 0], [0, 0.3, 0], [0, 0, 0.6]], { art: ['(@)'], fg: armFg, bg: C.steelBg });
  const p = cam.project([pivot[0], pivot[1] + 0.5, 1.2]);
  const label = c.locked ? `${i + 1}*` : c.catching ? `${i + 1}?` : `${i + 1}`;
  buf.text(Math.round(p[0]), Math.round(p[1]) - 1, label, hover ? C.accent : held ? C.gold : C.hud);
  void s;
}

const FLASK_ART = ['  | |  ', ' /   \\ ', '|     |', '|     |', '|     |', ' \\___/ '];

function drawFlasks(buf: CellBuffer, s: BState, cam: Camera3D, time: number): void {
  for (const fl of s.flasks) {
    const top = cam.project(toWorld(fl.x0 + fl.w / 2, FH, PLANE));
    const cx = Math.round(top[0]);
    const ty = Math.round(top[1]) + 1;
    const total = fl.cobalt + fl.saffron;
    const share = total > 0 ? fl.saffron / total : 0;
    const color = total > 0 ? mixColor(share) : C.glass;
    if (fl.def.waste) {
      // A drain: a short pipe pouring into the dusk.
      const half = Math.max(1, Math.round((fl.w / CELL) * 1.5));
      for (let k = -half; k < half; k++) buf.setDepth(cx + k, ty - 1, top[2] - 0.5, k === -half ? '\\' : k === half - 1 ? '/' : '_', C.steel);
      continue;
    }
    const need = fl.def.need ?? 1;
    const k = Math.min(1, total / need);
    const spoiled = fl.full && fl.def.mix !== undefined && (share < fl.def.mix[0] || share > fl.def.mix[1]);
    const rowsBody = 4; // rows 1..4 of the art hold liquid
    const filled = k * rowsBody;
    FLASK_ART.forEach((rowArt, r) => {
      for (let j = 0; j < rowArt.length; j++) {
        const ch = rowArt[j]!;
        const x = cx - 3 + j;
        const y = ty + r;
        const inside = r >= 1 && r <= 4 && j > (r === 1 ? 1 : 0) && j < rowArt.length - (r === 1 ? 2 : 1);
        const level = rowsBody - (r - 1); // 4 at the top body row .. 1 at the bottom
        const wet = inside && filled >= level - 0.5;
        if (wet) {
          const surface = filled < level + 0.5;
          const glint = surface ? '~' : (hash3(j, r, Math.floor(time * 2)) % 7 === 0 ? 'o' : ' ');
          buf.setDepth(x, y, top[2] - 0.5, glint, shade(color, 1.1), shade(color, 0.45));
        } else if (ch !== ' ') buf.setDepth(x, y, top[2] - 0.5, ch, fl.full ? (spoiled ? C.bad : C.gold) : C.glass);
      }
    });
    if (fl.full) buf.setDepth(cx - 1, ty, top[2] - 0.6, '[', C.gold), buf.setDepth(cx, ty, top[2] - 0.6, '#', C.gold), buf.setDepth(cx + 1, ty, top[2] - 0.6, ']', C.gold);
    const label = fl.full ? (spoiled ? 'spoiled' : 'full') : `${Math.floor(k * 100)}%`;
    buf.text(cx - Math.floor(label.length / 2), ty + FLASK_ART.length, label, fl.full ? (spoiled ? C.bad : C.gold) : C.hud);
    if (fl.def.mix) {
      const want = mixColor((fl.def.mix[0] + fl.def.mix[1]) / 2);
      buf.text(cx - 2, ty + FLASK_ART.length + 1, 'mix', want);
      buf.text(cx + 1, ty + FLASK_ART.length + 1, ' ', want, want);
    }
  }
  // Drips falling from the holes.
  for (const d of s.drips) {
    const p = cam.project(toWorld(d.x, d.y, PLANE));
    buf.setDepth(Math.round(p[0]), Math.round(p[1]), p[2] - 0.4, d.vy > 9 ? '|' : "'", mixColor(d.dye));
  }
}
