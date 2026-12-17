import { Camera3D, type CellBuffer, type Color, drawBox, type FaceStyle, fillQuad, rgb, shoulderLight, type V3 } from '../../../src';
import { BALL_R, BASE, CUP_R, type Course, type GState, HUB_R, POST_R, spinnerAngle, Tile, WALL_H } from './rules';

/**
 * Dimple drawing: the hole as a floating slab of turf seen from an orbiting
 * three-quarter camera. Every tile top is a textured quad (ramps tilt), cliff
 * and wall sides are drawn where a neighbour is lower, and the ball, cup,
 * flag, posts and sweepers are placed in 3D with the depth buffer sorting
 * them out.
 */

export const C = {
  hud: rgb(230, 238, 226),
  hudBg: rgb(18, 30, 26),
  dim: rgb(140, 170, 150),
  title: rgb(250, 236, 160),
  accent: rgb(140, 230, 200),
  ball: rgb(255, 255, 255),
  ghost: rgb(200, 200, 230),
  aim: rgb(255, 240, 150),
  flag: rgb(255, 90, 80),
  sky: rgb(14, 22, 30),
  star: rgb(70, 90, 110),
  good: rgb(150, 240, 150),
  bad: rgb(255, 130, 110),
  meter: rgb(255, 200, 90),
};

const STYLE = {
  green: { art: ["'   ", '  . '], fg: rgb(110, 196, 112), bg: rgb(36, 112, 54) },
  green2: { art: ['  ` ', ".   "], fg: rgb(110, 196, 112), bg: rgb(42, 124, 60) },
  ramp: { art: ['-  -', ' -- '], fg: rgb(130, 206, 120), bg: rgb(46, 120, 58) },
  sand: { art: [': .:', '.: :'], fg: rgb(236, 214, 150), bg: rgb(176, 146, 88) },
  water: { art: ['~  ~', '  ~ '], fg: rgb(130, 190, 255), bg: rgb(30, 74, 150) },
  water2: { art: [' ~  ', '~  ~'], fg: rgb(130, 190, 255), bg: rgb(30, 74, 150) },
  wallTop: { art: ['    ', ' .  '], fg: rgb(150, 130, 110), bg: rgb(222, 214, 196) },
  wallSide: { art: ['_   '], fg: rgb(176, 112, 74), bg: rgb(140, 82, 52) },
  cliff: { art: ['.  :', ' :  '], fg: rgb(120, 92, 70), bg: rgb(72, 52, 40) },
  bank: { art: ['""""', '    '], fg: rgb(120, 200, 110), bg: rgb(60, 96, 46) },
  cup: { art: ['  '], fg: rgb(20, 20, 20), bg: rgb(8, 12, 8) },
  post: { art: ['()'], fg: rgb(255, 190, 120), bg: rgb(170, 90, 50) },
  bar: { art: ['=='], fg: rgb(255, 230, 120), bg: rgb(150, 110, 40) },
  hub: { art: ['[]'], fg: rgb(240, 240, 255), bg: rgb(90, 90, 120) },
} satisfies Record<string, FaceStyle>;

/** The camera's orbit: yaw around the hole, pitch down onto it, scale and pivot (eased toward their targets by the game). */
export interface View {
  yaw: number;
  pitch: number;
  scale: number;
  pivot: V3;
}

/** Screen rows the course may use (the HUD takes the top row and bottom three). */
export const WORLD_TOP = 1;
export const WORLD_BOTTOM = 41;

export function camera(v: View, cols: number): Camera3D {
  const cam = new Camera3D();
  cam.yaw = v.yaw;
  cam.pitch = v.pitch;
  cam.scale = v.scale;
  cam.pivot = v.pivot;
  cam.screenX = cols / 2;
  cam.screenY = (WORLD_TOP + WORLD_BOTTOM) / 2;
  return cam;
}

/** Scale and pivot that fit the whole hole on screen at this yaw and pitch. */
export function fitHole(course: Course, yaw: number, pitch: number, cols: number): { scale: number; pivot: V3 } {
  const cam = new Camera3D();
  cam.yaw = yaw;
  cam.pitch = pitch;
  cam.scale = 1;
  cam.pivot = [0, 0, 0];
  let x0 = Infinity;
  let x1 = -Infinity;
  let y0 = Infinity;
  let y1 = -Infinity;
  for (const x of [0, course.w]) {
    for (const z of [0, course.d]) {
      for (const y of [BASE, course.top + 0.5]) {
        const p = cam.project([x, y, z]);
        x0 = Math.min(x0, p[0]);
        x1 = Math.max(x1, p[0]);
        y0 = Math.min(y0, p[1]);
        y1 = Math.max(y1, p[1]);
      }
    }
  }
  const scale = Math.max(2, Math.min(7, (cols - 6) / (x1 - x0), (WORLD_BOTTOM - WORLD_TOP - 2) / (y1 - y0)));
  return { scale, pivot: [course.w / 2, (BASE + course.top) / 2, course.d / 2] };
}

/** Screen cell to the point on the horizontal plane y = h (for mouse aiming). */
export function unproject(cam: Camera3D, sx: number, sy: number, h: number): { x: number; z: number } {
  const a = (sx - cam.screenX) / cam.scale;
  const up = -((sy - cam.screenY) * 2) / cam.scale;
  const cp = Math.cos(cam.pitch);
  const sp = Math.max(0.05, Math.sin(cam.pitch));
  const dy = h - cam.pivot[1];
  const b = (up - dy * cp) / sp;
  const c = Math.cos(cam.yaw);
  const s = Math.sin(cam.yaw);
  return { x: cam.pivot[0] + a * c - b * s, z: cam.pivot[2] + a * s + b * c };
}

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (v: V3): V3 => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};

/** Draw a quad if it faces the camera, lit by its normal. */
function face(buf: CellBuffer, cam: Camera3D, q: V3[], style: FaceStyle, toward: V3, normal?: V3): void {
  const n = normal ?? unit(cross(sub(q[1]!, q[0]!), sub(q[3]!, q[0]!)));
  if (n[0] * toward[0] + n[1] * toward[1] + n[2] * toward[2] <= 1e-4) return;
  fillQuad(buf, cam, q, style, shoulderLight(n, cam));
}

/** Height a neighbour shows at an edge: void and out of bounds drop to the slab bottom. */
function edgeHeight(c: Course, ix: number, iz: number, x: number, z: number): number {
  const k = c.kindAt(ix, iz);
  if (k === Tile.Void) return BASE;
  return c.tileHeight(ix, iz, x, z);
}

/** Static sky: a few dim stars, fixed by position. */
export function drawSky(buf: CellBuffer): void {
  for (let y = 0; y < buf.rows; y++) {
    for (let x = 0; x < buf.cols; x++) {
      const h = ((x * 73856093) ^ (y * 19349663)) >>> 0;
      buf.set(x, y, h % 37 === 0 ? '.' : ' ', C.star, C.sky);
    }
  }
}

/** The course: tops, sides, walls. */
export function drawCourse(buf: CellBuffer, cam: Camera3D, c: Course, time: number): void {
  const toward = cam.toward();
  const ripple = Math.floor(time * 2) % 2;
  for (let iz = 0; iz < c.d; iz++) {
    for (let ix = 0; ix < c.w; ix++) {
      const k = c.kindAt(ix, iz);
      if (k === Tile.Void) continue;
      const h = (x: number, z: number) => c.tileHeight(ix, iz, x, z);
      // Corners: far-left, far-right, near-right, near-left.
      const top: V3[] = [
        [ix, h(ix, iz + 1), iz + 1],
        [ix + 1, h(ix + 1, iz + 1), iz + 1],
        [ix + 1, h(ix + 1, iz), iz],
        [ix, h(ix, iz), iz],
      ];
      let style: FaceStyle;
      if (k === Tile.Wall) style = STYLE.wallTop;
      else if (k === Tile.Sand) style = STYLE.sand;
      else if (k === Tile.Water) style = (ix + iz + ripple) % 2 ? STYLE.water : STYLE.water2;
      else if (k === Tile.Ramp) style = STYLE.ramp;
      else style = (ix + iz) % 2 ? STYLE.green : STYLE.green2;
      face(buf, cam, top, style, toward, unit(cross(sub(top[0]!, top[3]!), sub(top[2]!, top[3]!))));
      // Sides: wherever the neighbour is lower along the shared edge.
      const sides: { n: V3; a: [number, number]; b: [number, number]; nb: [number, number] }[] = [
        { n: [0, 0, -1], a: [ix, iz], b: [ix + 1, iz], nb: [ix, iz - 1] },
        { n: [1, 0, 0], a: [ix + 1, iz], b: [ix + 1, iz + 1], nb: [ix + 1, iz] },
        { n: [0, 0, 1], a: [ix + 1, iz + 1], b: [ix, iz + 1], nb: [ix, iz + 1] },
        { n: [-1, 0, 0], a: [ix, iz + 1], b: [ix, iz], nb: [ix - 1, iz] },
      ];
      for (const s of sides) {
        if (s.n[0] * toward[0] + s.n[2] * toward[2] <= 1e-4) continue;
        const [ax, az] = s.a;
        const [bx, bz] = s.b;
        const ta = h(ax, az);
        const tb = h(bx, bz);
        const nk = c.kindAt(s.nb[0], s.nb[1]);
        const la = Math.max(BASE, edgeHeight(c, s.nb[0], s.nb[1], ax, az));
        const lb = Math.max(BASE, edgeHeight(c, s.nb[0], s.nb[1], bx, bz));
        if (ta <= la + 1e-3 && tb <= lb + 1e-3) continue;
        const ba = Math.min(ta, la);
        const bb = Math.min(tb, lb);
        if (k === Tile.Wall) {
          // The rail itself, then the slab under it where the neighbour drops away.
          const fa = Math.max(ba, ta - WALL_H);
          const fb = Math.max(bb, tb - WALL_H);
          face(buf, cam, [[ax, ta, az], [bx, tb, bz], [bx, fb, bz], [ax, fa, az]], STYLE.wallSide, toward, s.n);
          if (fa > ba + 1e-3 || fb > bb + 1e-3) face(buf, cam, [[ax, fa, az], [bx, fb, bz], [bx, bb, bz], [ax, ba, az]], STYLE.cliff, toward, s.n);
        } else face(buf, cam, [[ax, ta, az], [bx, tb, bz], [bx, bb, bz], [ax, ba, az]], nk === Tile.Void ? STYLE.cliff : STYLE.bank, toward, s.n);
      }
    }
  }
}

/** Posts, sweepers, the cup and its flag. */
export function drawProps(buf: CellBuffer, cam: Camera3D, s: GState): void {
  const c = s.course;
  for (const p of c.posts) {
    const y = c.heightAt(p.x, p.z);
    drawBox(buf, cam, [p.x, y + 0.22, p.z], [[POST_R, 0, 0], [0, 0.22, 0], [0, 0, POST_R]], STYLE.post);
  }
  for (const sp of c.spinners) {
    const y = c.heightAt(sp.x, sp.z);
    const a = spinnerAngle(sp, s.t);
    const ux = Math.cos(a);
    const uz = Math.sin(a);
    drawBox(buf, cam, [sp.x, y + 0.18, sp.z], [[ux * sp.length, 0, uz * sp.length], [0, 0.1, 0], [-uz * 0.09, 0, ux * 0.09]], STYLE.bar);
    drawBox(buf, cam, [sp.x, y + 0.3, sp.z], [[HUB_R, 0, 0], [0, 0.3, 0], [0, 0, HUB_R]], STYLE.hub);
  }
  // The cup: a dark square sunk just into the green.
  const cy = c.heightAt(c.cup.x, c.cup.z) + 0.01;
  const r = CUP_R * 1.1;
  fillQuad(buf, cam, [[c.cup.x - r, cy, c.cup.z + r], [c.cup.x + r, cy, c.cup.z + r], [c.cup.x + r, cy, c.cup.z - r], [c.cup.x - r, cy, c.cup.z - r]], STYLE.cup, 1);
  // The flag: a pole of '|' and a pennant at the top.
  if (s.phase !== 'sunk') {
    const tall = 1.5;
    let last: V3 | undefined;
    for (let t = 0.05; t <= tall; t += 0.05) {
      const p = cam.project([c.cup.x, cy + t, c.cup.z]);
      buf.setDepth(Math.floor(p[0]), Math.floor(p[1]), p[2] - 0.05, '|', C.ball);
      last = p;
    }
    if (last) {
      const x = Math.floor(last[0]);
      const y = Math.floor(last[1]);
      buf.setDepth(x + 1, y, last[2] - 0.05, '>', C.flag, rgb(150, 30, 30));
      buf.setDepth(x + 2, y, last[2] - 0.05, '>', C.flag);
      buf.setDepth(x + 1, y + 1, last[2] - 0.05, '/', C.flag);
    }
  }
}

/** The ball and, while aiming, the dotted aim line. */
export function drawBall(buf: CellBuffer, cam: Camera3D, s: GState, aim?: { angle: number; length: number }): void {
  const b = s.ball;
  const c = s.course;
  if (aim) {
    const dx = Math.cos(aim.angle);
    const dz = Math.sin(aim.angle);
    const n = Math.max(2, Math.round(aim.length / 0.3));
    for (let i = 1; i <= n; i++) {
      const x = b.x + dx * i * 0.3;
      const z = b.z + dz * i * 0.3;
      const k = c.kindAt(Math.floor(x), Math.floor(z));
      if (k === Tile.Wall || k === Tile.Void) break;
      const p = cam.project([x, c.heightAt(x, z) + 0.03, z]);
      buf.setDepth(Math.floor(p[0]), Math.floor(p[1]), p[2] - 0.1, i === n ? '+' : '.', C.aim);
    }
  }
  if (s.phase === 'sunk' || s.phase === 'penalty') return;
  const p = cam.project([b.x, b.y + BALL_R, b.z]);
  const big = cam.scale * BALL_R * 2 >= 2.4;
  // Behind a wall, the ball still shows through, dimmed.
  if (!buf.setDepth(Math.floor(p[0]), Math.floor(p[1]), p[2] - 0.25, big ? 'O' : 'o', C.ball)) buf.set(Math.floor(p[0]), Math.floor(p[1]), big ? 'O' : 'o', C.ghost);
}

/** Everything in the world, back to front by depth. */
export function drawHole(buf: CellBuffer, s: GState, view: View, time: number, aim?: { angle: number; length: number }): Camera3D {
  const cam = camera(view, buf.cols);
  drawCourse(buf, cam, s.course, time);
  drawProps(buf, cam, s);
  drawBall(buf, cam, s, aim);
  return cam;
}

export type { Color };
