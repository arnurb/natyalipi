/** Seeded PRNG (mulberry32). Engine code never calls Math.random, so runs are reproducible. */
export class Random {
  private current: number;

  constructor(seed = 1) {
    this.current = seed >>> 0;
  }

  /** Where the generator is in its sequence: two generators with the same state give the same numbers from here on. */
  get state(): number {
    return this.current;
  }

  /** Float in [0, 1). */
  next(): number {
    let t = (this.current = (this.current + 0x6d2b79f5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** Float in [min, max). */
  range(min: number, max: number): number {
    return min + (max - min) * this.next();
  }

  /** Integer in [min, max]. */
  int(min: number, max: number): number {
    return Math.floor(this.range(min, max + 1));
  }

  pick<T>(items: readonly T[]): T {
    if (items.length === 0) throw new Error('Random.pick on empty array');
    return items[Math.floor(this.next() * items.length)]!;
  }
}
