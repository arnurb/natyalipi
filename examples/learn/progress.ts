/**
 * Tutorial progress and code, kept in this browser only. Nothing is sent
 * anywhere. Storage can be missing or full (private windows); then progress
 * simply is not kept.
 */
export interface KeyValue {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const DONE = 'natyalipi.learn.done';
const codeKey = (tutorial: string, step: number) => `natyalipi.learn.code.${tutorial}.${step}`;

export class Progress {
  private done: Set<string>;

  constructor(private readonly store: KeyValue | undefined) {
    let list: unknown = [];
    try {
      list = JSON.parse(store?.getItem(DONE) ?? '[]');
    } catch {
      list = [];
    }
    this.done = new Set(Array.isArray(list) ? list.filter((x): x is string => typeof x === 'string') : []);
  }

  isDone(tutorial: string, step: number): boolean {
    return this.done.has(`${tutorial}/${step}`);
  }

  /** Steps done in a tutorial. */
  count(tutorial: string, steps: number): number {
    let n = 0;
    for (let i = 0; i < steps; i++) if (this.isDone(tutorial, i)) n++;
    return n;
  }

  markDone(tutorial: string, step: number): void {
    if (this.isDone(tutorial, step)) return;
    this.done.add(`${tutorial}/${step}`);
    this.write(DONE, JSON.stringify([...this.done]));
  }

  code(tutorial: string, step: number): string | undefined {
    try {
      return this.store?.getItem(codeKey(tutorial, step)) ?? undefined;
    } catch {
      return undefined;
    }
  }

  saveCode(tutorial: string, step: number, code: string | undefined): void {
    try {
      if (code === undefined) this.store?.removeItem(codeKey(tutorial, step));
      else this.write(codeKey(tutorial, step), code);
    } catch {
      /* not kept */
    }
  }

  private write(key: string, value: string): void {
    try {
      this.store?.setItem(key, value);
    } catch {
      /* storage full or blocked: not kept */
    }
  }
}

export function browserStore(): KeyValue | undefined {
  try {
    return localStorage;
  } catch {
    return undefined;
  }
}
