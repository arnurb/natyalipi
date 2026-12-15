import { type Color } from '../core/color';

/**
 * A 2D grid fluid in the "stable fluids" style (Jos Stam, 1999) on a
 * staggered (MAC) grid: dye sits at the centre of each cell, and velocity
 * on the cell faces, horizontal on the left and right faces and vertical on
 * the top and bottom ones. Advection traces back along the flow
 * (semi-Lagrangian, so any time step is stable), and a pressure solve makes
 * the flow divergence free, so it swirls round obstacles instead of piling
 * up against them. Faces make that solve exact at walls, without the
 * checkerboard noise of a cell-centred grid. Vorticity confinement puts
 * back the small eddies the grid smooths away, and buoyancy lets dye rise
 * like smoke.
 *
 * Cells are square: with screen cells twice as tall as wide, use a grid of
 * `cols` x `rows * 2` and draw two fluid cells per screen cell (drawFluid
 * does). Velocities are in cells per second.
 *
 * Everything uses + - * / and Math.sqrt / Math.floor on Float64Arrays, which
 * IEEE 754 makes identical in every JavaScript engine, and passes run in a
 * fixed order, so a run with the same inputs replays bit for bit.
 */

export type FluidEdge = 'wall' | 'open';
export type FluidSide = 'left' | 'right' | 'top' | 'bottom';

export interface FluidOptions {
  /** Fluid cells across. */
  width: number;
  /** Fluid cells down. */
  height: number;
  /** Thickness: how fast velocity smooths out (cells² per second). 0 is water-thin. */
  viscosity?: number;
  /** How fast dye spreads on its own (cells² per second). */
  diffusion?: number;
  /** Fraction of dye lost per second, 0..1. */
  fade?: number;
  /** Fraction of velocity lost per second, 0..1. */
  damping?: number;
  /** Vorticity confinement strength: 0 is off, 2..10 brings back curls. */
  vorticity?: number;
  /** Upward push per unit of dye, summed over its channels (cells per second²): smoke. Negative sinks. */
  buoyancy?: number;
  /** Pressure solver passes per step. More is less compressible and slower. */
  iterations?: number;
  /** What each edge of the grid is: a wall (default) or open, so fluid can flow in and out. */
  edges?: Partial<Record<FluidSide, FluidEdge>>;
}

/** Values of Fluid.kind: a fluid cell, a solid, or open (pressure 0: an open edge, or air above a Liquid). */
export const FluidCell = { fluid: 0, solid: 1, open: 2 } as const;

const FLUID = FluidCell.fluid;
const SOLID = FluidCell.solid;
const OPEN = FluidCell.open;
/** Dye per channel never goes above this, so a jet left running stays finite. */
const MAX_DYE = 8;


/**
 * Array layout: every field uses the same padded index k = i + j * stride,
 * with one ghost cell on each side (i in 0..width+1, j in 0..height+1). For
 * cell k, u[k] is the velocity across its left face and v[k] across its top
 * face, so u[k + 1] is its right face and v[k + stride] its bottom face.
 */
export class Fluid {
  readonly width: number;
  readonly height: number;
  viscosity: number;
  diffusion: number;
  fade: number;
  damping: number;
  vorticity: number;
  buoyancy: number;
  iterations: number;
  /** Over-relaxation for the pressure solve (1 is plain Gauss-Seidel; up to about 1.9 converges faster). */
  relaxation = 1.7;
  readonly edges: Record<FluidSide, FluidEdge>;
  /** Seconds simulated so far. */
  time = 0;

  /** Row stride of the padded arrays. */
  readonly stride: number;
  /** Cell kinds (0 fluid, 1 solid, 2 open edge), padded. */
  readonly kind: Uint8Array;
  /** Horizontal velocity on each cell's left face. */
  readonly u: Float64Array;
  /** Vertical velocity on each cell's top face (positive is down). */
  readonly v: Float64Array;
  /** Dye channels at cell centres, roughly 0..1 per channel. */
  readonly r: Float64Array;
  readonly g: Float64Array;
  readonly b: Float64Array;
  /** Pressure from the last solve (kept to warm start the next one). */
  readonly p: Float64Array;
  /** Curl at cell centres from the last step that used vorticity (or call computeCurl). */
  readonly curlField: Float64Array;
  private readonly div: Float64Array;
  private readonly t0: Float64Array;
  private readonly t1: Float64Array;
  private readonly t2: Float64Array;
  private readonly fx: Float64Array;
  private readonly fy: Float64Array;

  constructor(o: FluidOptions) {
    if (!Number.isInteger(o.width) || !Number.isInteger(o.height) || o.width < 2 || o.height < 2) {
      throw new Error(`Fluid size must be integers of at least 2, got ${o.width} x ${o.height}`);
    }
    this.width = o.width;
    this.height = o.height;
    this.viscosity = o.viscosity ?? 0;
    this.diffusion = o.diffusion ?? 0;
    this.fade = o.fade ?? 0;
    this.damping = o.damping ?? 0;
    this.vorticity = o.vorticity ?? 0;
    this.buoyancy = o.buoyancy ?? 0;
    this.iterations = o.iterations ?? 24;
    this.edges = { left: 'wall', right: 'wall', top: 'wall', bottom: 'wall', ...o.edges };
    this.stride = this.width + 2;
    const n = this.stride * (this.height + 2);
    this.kind = new Uint8Array(n);
    this.u = new Float64Array(n);
    this.v = new Float64Array(n);
    this.r = new Float64Array(n);
    this.g = new Float64Array(n);
    this.b = new Float64Array(n);
    this.p = new Float64Array(n);
    this.curlField = new Float64Array(n);
    this.div = new Float64Array(n);
    this.t0 = new Float64Array(n);
    this.t1 = new Float64Array(n);
    this.t2 = new Float64Array(n);
    this.fx = new Float64Array(n);
    this.fy = new Float64Array(n);
    this.setEdges(this.edges);
  }

  /** Padded array index of cell (x, y), for 0 <= x < width and 0 <= y < height. */
  idx(x: number, y: number): number {
    return x + 1 + (y + 1) * this.stride;
  }

  /** Change edges (for example open the left and right for a wind tunnel). */
  setEdges(edges: Partial<Record<FluidSide, FluidEdge>>): void {
    Object.assign(this.edges, edges);
    const W = this.width;
    const H = this.height;
    const S = this.stride;
    const k = (e: FluidEdge) => (e === 'open' ? OPEN : SOLID);
    for (let j = 1; j <= H; j++) {
      this.kind[j * S] = k(this.edges.left);
      this.kind[j * S + W + 1] = k(this.edges.right);
    }
    for (let i = 1; i <= W; i++) {
      this.kind[i] = k(this.edges.top);
      this.kind[i + (H + 1) * S] = k(this.edges.bottom);
    }
    // Corners touch no inside cell; keep them solid.
    this.kind[0] = this.kind[W + 1] = this.kind[(H + 1) * S] = this.kind[(H + 1) * S + W + 1] = SOLID;
    this.fixFaces();
  }

  /** Still fluid, no dye, no solids inside. Edges stay as they are. */
  reset(): void {
    for (const a of [this.u, this.v, this.r, this.g, this.b, this.p, this.curlField]) a.fill(0);
    this.clearSolids();
    this.time = 0;
  }

  // ---- Solids ---------------------------------------------------------------

  inside(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < this.width && y < this.height;
  }

  /** Whether cell (x, y) is solid. Outside the grid counts as solid where the edge is a wall. */
  isSolid(x: number, y: number): boolean {
    const i = Math.max(0, Math.min(this.width + 1, Math.floor(x) + 1));
    const j = Math.max(0, Math.min(this.height + 1, Math.floor(y) + 1));
    return this.kind[i + j * this.stride] === SOLID;
  }

  /** Make cell (x, y) solid or fluid. A cell that turns solid loses its dye and stops the flow through its faces. */
  setSolid(x: number, y: number, solid = true): void {
    const cx = Math.floor(x);
    const cy = Math.floor(y);
    if (!this.inside(cx, cy)) return;
    const k = this.idx(cx, cy);
    if ((this.kind[k] === SOLID) === solid) return;
    this.kind[k] = solid ? SOLID : FLUID;
    this.r[k] = this.g[k] = this.b[k] = this.p[k] = 0;
    if (solid) this.u[k] = this.u[k + 1] = this.v[k] = this.v[k + this.stride] = 0;
  }

  /** Fill a disc of cells (centre and radius in cells). */
  solidCircle(x: number, y: number, radius: number, solid = true): void {
    const r2 = radius * radius;
    for (let cy = Math.floor(y - radius); cy <= Math.ceil(y + radius); cy++) {
      for (let cx = Math.floor(x - radius); cx <= Math.ceil(x + radius); cx++) {
        const dx = cx + 0.5 - x;
        const dy = cy + 0.5 - y;
        if (dx * dx + dy * dy <= r2) this.setSolid(cx, cy, solid);
      }
    }
  }

  /** Fill a rectangle of cells. */
  solidRect(x: number, y: number, w: number, h: number, solid = true): void {
    for (let cy = Math.floor(y); cy < Math.floor(y + h); cy++) for (let cx = Math.floor(x); cx < Math.floor(x + w); cx++) this.setSolid(cx, cy, solid);
  }

  /** Turn every inside cell back into fluid. */
  clearSolids(): void {
    for (let y = 0; y < this.height; y++) for (let x = 0; x < this.width; x++) this.kind[this.idx(x, y)] = FLUID;
  }

  /** A face carries flow when neither side is solid and at least one side is fluid. */
  private uFree(k: number): boolean {
    const a = this.kind[k - 1]!;
    const b = this.kind[k]!;
    return a !== SOLID && b !== SOLID && (a === FLUID || b === FLUID);
  }

  private vFree(k: number): boolean {
    const a = this.kind[k - this.stride]!;
    const b = this.kind[k]!;
    return a !== SOLID && b !== SOLID && (a === FLUID || b === FLUID);
  }

  /** Zero the faces that touch a solid. */
  private fixFaces(): void {
    const n = this.kind.length;
    const S = this.stride;
    for (let k = 1; k < n; k++) if (!this.uFree(k)) this.u[k] = 0;
    for (let k = S; k < n; k++) if (!this.vFree(k)) this.v[k] = 0;
  }

  // ---- Sources --------------------------------------------------------------

  /** Pour dye of a color into a soft disc. amount 1 is fully saturated at the centre. */
  addDye(x: number, y: number, radius: number, color: Color, amount = 1): void {
    const cr = ((color >>> 24) & 255) / 255;
    const cg = ((color >>> 16) & 255) / 255;
    const cb = ((color >>> 8) & 255) / 255;
    this.splat(x, y, radius, 0.5, 0.5, (k, w) => {
      if (this.kind[k] !== FLUID) return;
      const a = w * amount;
      this.r[k] = Math.min(MAX_DYE, this.r[k]! + cr * a);
      this.g[k] = Math.min(MAX_DYE, this.g[k]! + cg * a);
      this.b[k] = Math.min(MAX_DYE, this.b[k]! + cb * a);
    });
  }

  /** Push the fluid: add (vx, vy) cells per second at the centre of a soft disc. */
  addForce(x: number, y: number, radius: number, vx: number, vy: number): void {
    this.splat(x, y, radius, 0, 0.5, (k, w) => {
      if (this.uFree(k)) this.u[k] = this.u[k]! + vx * w;
    });
    this.splat(x, y, radius, 0.5, 0, (k, w) => {
      if (this.vFree(k)) this.v[k] = this.v[k]! + vy * w;
    });
  }

  /** Steer the velocity in a soft disc toward (vx, vy): a jet, a fan or an inflow that holds its speed. */
  setVelocity(x: number, y: number, radius: number, vx: number, vy: number): void {
    this.splat(x, y, radius, 0, 0.5, (k, w) => {
      if (this.uFree(k)) this.u[k] = this.u[k]! + (vx - this.u[k]!) * w;
    });
    this.splat(x, y, radius, 0.5, 0, (k, w) => {
      if (this.vFree(k)) this.v[k] = this.v[k]! + (vy - this.v[k]!) * w;
    });
  }

  /** Remove dye in a soft disc (strength 1 clears the centre). */
  clearDye(x: number, y: number, radius: number, strength = 1): void {
    this.splat(x, y, radius, 0.5, 0.5, (k, w) => {
      const keep = 1 - Math.min(1, w * strength);
      this.r[k] = this.r[k]! * keep;
      this.g[k] = this.g[k]! * keep;
      this.b[k] = this.b[k]! * keep;
    });
  }

  /**
   * Visit samples within radius of (x, y) with a weight falling from 1 at the
   * centre to 0 at the rim. Sample (cx, cy) sits at (cx + ox, cy + oy):
   * cell centres use (0.5, 0.5), left faces (0, 0.5), top faces (0.5, 0).
   * The right and bottom edge faces are included.
   */
  private splat(x: number, y: number, radius: number, ox: number, oy: number, fn: (k: number, w: number) => void): void {
    const rad = Math.max(0.5, radius);
    const r2 = rad * rad;
    const y0 = Math.max(0, Math.floor(y - rad));
    const y1 = Math.min(this.height - (oy === 0 ? 0 : 1), Math.floor(y + rad));
    const x0 = Math.max(0, Math.floor(x - rad));
    const x1 = Math.min(this.width - (ox === 0 ? 0 : 1), Math.floor(x + rad));
    for (let cy = y0; cy <= y1; cy++) {
      for (let cx = x0; cx <= x1; cx++) {
        const dx = cx + ox - x;
        const dy = cy + oy - y;
        const d2 = dx * dx + dy * dy;
        if (d2 > r2) continue;
        const f = 1 - d2 / r2;
        fn(this.idx(cx, cy), f * f);
      }
    }
  }

  // ---- Reading --------------------------------------------------------------

  /** Flow velocity at a point (cells per second), smoothly interpolated. Positions are in cells; (0.5, 0.5) is the centre of cell 0, 0. */
  velocity(x: number, y: number): { x: number; y: number } {
    return { x: this.sampleU(x + 1, y + 1), y: this.sampleV(x + 1, y + 1) };
  }

  /** Dye in cell (x, y) as [r, g, b]. */
  dye(x: number, y: number): [number, number, number] {
    if (!this.inside(Math.floor(x), Math.floor(y))) return [0, 0, 0];
    const k = this.idx(Math.floor(x), Math.floor(y));
    return [this.r[k]!, this.g[k]!, this.b[k]!];
  }

  /** Total dye in cell (x, y): r + g + b. */
  density(x: number, y: number): number {
    const [r, g, b] = this.dye(x, y);
    return r + g + b;
  }

  /** Average velocity of cell (x, y) from its four faces. */
  cellVelocity(x: number, y: number): { x: number; y: number } {
    if (!this.inside(Math.floor(x), Math.floor(y))) return { x: 0, y: 0 };
    const k = this.idx(Math.floor(x), Math.floor(y));
    return { x: 0.5 * (this.u[k]! + this.u[k + 1]!), y: 0.5 * (this.v[k]! + this.v[k + this.stride]!) };
  }

  /** Flow speed in cell (x, y). */
  speed(x: number, y: number): number {
    const c = this.cellVelocity(x, y);
    return Math.sqrt(c.x * c.x + c.y * c.y);
  }

  /** Pressure in cell (x, y) from the last step. */
  pressure(x: number, y: number): number {
    return this.inside(Math.floor(x), Math.floor(y)) ? this.p[this.idx(Math.floor(x), Math.floor(y))]! : 0;
  }

  /** Spin in cell (x, y): positive turns clockwise on screen (y points down). */
  curl(x: number, y: number): number {
    const cx = Math.floor(x);
    const cy = Math.floor(y);
    if (!this.inside(cx, cy)) return 0;
    return this.curlAt(this.idx(cx, cy));
  }

  private curlAt(k: number): number {
    const { u, v, stride: S } = this;
    // dv/dx - du/dy from the faces around the cell, averaged to its centre.
    const vR = 0.5 * (v[k + 1]! + v[k + 1 + S]!);
    const vL = 0.5 * (v[k - 1]! + v[k - 1 + S]!);
    const uD = 0.5 * (u[k + S]! + u[k + S + 1]!);
    const uU = 0.5 * (u[k - S]! + u[k - S + 1]!);
    return 0.5 * (vR - vL - (uD - uU));
  }

  /** Sum of all dye in the grid. */
  totalDye(): number {
    let s = 0;
    for (let y = 0; y < this.height; y++) for (let x = 0; x < this.width; x++) {
      const k = this.idx(x, y);
      if (this.kind[k] === FLUID) s += this.r[k]! + this.g[k]! + this.b[k]!;
    }
    return s;
  }

  /** Half the sum of squared face velocities. */
  kineticEnergy(): number {
    let s = 0;
    for (let k = 0; k < this.u.length; k++) s += this.u[k]! * this.u[k]! + this.v[k]! * this.v[k]!;
    return s / 2;
  }

  /** Largest |divergence| over fluid cells: net flow out of a cell per second. 0 is incompressible. */
  maxDivergence(): number {
    this.computeDivergence();
    let m = 0;
    for (let k = 0; k < this.kind.length; k++) if (this.kind[k] === FLUID) m = Math.max(m, Math.abs(this.div[k]!));
    return m;
  }

  /**
   * Carry a point along the flow for dt seconds (midpoint rule): leaves on a
   * stream, boats, sparks in smoke. A point never moves into a solid cell.
   */
  advect(pt: { x: number; y: number }, dt: number): void {
    const a = this.velocity(pt.x, pt.y);
    const mid = this.velocity(pt.x + a.x * dt * 0.5, pt.y + a.y * dt * 0.5);
    const nx = Math.max(0, Math.min(this.width - 1e-6, pt.x + mid.x * dt));
    const ny = Math.max(0, Math.min(this.height - 1e-6, pt.y + mid.y * dt));
    if (!this.isSolid(nx, ny)) {
      pt.x = nx;
      pt.y = ny;
    } else if (!this.isSolid(nx, pt.y)) {
      pt.x = nx;
    } else if (!this.isSolid(pt.x, ny)) {
      pt.y = ny;
    }
  }

  // ---- Simulation -----------------------------------------------------------

  /** Advance the fluid by dt seconds. */
  step(dt: number): void {
    if (dt <= 0) return;
    this.fixFaces();
    // Bridson's order: carry the (divergence free) flow along itself, add
    // forces, then one pressure solve makes the result divergence free again.
    this.t1.set(this.u);
    this.t2.set(this.v);
    this.advectVelocity(dt);
    if (this.vorticity > 0) this.confine(dt);
    if (this.buoyancy !== 0) this.lift(dt);
    if (this.viscosity > 0) {
      this.diffuseFaces(this.u, (k) => this.uFree(k), this.viscosity * dt);
      this.diffuseFaces(this.v, (k) => this.vFree(k), this.viscosity * dt);
    }
    this.project();

    for (const c of [this.r, this.g, this.b]) {
      this.dyeBounds(c);
      this.t1.set(c);
      this.advectDye(c, this.t1, dt);
      if (this.diffusion > 0) this.diffuseDye(c, this.diffusion * dt);
    }
    const keepDye = Math.max(0, 1 - this.fade * dt);
    const keepVel = Math.max(0, 1 - this.damping * dt);
    if (keepDye < 1) {
      for (let k = 0; k < this.kind.length; k++) {
        this.r[k] = this.r[k]! * keepDye;
        this.g[k] = this.g[k]! * keepDye;
        this.b[k] = this.b[k]! * keepDye;
      }
    }
    if (keepVel < 1) {
      for (let k = 0; k < this.kind.length; k++) {
        this.u[k] = this.u[k]! * keepVel;
        this.v[k] = this.v[k]! * keepVel;
      }
    }
    this.time += dt;
  }

  /**
   * Solid and edge cells take the average dye of their fluid neighbours, so
   * sampling next to a wall does not pull in black. Open edges then let it
   * flow out.
   */
  private dyeBounds(c: Float64Array): void {
    const { kind, stride: S } = this;
    const W = this.width + 2;
    const H = this.height + 2;
    for (let j = 0; j < H; j++) {
      for (let i = 0; i < W; i++) {
        const k = i + j * S;
        if (kind[k] === FLUID) continue;
        let s = 0;
        let n = 0;
        if (i > 0 && kind[k - 1] === FLUID) (s += c[k - 1]!), n++;
        if (i < W - 1 && kind[k + 1] === FLUID) (s += c[k + 1]!), n++;
        if (j > 0 && kind[k - S] === FLUID) (s += c[k - S]!), n++;
        if (j < H - 1 && kind[k + S] === FLUID) (s += c[k + S]!), n++;
        c[k] = n ? s / n : 0;
      }
    }
  }

  /** Bilinear sample of a padded field at padded position (gx, gy), clamped inside the grid. */
  private sample(f: Float64Array, gx: number, gy: number): number {
    const x = Math.max(0, Math.min(this.width + 1 - 1e-9, gx));
    const y = Math.max(0, Math.min(this.height + 1 - 1e-9, gy));
    const i0 = Math.floor(x);
    const j0 = Math.floor(y);
    const sx = x - i0;
    const sy = y - j0;
    const S = this.stride;
    const k = i0 + j0 * S;
    const a = f[k]! + (f[k + 1]! - f[k]!) * sx;
    const b = f[k + S]! + (f[k + S + 1]! - f[k + S]!) * sx;
    return a + (b - a) * sy;
  }

  /** Horizontal velocity at padded position (px, py): u[k] sits at (i, j + 0.5). */
  private sampleU(px: number, py: number): number {
    return this.sample(this.u, px, py - 0.5);
  }

  /** Vertical velocity at padded position (px, py): v[k] sits at (i + 0.5, j). */
  private sampleV(px: number, py: number): number {
    return this.sample(this.v, px - 0.5, py);
  }

  /**
   * Advect the face velocities from the copies in t1 (u) and t2 (v). Each
   * face traces back along the flow with a midpoint step.
   */
  private advectVelocity(dt: number): void {
    const { stride: S, t1: u0, t2: v0 } = this;
    const su = (px: number, py: number) => this.sample(u0, px, py - 0.5);
    const sv = (px: number, py: number) => this.sample(v0, px - 0.5, py);
    for (let j = 1; j <= this.height + 1; j++) {
      for (let i = 1; i <= this.width + 1; i++) {
        const k = i + j * S;
        if (j <= this.height && this.uFree(k)) {
          // Left face of cell k, at padded (i, j + 0.5).
          const px = i;
          const py = j + 0.5;
          const vx = u0[k]!;
          const vy = 0.25 * (v0[k]! + v0[k - 1]! + v0[k + S]! + v0[k + S - 1]!);
          const mx = px - 0.5 * dt * vx;
          const my = py - 0.5 * dt * vy;
          this.u[k] = su(px - dt * su(mx, my), py - dt * sv(mx, my));
        }
        if (i <= this.width && this.vFree(k)) {
          // Top face of cell k, at padded (i + 0.5, j).
          const px = i + 0.5;
          const py = j;
          const vx = 0.25 * (u0[k]! + u0[k + 1]! + u0[k - S]! + u0[k - S + 1]!);
          const vy = v0[k]!;
          const mx = px - 0.5 * dt * vx;
          const my = py - 0.5 * dt * vy;
          this.v[k] = sv(px - dt * su(mx, my), py - dt * sv(mx, my));
        }
      }
    }
  }

  /** Advect dye at cell centres (padded (i + 0.5, j + 0.5)) through the current velocity. */
  private advectDye(dst: Float64Array, src: Float64Array, dt: number): void {
    const { kind, stride: S } = this;
    for (let j = 1; j <= this.height; j++) {
      for (let i = 1; i <= this.width; i++) {
        const k = i + j * S;
        if (kind[k] !== FLUID) continue;
        const px = i + 0.5;
        const py = j + 0.5;
        const mx = px - 0.5 * dt * 0.5 * (this.u[k]! + this.u[k + 1]!);
        const my = py - 0.5 * dt * 0.5 * (this.v[k]! + this.v[k + S]!);
        const x = px - dt * this.sampleU(mx, my);
        const y = py - dt * this.sampleV(mx, my);
        // Dye lives at (i + 0.5, j + 0.5), so shift by half a cell to sample it.
        dst[k] = this.sample(src, x - 0.5, y - 0.5);
      }
    }
  }

  /** Implicit viscosity on free faces (Gauss-Seidel); fixed faces act as still walls. */
  private diffuseFaces(f: Float64Array, free: (k: number) => boolean, a: number): void {
    const S = this.stride;
    const prev = this.t0;
    prev.set(f);
    const passes = Math.max(4, this.iterations >> 1);
    for (let it = 0; it < passes; it++) {
      for (let k = S + 1; k < f.length - S - 1; k++) {
        if (!free(k)) continue;
        f[k] = (prev[k]! + a * (f[k - 1]! + f[k + 1]! + f[k - S]! + f[k + S]!)) / (1 + 4 * a);
      }
    }
  }

  /** Implicit dye diffusion; solid neighbours mirror the cell. */
  private diffuseDye(f: Float64Array, a: number): void {
    const { kind, stride: S } = this;
    const prev = this.t0;
    prev.set(f);
    const passes = Math.max(4, this.iterations >> 1);
    for (let it = 0; it < passes; it++) {
      for (let j = 1; j <= this.height; j++) {
        for (let i = 1; i <= this.width; i++) {
          const k = i + j * S;
          if (kind[k] !== FLUID) continue;
          let s = 0;
          let n = 0;
          if (kind[k - 1] !== SOLID) (s += f[k - 1]!), n++;
          if (kind[k + 1] !== SOLID) (s += f[k + 1]!), n++;
          if (kind[k - S] !== SOLID) (s += f[k - S]!), n++;
          if (kind[k + S] !== SOLID) (s += f[k + S]!), n++;
          f[k] = (prev[k]! + a * s) / (1 + a * n);
        }
      }
    }
  }

  private computeDivergence(): void {
    const { kind, u, v, div, stride: S } = this;
    for (let j = 1; j <= this.height; j++) {
      for (let i = 1; i <= this.width; i++) {
        const k = i + j * S;
        div[k] = kind[k] === FLUID ? u[k + 1]! - u[k]! + v[k + S]! - v[k]! : 0;
      }
    }
  }

  /**
   * Make the flow divergence free: solve for pressure with over-relaxed
   * Gauss-Seidel (walls pass no flow, open edges hold pressure 0), then
   * subtract its gradient across every free face.
   */
  private project(): void {
    const { kind, u, v, p, div, stride: S } = this;
    this.computeDivergence();
    for (let k = 0; k < kind.length; k++) if (kind[k] !== FLUID) p[k] = 0;
    const w = this.relaxation;
    for (let it = 0; it < this.iterations; it++) {
      for (let j = 1; j <= this.height; j++) {
        for (let i = 1; i <= this.width; i++) {
          const k = i + j * S;
          if (kind[k] !== FLUID) continue;
          let s = 0;
          let n = 0;
          if (kind[k - 1] !== SOLID) (s += p[k - 1]!), n++;
          if (kind[k + 1] !== SOLID) (s += p[k + 1]!), n++;
          if (kind[k - S] !== SOLID) (s += p[k - S]!), n++;
          if (kind[k + S] !== SOLID) (s += p[k + S]!), n++;
          if (n) p[k] = p[k]! + w * ((s - div[k]!) / n - p[k]!);
        }
      }
    }
    for (let j = 1; j <= this.height + 1; j++) {
      for (let i = 1; i <= this.width + 1; i++) {
        const k = i + j * S;
        if (j <= this.height && this.uFree(k)) u[k] = u[k]! - (p[k]! - p[k - 1]!);
        if (i <= this.width && this.vFree(k)) v[k] = v[k]! - (p[k]! - p[k - S]!);
      }
    }
  }

  /**
   * One pressure solve on the faces as they are: zero the faces at solids,
   * then make every fluid cell divergence free. Cells of kind 2 (open) hold
   * pressure 0, so a solver built on this grid (Liquid) can mark empty cells
   * open to get a free surface.
   */
  solvePressure(): void {
    this.fixFaces();
    this.project();
  }

  /** Fill curlField from the current velocity. */
  computeCurl(): void {
    const { kind, curlField: c, stride: S } = this;
    for (let j = 1; j <= this.height; j++) {
      for (let i = 1; i <= this.width; i++) {
        const k = i + j * S;
        c[k] = kind[k] === FLUID ? this.curlAt(k) : 0;
      }
    }
  }

  /** Vorticity confinement: push along the curl's gradient so small eddies keep spinning. */
  private confine(dt: number): void {
    this.computeCurl();
    const { kind, u, v, curlField: c, fx, fy, stride: S } = this;
    const e = this.vorticity * dt;
    fx.fill(0);
    fy.fill(0);
    for (let j = 1; j <= this.height; j++) {
      for (let i = 1; i <= this.width; i++) {
        const k = i + j * S;
        if (kind[k] !== FLUID) continue;
        const nx = 0.5 * (Math.abs(c[k + 1]!) - Math.abs(c[k - 1]!));
        const ny = 0.5 * (Math.abs(c[k + S]!) - Math.abs(c[k - S]!));
        const len = Math.sqrt(nx * nx + ny * ny) + 1e-9;
        fx[k] = e * (ny / len) * c[k]!;
        fy[k] = -e * (nx / len) * c[k]!;
      }
    }
    // Centre forces onto the faces between them.
    for (let k = S + 1; k < kind.length - S; k++) {
      if (this.uFree(k)) u[k] = u[k]! + 0.5 * (fx[k - 1]! + fx[k]!);
      if (this.vFree(k)) v[k] = v[k]! + 0.5 * (fy[k - S]! + fy[k]!);
    }
  }

  /** Dye rises (buoyancy > 0) or sinks in proportion to how much there is. */
  private lift(dt: number): void {
    const { v, r, g, b, stride: S } = this;
    const a = 0.5 * this.buoyancy * dt;
    for (let k = S; k < v.length; k++) {
      if (!this.vFree(k)) continue;
      v[k] = v[k]! - a * (r[k]! + g[k]! + b[k]! + r[k - S]! + g[k - S]! + b[k - S]!);
    }
  }
}
