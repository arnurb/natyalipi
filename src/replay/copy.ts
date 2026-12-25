/**
 * A deep copy that keeps classes, Maps, Sets, typed arrays and links between
 * objects inside the state. Not for states that hold functions, or that are
 * compared by identity with objects outside them (a shared table of monster kinds).
 */
export function copyState<T>(value: T): T {
  const seen = new Map<object, object>();
  const copy = (v: unknown): unknown => {
    if (typeof v !== 'object' || v === null) return v;
    const known = seen.get(v);
    if (known) return known;
    if (ArrayBuffer.isView(v) && !(v instanceof DataView)) return remember(v, (v as unknown as Uint8Array).slice());
    if (v instanceof Map) {
      const out = remember(v, new Map<unknown, unknown>());
      for (const [k, x] of v) out.set(copy(k), copy(x));
      return out;
    }
    if (v instanceof Set) {
      const out = remember(v, new Set<unknown>());
      for (const x of v) out.add(copy(x));
      return out;
    }
    const out = remember(v, Array.isArray(v) ? new Array<unknown>(v.length) : (Object.create(Object.getPrototypeOf(v) as object | null) as object));
    for (const k of Object.keys(v)) (out as Record<string, unknown>)[k] = copy((v as Record<string, unknown>)[k]);
    return out;
  };
  const remember = <C extends object>(from: object, to: C): C => {
    seen.set(from, to);
    return to;
  };
  return copy(value) as T;
}
