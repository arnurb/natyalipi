/**
 * A tiny MLP policy runner for agents exported by rl/benchmarks/export_policy.py:
 * tanh hidden layers, linear logits, arg-max action (the greedy policy).
 */
export interface MlpJson {
  format: 'natyalipi-mlp';
  activation: 'tanh';
  layers: { w: number[][]; b: number[] }[];
  meta?: Record<string, unknown>;
}

export function mlpPolicy(net: MlpJson): (obs: Float32Array) => number {
  const layers = net.layers.map((l) => ({ w: l.w.map((r) => Float32Array.from(r)), b: Float32Array.from(l.b) }));
  return (obs) => {
    let x: Float32Array = obs;
    layers.forEach((l, i) => {
      const y = new Float32Array(l.b.length);
      for (let j = 0; j < y.length; j++) {
        const row = l.w[j]!;
        let acc = l.b[j]!;
        for (let k = 0; k < row.length; k++) acc += row[k]! * x[k]!;
        y[j] = i < layers.length - 1 ? Math.tanh(acc) : acc;
      }
      x = y;
    });
    let best = 0;
    for (let j = 1; j < x.length; j++) if (x[j]! > x[best]!) best = j;
    return best;
  };
}
