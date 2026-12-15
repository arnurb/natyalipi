import { dcos } from '../core/dmath';
import { Random } from '../core/random';

/**
 * Boids: Craig Reynolds' flocking (1987). Each boid sees neighbours within
 * `perception` inside its field of view and steers by three rules:
 * separation (do not crowd), alignment (head where they head) and cohesion
 * (stay with the group). On top of those it flees predators, swerves around
 * obstacles, and seeks or avoids goals. Predators chase the nearest boid
 * they can see and catch it on contact.
 *
 * Positions are in square world units (with screen rows twice as tall as
 * columns, a column is 1 and a row is 2). Neighbour search uses a spatial
 * hash, so a step costs about the number of boids times their neighbours.
 * All math is + - * / and Math.sqrt, every pass runs in array order and
 * jitter comes from a seeded Random, so the same inputs replay bit for bit.
 */

export interface Boid {
  /** Unique, increasing id. */
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Boids flock with their own species and keep their distance from others. */
  species: number;
  /** Steering applied on the last step (for debug drawing). */
  ax: number;
  ay: number;
  /** Neighbours seen on the last step. */
  neighbors: number;
}

export interface Predator {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** The boid it is chasing, if any. */
  target: Boid | undefined;
  /** Seconds of rest left after a catch. */
  rest: number;
  /** Boids caught so far. */
  caught: number;
  /** Seconds spent chasing the current target; a long chase makes it switch prey. */
  chase: number;
}

/** A round obstacle: rocks, pillars, trees. */
export interface FlockObstacle {
  x: number;
  y: number;
  r: number;
}

/** A point that pulls boids in (strength > 0) or pushes them away (< 0), within radius. */
export interface FlockGoal {
  x: number;
  y: number;
  strength: number;
  /** Reach of the goal. Infinity (default) pulls from anywhere. */
  radius?: number;
  /** Only this species follows it (default: all). */
  species?: number;
}

export type FlockEdges = 'wrap' | 'bounce' | 'steer';

export interface FlockOptions {
  width: number;
  height: number;
  /** wrap around (default), bounce off, or steer away from the edges. */
  edges?: FlockEdges;
  /** How far a boid sees. */
  perception?: number;
  /** Full field of view in radians (default 4.4, about 250 degrees: a blind spot behind). */
  viewAngle?: number;
  /** Neighbours closer than this push apart. */
  separationDistance?: number;
  separation?: number;
  alignment?: number;
  cohesion?: number;
  maxSpeed?: number;
  minSpeed?: number;
  /** Largest steering acceleration. */
  maxForce?: number;
  /** Random wander added to steering, 0 for none. */
  jitter?: number;
  /** How hard boids flee predators, and from how far. */
  flee?: number;
  fleeDistance?: number;
  /** How hard boids swerve around obstacles, edges and solid cells. */
  avoid?: number;
  /** Distance from an edge where 'steer' edges start turning boids. */
  margin?: number;
  /** Solid world: return true where a boid may not fly (for example a GridMap). */
  solid?: (x: number, y: number) => boolean;
  predatorSpeed?: number;
  predatorForce?: number;
  /** How far a predator sees prey. */
  predatorSight?: number;
  /** Distance at which a predator catches a boid. */
  catchDistance?: number;
  /** Seconds a predator rests after a catch. */
  predatorRest?: number;
  /** Remove caught boids (default true). They are listed in `caught` either way. */
  eat?: boolean;
  seed?: number;
}

export class Flock {
  width: number;
  height: number;
  edges: FlockEdges;
  perception: number;
  separationDistance: number;
  separation: number;
  alignment: number;
  cohesion: number;
  maxSpeed: number;
  minSpeed: number;
  maxForce: number;
  jitter: number;
  flee: number;
  fleeDistance: number;
  avoid: number;
  margin: number;
  solid: ((x: number, y: number) => boolean) | undefined;
  predatorSpeed: number;
  predatorForce: number;
  predatorSight: number;
  catchDistance: number;
  predatorRest: number;
  eat: boolean;
  readonly boids: Boid[] = [];
  readonly predators: Predator[] = [];
  readonly obstacles: FlockObstacle[] = [];
  readonly goals: FlockGoal[] = [];
  /** Boids caught during the last step, with who caught them. */
  readonly caught: { boid: Boid; by: Predator }[] = [];
  readonly random: Random;
  /** Seconds simulated so far. */
  time = 0;
  private viewCos = 0;
  private angle = 0;
  private nextId = 1;
  // Spatial hash: bucket heads and a next-link per boid, rebuilt each step.
  private hashCols = 0;
  private hashRows = 0;
  private hashW = 1;
  private hashH = 1;
  private head = new Int32Array(0);
  private next = new Int32Array(0);

  constructor(o: FlockOptions) {
    this.width = o.width;
    this.height = o.height;
    this.edges = o.edges ?? 'wrap';
    this.perception = o.perception ?? 10;
    this.separationDistance = o.separationDistance ?? 4;
    this.separation = o.separation ?? 2;
    this.alignment = o.alignment ?? 1;
    this.cohesion = o.cohesion ?? 0.8;
    this.maxSpeed = o.maxSpeed ?? 22;
    this.minSpeed = o.minSpeed ?? 8;
    this.maxForce = o.maxForce ?? 45;
    this.jitter = o.jitter ?? 0.15;
    this.flee = o.flee ?? 4;
    this.fleeDistance = o.fleeDistance ?? 16;
    this.avoid = o.avoid ?? 3;
    this.margin = o.margin ?? 8;
    this.solid = o.solid;
    this.predatorSpeed = o.predatorSpeed ?? 30;
    this.predatorForce = o.predatorForce ?? 40;
    this.predatorSight = o.predatorSight ?? 40;
    this.catchDistance = o.catchDistance ?? 2;
    this.predatorRest = o.predatorRest ?? 1.2;
    this.eat = o.eat ?? true;
    this.random = new Random(o.seed ?? 1);
    this.viewAngle = o.viewAngle ?? 4.4;
  }

  /** Full field of view in radians; 2 pi or more sees all around. */
  get viewAngle(): number {
    return this.angle;
  }

  set viewAngle(a: number) {
    this.angle = a;
    this.viewCos = a >= 2 * Math.PI ? -2 : dcos(a / 2);
  }

  /** Add one boid. */
  add(x: number, y: number, vx = 0, vy = 0, species = 0): Boid {
    const b: Boid = { id: this.nextId++, x, y, vx, vy, species, ax: 0, ay: 0, neighbors: 0 };
    this.boids.push(b);
    return b;
  }

  /** Add n boids at random places (inside the rectangle if given) flying in random directions. */
  spawn(n: number, o: { species?: number; x?: number; y?: number; w?: number; h?: number } = {}): Boid[] {
    const out: Boid[] = [];
    const x0 = o.x ?? 0;
    const y0 = o.y ?? 0;
    const w = o.w ?? this.width;
    const h = o.h ?? this.height;
    for (let i = 0; i < n; i++) {
      let x = 0;
      let y = 0;
      for (let tries = 0; tries < 20; tries++) {
        x = x0 + this.random.range(0, w);
        y = y0 + this.random.range(0, h);
        if (!this.blocked(x, y)) break;
      }
      // A random unit direction without trig: rejection-sample the unit disc.
      let dx = 0;
      let dy = 0;
      let d = 0;
      do {
        dx = this.random.range(-1, 1);
        dy = this.random.range(-1, 1);
        d = dx * dx + dy * dy;
      } while (d > 1 || d < 0.01);
      const s = ((this.minSpeed + this.maxSpeed) / 2) / Math.sqrt(d);
      out.push(this.add(x, y, dx * s, dy * s, o.species ?? 0));
    }
    return out;
  }

  remove(b: Boid): void {
    const i = this.boids.indexOf(b);
    if (i >= 0) this.boids.splice(i, 1);
    for (const p of this.predators) if (p.target === b) p.target = undefined;
  }

  addPredator(x: number, y: number, vx = 0, vy = 0): Predator {
    const p: Predator = { id: this.nextId++, x, y, vx, vy, target: undefined, rest: 0, caught: 0, chase: 0 };
    this.predators.push(p);
    return p;
  }

  removePredator(p: Predator): void {
    const i = this.predators.indexOf(p);
    if (i >= 0) this.predators.splice(i, 1);
  }

  /** The boid nearest to (x, y) within maxDistance. */
  nearest(x: number, y: number, maxDistance = Infinity): Boid | undefined {
    let best: Boid | undefined;
    let bd = maxDistance * maxDistance;
    for (const b of this.boids) {
      const [dx, dy] = this.delta(x, y, b.x, b.y);
      const d = dx * dx + dy * dy;
      if (d < bd) (bd = d), (best = b);
    }
    return best;
  }

  /** Boids that boid b can see (within perception and its field of view), any species. */
  neighborsOf(b: Boid): Boid[] {
    this.rebuildHash();
    const out: Boid[] = [];
    this.forNeighbors(b, (o) => out.push(o));
    return out;
  }

  /** Average heading agreement 0..1: 1 when every boid flies the same way. */
  polarization(species?: number): number {
    let sx = 0;
    let sy = 0;
    let n = 0;
    for (const b of this.boids) {
      if (species !== undefined && b.species !== species) continue;
      const s = Math.sqrt(b.vx * b.vx + b.vy * b.vy);
      if (s === 0) continue;
      sx += b.vx / s;
      sy += b.vy / s;
      n++;
    }
    return n ? Math.sqrt(sx * sx + sy * sy) / n : 0;
  }

  /** Shortest vector from (ax, ay) to (bx, by), across the wrap when edges wrap. */
  delta(ax: number, ay: number, bx: number, by: number): [number, number] {
    let dx = bx - ax;
    let dy = by - ay;
    if (this.edges === 'wrap') {
      if (dx > this.width / 2) dx -= this.width;
      else if (dx < -this.width / 2) dx += this.width;
      if (dy > this.height / 2) dy -= this.height;
      else if (dy < -this.height / 2) dy += this.height;
    }
    return [dx, dy];
  }

  /** Inside an obstacle or a solid cell. */
  blocked(x: number, y: number): boolean {
    if (this.solid?.(x, y)) return true;
    for (const o of this.obstacles) {
      const dx = x - o.x;
      const dy = y - o.y;
      if (dx * dx + dy * dy < o.r * o.r) return true;
    }
    return false;
  }

  /** Advance the flock by dt seconds. */
  step(dt: number): void {
    if (dt <= 0) return;
    this.caught.length = 0;
    this.rebuildHash();
    // Work out every boid's steering first, then move them all: the order of
    // the array never decides who reacts to whom.
    for (const b of this.boids) this.steer(b);
    for (const b of this.boids) this.move(b, dt);
    for (const p of this.predators) this.hunt(p, dt);
    if (this.eat && this.caught.length) for (const c of this.caught) this.remove(c.boid);
    this.time += dt;
  }

  private rebuildHash(): void {
    // Buckets at least `perception` wide that tile the world exactly, so
    // neighbours across a wrapped edge are always in an adjacent bucket.
    const cell = Math.max(1, this.perception);
    this.hashCols = Math.max(1, Math.floor(this.width / cell));
    this.hashRows = Math.max(1, Math.floor(this.height / cell));
    this.hashW = this.width / this.hashCols;
    this.hashH = this.height / this.hashRows;
    const n = this.hashCols * this.hashRows;
    if (this.head.length < n) this.head = new Int32Array(n);
    if (this.next.length < this.boids.length) this.next = new Int32Array(Math.max(16, this.boids.length * 2));
    this.head.fill(-1, 0, n);
    // Insert in reverse so each bucket lists boids in array order.
    for (let i = this.boids.length - 1; i >= 0; i--) {
      const h = this.bucket(this.boids[i]!.x, this.boids[i]!.y);
      this.next[i] = this.head[h]!;
      this.head[h] = i;
    }
  }

  private bucket(x: number, y: number): number {
    const cx = Math.max(0, Math.min(this.hashCols - 1, Math.floor(x / this.hashW)));
    const cy = Math.max(0, Math.min(this.hashRows - 1, Math.floor(y / this.hashH)));
    return cx + cy * this.hashCols;
  }

  /** Visit boids within perception of b and inside its field of view. */
  private forNeighbors(b: Boid, fn: (o: Boid, dx: number, dy: number, d2: number) => void): void {
    const r2 = this.perception * this.perception;
    const s = Math.sqrt(b.vx * b.vx + b.vy * b.vy);
    const hx = s > 0 ? b.vx / s : 0;
    const hy = s > 0 ? b.vy / s : 0;
    const cx = Math.max(0, Math.min(this.hashCols - 1, Math.floor(b.x / this.hashW)));
    const cy = Math.max(0, Math.min(this.hashRows - 1, Math.floor(b.y / this.hashH)));
    const wrap = this.edges === 'wrap';
    // With few buckets across, wrapping would visit one bucket twice; dedupe by span.
    const spanX = Math.min(this.hashCols, 3);
    const spanY = Math.min(this.hashRows, 3);
    for (let oy = 0; oy < spanY; oy++) {
      let by = spanY === 3 ? cy - 1 + oy : oy;
      if (wrap) by = ((by % this.hashRows) + this.hashRows) % this.hashRows;
      else if (by < 0 || by >= this.hashRows) continue;
      for (let ox = 0; ox < spanX; ox++) {
        let bx = spanX === 3 ? cx - 1 + ox : ox;
        if (wrap) bx = ((bx % this.hashCols) + this.hashCols) % this.hashCols;
        else if (bx < 0 || bx >= this.hashCols) continue;
        for (let i = this.head[bx + by * this.hashCols]!; i >= 0; i = this.next[i]!) {
          const o = this.boids[i]!;
          if (o === b) continue;
          const [dx, dy] = this.delta(b.x, b.y, o.x, o.y);
          const d2 = dx * dx + dy * dy;
          if (d2 > r2 || d2 === 0) continue;
          if (this.viewCos > -1) {
            const d = Math.sqrt(d2);
            if ((dx * hx + dy * hy) / d < this.viewCos) continue;
          }
          fn(o, dx, dy, d2);
        }
      }
    }
  }

  /** Reynolds steering toward a desired direction: (dir * speed) - velocity, capped. */
  private seek(vx: number, vy: number, dx: number, dy: number, speed: number, maxForce: number): [number, number] {
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d === 0) return [0, 0];
    let sx = (dx / d) * speed - vx;
    let sy = (dy / d) * speed - vy;
    const m = Math.sqrt(sx * sx + sy * sy);
    if (m > maxForce) (sx = (sx / m) * maxForce), (sy = (sy / m) * maxForce);
    return [sx, sy];
  }

  private steer(b: Boid): void {
    let sepX = 0, sepY = 0, aliX = 0, aliY = 0, cohX = 0, cohY = 0;
    let nSame = 0;
    let nAll = 0;
    const sd2 = this.separationDistance * this.separationDistance;
    this.forNeighbors(b, (o, dx, dy, d2) => {
      nAll++;
      // Other species are kept at a wider berth.
      const same = o.species === b.species;
      if (d2 < (same ? sd2 : sd2 * 2.25)) {
        sepX -= dx / d2;
        sepY -= dy / d2;
      }
      if (same) {
        nSame++;
        aliX += o.vx;
        aliY += o.vy;
        cohX += dx;
        cohY += dy;
      }
    });
    b.neighbors = nAll;
    const S = this.maxSpeed;
    const F = this.maxForce;
    let ax = 0;
    let ay = 0;
    const addSeek = (dx: number, dy: number, w: number) => {
      if (w === 0) return;
      const [sx, sy] = this.seek(b.vx, b.vy, dx, dy, S, F);
      ax += sx * w;
      ay += sy * w;
    };
    if (sepX || sepY) addSeek(sepX, sepY, this.separation);
    if (nSame) {
      addSeek(aliX, aliY, this.alignment);
      addSeek(cohX, cohY, this.cohesion);
    }

    // Predators: run directly away, harder the closer they are.
    for (const p of this.predators) {
      const [dx, dy] = this.delta(b.x, b.y, p.x, p.y);
      const d2 = dx * dx + dy * dy;
      const fd = this.fleeDistance;
      if (d2 < fd * fd && d2 > 0) addSeek(-dx, -dy, this.flee * (1 - Math.sqrt(d2) / fd) * 2);
    }

    // Goals.
    for (const g of this.goals) {
      if (g.species !== undefined && g.species !== b.species) continue;
      const [dx, dy] = this.delta(b.x, b.y, g.x, g.y);
      const d2 = dx * dx + dy * dy;
      const r = g.radius ?? Infinity;
      if (d2 > r * r || d2 === 0) continue;
      const fall = r === Infinity ? 1 : 1 - Math.sqrt(d2) / r;
      if (g.strength > 0) addSeek(dx, dy, g.strength * fall);
      else addSeek(-dx, -dy, -g.strength * fall);
    }

    // Obstacles: push out of the way when ahead or near, and slide around them.
    const sp = Math.sqrt(b.vx * b.vx + b.vy * b.vy) || 1;
    const hx = b.vx / sp;
    const hy = b.vy / sp;
    for (const o of this.obstacles) {
      const [dx, dy] = this.delta(b.x, b.y, o.x, o.y);
      const d = Math.sqrt(dx * dx + dy * dy);
      const reach = o.r + this.margin * 0.75;
      if (d >= reach || d === 0) continue;
      const near = 1 - (d - o.r) / (reach - o.r);
      // Away from the centre, plus sideways along the surface in the boid's turning direction.
      const side = hx * dy - hy * dx > 0 ? 1 : -1;
      addSeek(-dx / d + (dy / d) * side * 0.8, -dy / d - (dx / d) * side * 0.8, this.avoid * Math.min(1.5, near * 1.5));
    }
    if (this.solid) {
      const look = Math.max(2, this.perception * 0.5);
      if (this.solid(b.x + hx * look, b.y + hy * look)) {
        // Try turning left and right; take the clearer side.
        const lx = hx * 0.5 + hy * 0.87;
        const ly = hy * 0.5 - hx * 0.87;
        const rx = hx * 0.5 - hy * 0.87;
        const ry = hy * 0.5 + hx * 0.87;
        const leftFree = !this.solid(b.x + lx * look, b.y + ly * look);
        const rightFree = !this.solid(b.x + rx * look, b.y + ry * look);
        const [tx, ty] = leftFree || !rightFree ? [lx, ly] : [rx, ry];
        addSeek(leftFree || rightFree ? tx : -hx, leftFree || rightFree ? ty : -hy, this.avoid * 1.5);
      }
    }

    if (this.edges === 'steer') {
      const m = this.margin;
      let ex = 0;
      let ey = 0;
      if (b.x < m) ex += (m - b.x) / m;
      if (b.x > this.width - m) ex -= (b.x - this.width + m) / m;
      if (b.y < m) ey += (m - b.y) / m;
      if (b.y > this.height - m) ey -= (b.y - this.height + m) / m;
      if (ex || ey) addSeek(ex, ey, this.avoid * Math.min(1.5, Math.sqrt(ex * ex + ey * ey)));
    }

    if (this.jitter > 0) {
      ax += this.random.range(-1, 1) * F * this.jitter;
      ay += this.random.range(-1, 1) * F * this.jitter;
    }
    b.ax = ax;
    b.ay = ay;
  }

  private move(b: Boid, dt: number): void {
    b.vx += b.ax * dt;
    b.vy += b.ay * dt;
    const s = Math.sqrt(b.vx * b.vx + b.vy * b.vy);
    if (s > this.maxSpeed) (b.vx *= this.maxSpeed / s), (b.vy *= this.maxSpeed / s);
    else if (s < this.minSpeed) {
      if (s > 1e-9) (b.vx *= this.minSpeed / s), (b.vy *= this.minSpeed / s);
      else b.vx = this.minSpeed;
    }
    let nx = b.x + b.vx * dt;
    let ny = b.y + b.vy * dt;
    if (this.solid?.(nx, ny)) {
      // Slide along the wall instead of entering it.
      if (!this.solid(nx, b.y)) (ny = b.y), (b.vy = -b.vy * 0.5);
      else if (!this.solid(b.x, ny)) (nx = b.x), (b.vx = -b.vx * 0.5);
      else (nx = b.x), (ny = b.y), (b.vx = -b.vx), (b.vy = -b.vy);
    }
    b.x = nx;
    b.y = ny;
    this.keepIn(b);
    // Never end a step inside a rock: push out to its surface.
    for (const o of this.obstacles) {
      const dx = b.x - o.x;
      const dy = b.y - o.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < o.r * o.r) {
        const d = Math.sqrt(d2) || 1e-6;
        b.x = o.x + (dx / d) * o.r;
        b.y = o.y + (dy / d) * o.r;
      }
    }
  }

  private keepIn(a: { x: number; y: number; vx: number; vy: number }): void {
    const W = this.width;
    const H = this.height;
    if (this.edges === 'wrap') {
      if (a.x < 0) a.x += W;
      else if (a.x >= W) a.x -= W;
      if (a.y < 0) a.y += H;
      else if (a.y >= H) a.y -= H;
      return;
    }
    if (a.x < 0) (a.x = -a.x), (a.vx = Math.abs(a.vx));
    else if (a.x > W) (a.x = 2 * W - a.x), (a.vx = -Math.abs(a.vx));
    if (a.y < 0) (a.y = -a.y), (a.vy = Math.abs(a.vy));
    else if (a.y > H) (a.y = 2 * H - a.y), (a.vy = -Math.abs(a.vy));
  }

  private hunt(p: Predator, dt: number): void {
    const speed = p.rest > 0 ? this.predatorSpeed * 0.35 : this.predatorSpeed;
    p.rest = Math.max(0, p.rest - dt);
    if (p.target && !this.boids.includes(p.target)) p.target = undefined;
    // Pick the nearest boid in sight; keep the current one unless it got away.
    const sight = this.predatorSight;
    if (p.target) {
      const [dx, dy] = this.delta(p.x, p.y, p.target.x, p.target.y);
      if (dx * dx + dy * dy > sight * sight * 1.5) p.target = undefined;
    }
    // A chase that drags on (prey hugging a wall, say) is given up for other prey.
    p.chase += dt;
    if (p.target && p.chase > 4) {
      const old = p.target;
      p.target = undefined;
      let bd = sight * sight;
      for (const b of this.boids) {
        if (b === old) continue;
        const [dx, dy] = this.delta(p.x, p.y, b.x, b.y);
        const d = dx * dx + dy * dy;
        if (d < bd) (bd = d), (p.target = b);
      }
      p.chase = 0;
    }
    if (!p.target) (p.target = this.nearest(p.x, p.y, sight)), (p.chase = 0);
    let ax = 0;
    let ay = 0;
    const t = p.target;
    if (t && p.rest === 0) {
      const [dx, dy] = this.delta(p.x, p.y, t.x, t.y);
      // Lead the target a little: aim where it will be.
      const d = Math.sqrt(dx * dx + dy * dy);
      const lead = Math.min(0.6, d / Math.max(1, speed));
      [ax, ay] = this.seek(p.vx, p.vy, dx + t.vx * lead, dy + t.vy * lead, speed, this.predatorForce);
    } else {
      // Nothing in sight: cruise toward the nearest prey anywhere, at a patrol pace, with a slow random turn.
      const far = p.rest === 0 ? this.nearest(p.x, p.y) : undefined;
      if (far) {
        const [dx, dy] = this.delta(p.x, p.y, far.x, far.y);
        [ax, ay] = this.seek(p.vx, p.vy, dx, dy, speed * 0.6, this.predatorForce * 0.5);
      }
      ax += this.random.range(-1, 1) * this.predatorForce * 0.3;
      ay += this.random.range(-1, 1) * this.predatorForce * 0.3;
    }
    for (const o of this.obstacles) {
      const dx = p.x - o.x;
      const dy = p.y - o.y;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d < o.r + 4 && d > 0) (ax += (dx / d) * this.predatorForce), (ay += (dy / d) * this.predatorForce);
    }
    if (this.edges === 'steer') {
      // Hawks dare to fly closer to the edges than their prey.
      const m = this.margin * 0.4;
      if (p.x < m) ax += this.predatorForce;
      if (p.x > this.width - m) ax -= this.predatorForce;
      if (p.y < m) ay += this.predatorForce;
      if (p.y > this.height - m) ay -= this.predatorForce;
    }
    p.vx += ax * dt;
    p.vy += ay * dt;
    const s = Math.sqrt(p.vx * p.vx + p.vy * p.vy);
    if (s > speed) (p.vx *= speed / s), (p.vy *= speed / s);
    else if (s < speed * 0.3) {
      const k = s > 1e-9 ? (speed * 0.3) / s : 0;
      if (k) (p.vx *= k), (p.vy *= k);
      else p.vx = speed * 0.3;
    }
    let nx = p.x + p.vx * dt;
    let ny = p.y + p.vy * dt;
    if (this.solid?.(nx, ny)) (nx = p.x), (ny = p.y), (p.vx = -p.vx), (p.vy = -p.vy);
    p.x = nx;
    p.y = ny;
    this.keepIn(p);
    if (p.rest > 0) return;
    const cd2 = this.catchDistance * this.catchDistance;
    for (const b of this.boids) {
      if (this.caught.some((c) => c.boid === b)) continue;
      const [dx, dy] = this.delta(p.x, p.y, b.x, b.y);
      if (dx * dx + dy * dy <= cd2) {
        this.caught.push({ boid: b, by: p });
        p.caught++;
        p.rest = this.predatorRest;
        p.target = undefined;
        break;
      }
    }
  }
}
