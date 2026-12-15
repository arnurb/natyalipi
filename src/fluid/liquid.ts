import { Fluid, type FluidEdge, type FluidSide, FluidCell } from './fluid';

/**
 * A liquid with a free surface: water that falls, pools, sloshes and pours,
 * as particles on the Fluid MAC grid (FLIP, Zhu and Bridson 2005). Each step
 * the particles hand their velocity to the grid faces, gravity pulls, cells
 * without particles become air (pressure 0) so one pressure solve keeps the
 * liquid incompressible under a free surface, and the particles take back
 * the change in velocity (FLIP, which keeps splashes lively) blended with a
 * little of the grid velocity (PIC, which keeps it calm). Particles then move
 * through the grid velocity, stay out of solids, and push apart so the
 * liquid keeps its volume.
 *
 * Every particle carries a small tag (0..255), so two liquids can be poured
 * and counted apart: a flask knows how much of each it caught. Particles
 * that leave through an open edge are removed and reported.
 *
 * Positions and velocities are in grid cells (and cells per second), y
 * down. Everything is plain arithmetic in a fixed order, so a run replays
 * bit for bit.
 */

export interface LiquidOptions {
  width: number;
  height: number;
  /** Downward pull in cells per second squared. */
  gravity?: number;
  /** 0 is all PIC (calm, viscous), 1 all FLIP (lively, noisy). Default 0.94. */
  flip?: number;
  /** Pressure solver passes per step. */
  iterations?: number;
  /** Most particles at once. */
  capacity?: number;
  /** Particles per full cell, for volume and drawing. Default 3. */
  perCell?: number;
  edges?: Partial<Record<FluidSide, FluidEdge>>;
}

/** A particle that left the grid through an open edge. */
export interface LiquidExit {
  x: number;
  y: number;
  u: number;
  v: number;
  tag: number;
  side: FluidSide;
}

export class Liquid {
  /** The MAC grid: solids, edges, faces and the pressure solve. */
  readonly grid: Fluid;
  readonly width: number;
  readonly height: number;
  gravity: number;
  flip: number;
  readonly perCell: number;
  readonly capacity: number;
  /** Particle state, first `count` entries live. */
  readonly x: Float64Array;
  readonly y: Float64Array;
  readonly u: Float64Array;
  readonly v: Float64Array;
  readonly tag: Uint8Array;
  count = 0;
  /** Particles in each cell (padded index, as Fluid.idx) after the last step. */
  readonly cellCount: Uint16Array;
  /** Particles of each tag in each cell would cost memory; instead the sum of tags per cell, for mixing colors. */
  readonly cellTag: Float64Array;
  private readonly uOld: Float64Array;
  private readonly vOld: Float64Array;
  private readonly wu: Float64Array;
  private readonly wv: Float64Array;
  private readonly known: Uint8Array;
  private readonly order: Int32Array;
  private readonly start: Int32Array;

  constructor(o: LiquidOptions) {
    this.grid = new Fluid({ width: o.width, height: o.height, iterations: o.iterations ?? 40, edges: o.edges });
    this.grid.relaxation = 1.8;
    this.width = o.width;
    this.height = o.height;
    this.gravity = o.gravity ?? 60;
    this.flip = o.flip ?? 0.94;
    this.perCell = o.perCell ?? 3;
    this.capacity = o.capacity ?? 8000;
    const n = this.capacity;
    this.x = new Float64Array(n);
    this.y = new Float64Array(n);
    this.u = new Float64Array(n);
    this.v = new Float64Array(n);
    this.tag = new Uint8Array(n);
    this.order = new Int32Array(n);
    const m = this.grid.kind.length;
    this.cellCount = new Uint16Array(m);
    this.cellTag = new Float64Array(m);
    this.uOld = new Float64Array(m);
    this.vOld = new Float64Array(m);
    this.wu = new Float64Array(m);
    this.wv = new Float64Array(m);
    this.known = new Uint8Array(m);
    this.start = new Int32Array(m + 1);
  }

  /** Add a particle; false when full or inside a solid. */
  add(x: number, y: number, u = 0, v = 0, tag = 0): boolean {
    if (this.count >= this.capacity || this.grid.isSolid(x, y) || !this.grid.inside(Math.floor(x), Math.floor(y))) return false;
    const i = this.count++;
    this.x[i] = x;
    this.y[i] = y;
    this.u[i] = u;
    this.v[i] = v;
    this.tag[i] = tag;
    return true;
  }

  /** Remove particle i (the last one takes its place). */
  remove(i: number): void {
    const j = --this.count;
    if (i === j) return;
    this.x[i] = this.x[j]!;
    this.y[i] = this.y[j]!;
    this.u[i] = this.u[j]!;
    this.v[i] = this.v[j]!;
    this.tag[i] = this.tag[j]!;
  }

  /** Particles in cell (x, y) after the last step. */
  particlesIn(x: number, y: number): number {
    return this.grid.inside(x, y) ? this.cellCount[this.grid.idx(x, y)]! : 0;
  }

  /** How full cell (x, y) is, 0..1 (and a little over when packed). */
  fill(x: number, y: number): number {
    return this.particlesIn(x, y) / this.perCell;
  }

  /** Mean tag of the particles in cell (x, y), or -1 when empty. */
  meanTag(x: number, y: number): number {
    if (!this.grid.inside(x, y)) return -1;
    const k = this.grid.idx(x, y);
    const n = this.cellCount[k]!;
    return n ? this.cellTag[k]! / n : -1;
  }

  /** Count of live particles with this tag. */
  countTag(tag: number): number {
    let n = 0;
    for (let i = 0; i < this.count; i++) if (this.tag[i] === tag) n++;
    return n;
  }

  /**
   * Advance dt seconds, in substeps short enough that no particle crosses
   * more than about one and a half cells at a time. Returns the particles
   * that left through open edges.
   */
  step(dt: number): LiquidExit[] {
    const out: LiquidExit[] = [];
    if (dt <= 0) return out;
    let vmax = 0;
    for (let i = 0; i < this.count; i++) vmax = Math.max(vmax, Math.abs(this.u[i]!), Math.abs(this.v[i]!));
    vmax += this.gravity * dt;
    const n = Math.max(1, Math.min(6, Math.ceil((vmax * dt) / 1.5)));
    for (let s = 0; s < n; s++) this.substep(dt / n, out);
    this.countCells();
    return out;
  }

  private substep(dt: number, out: LiquidExit[]): void {
    const g = this.grid;
    this.markCells();
    this.toGrid();
    this.uOld.set(g.u);
    this.vOld.set(g.v);
    // Gravity on every face that has liquid beside it.
    const S = g.stride;
    for (let k = S; k < g.v.length; k++) if (this.wv[k]! > 0) g.v[k] = g.v[k]! + this.gravity * dt;
    g.solvePressure();
    this.extrapolate();
    this.fromGrid();
    this.move(dt, out);
    this.separate();
  }

  /** Inside cells: solids stay; cells with a particle are liquid, the rest air (pressure 0). */
  private markCells(): void {
    const g = this.grid;
    const { kind } = g;
    for (let y = 0; y < this.height; y++) for (let x = 0; x < this.width; x++) {
      const k = g.idx(x, y);
      if (kind[k] !== FluidCell.solid) kind[k] = FluidCell.open;
    }
    for (let i = 0; i < this.count; i++) {
      const k = g.idx(Math.floor(this.x[i]!), Math.floor(this.y[i]!));
      if (kind[k] === FluidCell.open) kind[k] = FluidCell.fluid;
    }
  }

  /** Particle velocities to faces: bilinear weights, then a weighted mean per face. */
  private toGrid(): void {
    const g = this.grid;
    const { u, v, stride: S } = g;
    u.fill(0);
    v.fill(0);
    this.wu.fill(0);
    this.wv.fill(0);
    const W = this.width;
    const H = this.height;
    for (let i = 0; i < this.count; i++) {
      const px = this.x[i]!;
      const py = this.y[i]!;
      // u faces sit at (i, j + 0.5).
      splat4(px, py - 0.5, W, H - 1, (fi, fj, w) => {
        const k = fi + 1 + (fj + 1) * S;
        u[k] = u[k]! + w * this.u[i]!;
        this.wu[k] = this.wu[k]! + w;
      });
      // v faces sit at (i + 0.5, j).
      splat4(px - 0.5, py, W - 1, H, (fi, fj, w) => {
        const k = fi + 1 + (fj + 1) * S;
        v[k] = v[k]! + w * this.v[i]!;
        this.wv[k] = this.wv[k]! + w;
      });
    }
    for (let k = 0; k < u.length; k++) {
      u[k] = this.wu[k]! > 0 ? u[k]! / this.wu[k]! : 0;
      v[k] = this.wv[k]! > 0 ? v[k]! / this.wv[k]! : 0;
    }
  }

  /** Carry face velocities a few cells out into the air, so particles at the surface sample sensible values. */
  private extrapolate(): void {
    const g = this.grid;
    const S = g.stride;
    for (const [f, w] of [[g.u, this.wu], [g.v, this.wv]] as const) {
      const known = this.known;
      for (let k = 0; k < f.length; k++) known[k] = w[k]! > 0 ? 1 : 0;
      for (let pass = 0; pass < 2; pass++) {
        const next: number[] = [];
        for (let k = S + 1; k < f.length - S - 1; k++) {
          if (known[k]) continue;
          let s = 0;
          let n = 0;
          for (const d of [-1, 1, -S, S]) if (known[k + d] === 1) (s += f[k + d]!), n++;
          if (n) {
            f[k] = s / n;
            next.push(k);
          }
        }
        for (const k of next) known[k] = 2;
        for (let k = 0; k < f.length; k++) if (known[k] === 2) known[k] = 1;
      }
    }
  }

  /** New particle velocity: FLIP (old plus the grid's change) blended with PIC (the grid's value). */
  private fromGrid(): void {
    const g = this.grid;
    const a = this.flip;
    for (let i = 0; i < this.count; i++) {
      const px = this.x[i]!;
      const py = this.y[i]!;
      const nu = sampleFace(g.u, g.stride, px, py - 0.5, this.width, this.height - 1);
      const nv = sampleFace(g.v, g.stride, px - 0.5, py, this.width - 1, this.height);
      const ou = sampleFace(this.uOld, g.stride, px, py - 0.5, this.width, this.height - 1);
      const ov = sampleFace(this.vOld, g.stride, px - 0.5, py, this.width - 1, this.height);
      this.u[i] = a * (this.u[i]! + nu - ou) + (1 - a) * nu;
      this.v[i] = a * (this.v[i]! + nv - ov) + (1 - a) * nv;
    }
  }

  /** Move through the grid velocity (midpoint), keep out of solids, and let open edges take what crosses them. */
  private move(dt: number, out: LiquidExit[]): void {
    const g = this.grid;
    const W = this.width;
    const H = this.height;
    const S = g.stride;
    const vel = (x: number, y: number): [number, number] => [sampleFace(g.u, S, x, y - 0.5, W, H - 1), sampleFace(g.v, S, x - 0.5, y, W - 1, H)];
    for (let i = this.count - 1; i >= 0; i--) {
      const x0 = this.x[i]!;
      const y0 = this.y[i]!;
      const a = vel(x0, y0);
      const b = vel(x0 + a[0] * dt * 0.5, y0 + a[1] * dt * 0.5);
      let x = x0 + b[0] * dt;
      let y = y0 + b[1] * dt;
      // Leaving the grid: through an open edge it is gone, at a wall it stops.
      const side: FluidSide | undefined = x < 0 ? 'left' : x >= W ? 'right' : y < 0 ? 'top' : y >= H ? 'bottom' : undefined;
      if (side && g.edges[side] === 'open' && !g.isSolid(Math.min(W - 1, Math.max(0, x)), Math.min(H - 1, Math.max(0, y)))) {
        out.push({ x, y, u: this.u[i]!, v: this.v[i]!, tag: this.tag[i]!, side });
        this.remove(i);
        continue;
      }
      x = Math.max(0.01, Math.min(W - 0.01, x));
      y = Math.max(0.01, Math.min(H - 0.01, y));
      if (g.isSolid(x, y)) {
        // Slide along the wall: keep whichever axis is free.
        if (!g.isSolid(x, y0)) {
          y = y0;
          this.v[i] = 0;
        } else if (!g.isSolid(x0, y)) {
          x = x0;
          this.u[i] = 0;
        } else {
          x = x0;
          y = y0;
          this.u[i] = 0;
          this.v[i] = 0;
        }
      }
      if (g.isSolid(x, y)) this.eject(i);
      else {
        this.x[i] = x;
        this.y[i] = y;
      }
    }
  }

  /**
   * Move particle i out of a solid to the nearest free cell, looking up
   * first (a moving paddle lifts the water it sinks into).
   */
  eject(i: number, vx = 0, vy = 0): void {
    const g = this.grid;
    const cx = Math.floor(this.x[i]!);
    const cy = Math.floor(this.y[i]!);
    for (let r = 1; r < 12; r++) {
      const tries: [number, number][] = [[cx, cy - r], [cx - r, cy], [cx + r, cy], [cx, cy + r], [cx - r, cy - r], [cx + r, cy - r]];
      for (const [tx, ty] of tries) {
        if (!g.inside(tx, ty) || g.isSolid(tx, ty)) continue;
        this.x[i] = tx + 0.5 + (this.x[i]! - cx - 0.5) * 0.8;
        this.y[i] = ty + 0.5 + (this.y[i]! - cy - 0.5) * 0.8;
        this.u[i] = vx;
        this.v[i] = vy;
        return;
      }
    }
    this.remove(i);
  }

  /** Bin particles by cell (counting sort) into order/start. */
  private bin(): void {
    const g = this.grid;
    const { start, order } = this;
    start.fill(0);
    for (let i = 0; i < this.count; i++) start[g.idx(Math.floor(this.x[i]!), Math.floor(this.y[i]!)) + 1]!++;
    for (let k = 1; k < start.length; k++) start[k] = start[k]! + start[k - 1]!;
    const fill = this.cellTag; // reuse as a cursor
    for (let k = 0; k < start.length - 1; k++) fill[k] = start[k]!;
    for (let i = 0; i < this.count; i++) {
      const k = g.idx(Math.floor(this.x[i]!), Math.floor(this.y[i]!));
      order[fill[k]!] = i;
      fill[k] = fill[k]! + 1;
    }
  }

  /** Push particles that sit too close apart, so the liquid keeps its volume instead of packing down. */
  private separate(): void {
    const g = this.grid;
    const S = g.stride;
    this.bin();
    const r = 1 / Math.sqrt(this.perCell);
    const r2 = r * r;
    const { start, order } = this;
    for (let a = 0; a < this.count; a++) {
      const ax = this.x[a]!;
      const ay = this.y[a]!;
      const k0 = g.idx(Math.floor(ax), Math.floor(ay));
      let dx = 0;
      let dy = 0;
      for (const d of [-S - 1, -S, -S + 1, -1, 0, 1, S - 1, S, S + 1]) {
        const k = k0 + d;
        if (k < 0 || k >= start.length - 1) continue;
        for (let q = start[k]!; q < start[k + 1]!; q++) {
          const b = order[q]!;
          if (b === a) continue;
          const ex = ax - this.x[b]!;
          const ey = ay - this.y[b]!;
          const e2 = ex * ex + ey * ey;
          if (e2 >= r2) continue;
          const e = Math.sqrt(e2);
          const push = (0.5 * (r - e)) / r;
          if (e > 1e-6) {
            dx += (ex / e) * push * r * 0.5;
            dy += (ey / e) * push * r * 0.5;
          } else {
            // Exactly on top of each other: split them by index, the same way every run.
            dx += (a < b ? 1 : -1) * 0.05;
          }
        }
      }
      const nx = Math.max(0.01, Math.min(this.width - 0.01, ax + dx));
      const ny = Math.max(0.01, Math.min(this.height - 0.01, ay + dy));
      if (!g.isSolid(nx, ny)) {
        this.x[a] = nx;
        this.y[a] = ny;
      } else if (!g.isSolid(nx, ay)) this.x[a] = nx;
      else if (!g.isSolid(ax, ny)) this.y[a] = ny;
    }
  }

  private countCells(): void {
    const g = this.grid;
    this.cellCount.fill(0);
    this.cellTag.fill(0);
    for (let i = 0; i < this.count; i++) {
      const k = g.idx(Math.floor(this.x[i]!), Math.floor(this.y[i]!));
      this.cellCount[k]!++;
      this.cellTag[k] = this.cellTag[k]! + this.tag[i]!;
    }
  }
}

/** Visit the four grid points around (x, y) on a W+1 by H+1 lattice with bilinear weights. */
function splat4(x: number, y: number, maxI: number, maxJ: number, fn: (i: number, j: number, w: number) => void): void {
  const cx = Math.max(0, Math.min(maxI, x));
  const cy = Math.max(0, Math.min(maxJ, y));
  const i0 = Math.min(maxI - 1, Math.floor(cx));
  const j0 = Math.max(0, Math.min(maxJ - 1, Math.floor(cy)));
  const sx = cx - i0;
  const sy = cy - j0;
  if (maxJ <= 0) {
    fn(i0, 0, 1 - sx);
    fn(i0 + 1, 0, sx);
    return;
  }
  fn(i0, j0, (1 - sx) * (1 - sy));
  fn(i0 + 1, j0, sx * (1 - sy));
  fn(i0, j0 + 1, (1 - sx) * sy);
  fn(i0 + 1, j0 + 1, sx * sy);
}

/** Bilinear sample of a face field on the same lattice as splat4. */
function sampleFace(f: Float64Array, S: number, x: number, y: number, maxI: number, maxJ: number): number {
  let s = 0;
  splat4(x, y, maxI, maxJ, (i, j, w) => {
    s += w * f[i + 1 + (j + 1) * S]!;
  });
  return s;
}
