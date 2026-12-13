# Adaptive waves: wave directors for skill training in Ringward

Does a director that picks each wave's difficulty dials from the player's
performance make a PPO player improve faster than random waves? Full write-up
with charts and a playable drill: `examples/research.html` (source
`docs/research/adaptive-waves.md`). The page is unpublished while the work is
preliminary: open it with `npm run dev`, or build it with `VITE_RESEARCH=1 npm run build`. Inspired by ProcDefense (Thorne,
Nelakkutti, Reinhart and Jhala, AIIDE 2017 EXAG workshop).

## Setup

* Env `Natyalipi/RingwardDrill-v0`: one Ringward wave, paddle only, core never
  falls, score = hold rate (share of the wave's bite kept off the core).
* Waves from seven dials in [0, 1]: size, spread, speed, tempo, heft, swift,
  ranged (`examples/sketches/ringward/drill.ts`).
* Directors: `fixed` (target, all dials 0.6), `random` (uniform per dial),
  `staircase` (one level, ±0.05), `focus` (per-dial levels, probes the weakest
  dial a step up; held probe raises it, slip lowers it).
* PPO as in `train_ppo.py` (64×64 MLP, 16 envs, n_steps 128), reward
  normalisation, 3M steps, 10 seeds per director. Evaluations every 100k
  steps on held-out batteries: exam (32 target waves) and probes (4 waves per
  dial, that dial at 1.0, the rest 0.25). Final: 256 exam, 256 hard (all
  dials 1.0) and 224 probe waves from another seed range.
* About 6.5 min per run on one core of a 4-core VM, 4 runs in parallel.

## Results

| Director | Seeds | Mean exam hold over training (AUC) | Mean probe hold over training | Exam hold at the end of training | Final exam (256 waves) | Final hard exam (256 waves) | Final probes (224 waves) | Steps to exam hold 0.8 |
|---|---|---|---|---|---|---|---|---|
| fixed | 10 | 0.851 (0.802 to 0.885) | 0.895 (0.860 to 0.925) | 0.990 (0.972 to 1.000) | 0.988 (0.972 to 0.998) | 0.389 (0.165 to 0.432) | 0.978 (0.957 to 0.987) | 0.99M (10/10 seeds) |
| random | 10 | 0.813 (0.795 to 0.841) | 0.907 (0.888 to 0.914) | 0.979 (0.959 to 0.993) | 0.975 (0.960 to 0.989) | 0.348 (0.210 to 0.416) | 0.988 (0.975 to 0.994) | 0.96M (10/10 seeds) |
| staircase | 10 | 0.757 (0.692 to 0.822) | 0.858 (0.805 to 0.905) | 0.967 (0.930 to 0.985) | 0.965 (0.938 to 0.981) | 0.649 (0.494 to 0.742) | 0.977 (0.955 to 0.987) | 1.60M (10/10 seeds) |
| focus | 10 | 0.832 (0.791 to 0.873) | 0.919 (0.888 to 0.948) | 0.985 (0.969 to 0.994) | 0.989 (0.985 to 0.991) | 0.593 (0.520 to 0.687) | 0.992 (0.981 to 0.997) | 0.88M (10/10 seeds) |

Permutation tests against the random baseline (difference of means, exact two-sided p):

* fixed: auc +0.038 (p=0.002), probe_auc -0.012 (p=0.122), reach_0.8 +30000.000 (p=0.810), reach_0.9 -10000.000 (p=1.000), final_curve +0.010 (p=0.049), final_exam +0.013 (p=0.005), final_hard +0.041 (p=0.232), final_probes -0.010 (p=0.005)
* staircase: auc -0.056 (p=0.000), probe_auc -0.049 (p=0.000), reach_0.8 +640000.000 (p=0.000), reach_0.9 +830000.000 (p=0.000), final_curve -0.012 (p=0.090), final_exam -0.010 (p=0.114), final_hard +0.301 (p=0.000), final_probes -0.011 (p=0.005)
* focus: auc +0.018 (p=0.022), probe_auc +0.012 (p=0.033), reach_0.8 -80000.000 (p=0.347), reach_0.9 -180000.000 (p=0.050), final_curve +0.006 (p=0.205), final_exam +0.014 (p=0.000), final_hard +0.245 (p=0.000), final_probes +0.005 (p=0.057)

Reference players on the final batteries (`results/adaptive/baselines.json`):
built-in CPU pilot 0.676 exam, 0.248 hard, 0.864 probes; random actions 0.096,
0.041, 0.216.

Steps-to-threshold are on the 100k evaluation grid.

## Reproduce

```bash
npm ci && npm run rl:build
pip install -e "rl[train]"
python rl/benchmarks/adaptive_waves.py baselines
for s in 0 1 2 3 4 5 6 7 8 9; do for d in fixed random staircase focus; do
  python rl/benchmarks/adaptive_waves.py train --director $d --seed $s --timesteps 3000000
done; done
python rl/benchmarks/adaptive_waves.py final
python rl/benchmarks/adaptive_summary.py     # docs/research/adaptive-waves.json + results/adaptive/summary.md
python rl/benchmarks/export_policy.py rl/benchmarks/results/adaptive/focus/seed1.zip docs/research/agents/focus.json
```

Per-run config, versions and wall time: `results/adaptive/<director>/seed<N>.json`;
evaluation rows: the matching `.csv`. Models (`.zip`) are not committed.
