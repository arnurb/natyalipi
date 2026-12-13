"""Summarise the adaptive-waves runs for the research page and the report.

    python rl/benchmarks/adaptive_summary.py

Reads results/adaptive/<director>/seed*.csv, final_eval.json and
baselines.json, and writes docs/research/adaptive-waves.json (what the
research page draws) and results/adaptive/summary.md.

Statistics are over training seeds (the unit of replication): means, min-max,
and an exact two-sided permutation test on the per-seed values for each
director against the random baseline (10 seeds a side: all 184,756 splits).
Steps-to-threshold use the 100k evaluation grid.
"""

from __future__ import annotations

import csv
import itertools
import json
import os
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
RES = Path(os.environ.get("ADAPTIVE_RESULTS", HERE / "results" / "adaptive"))
OUT = HERE.parents[1] / "docs" / "research" / "adaptive-waves.json"
DIRECTORS = ["fixed", "random", "staircase", "focus"]
DIALS = ["count", "spread", "pace", "tempo", "heft", "swift", "ranged"]
THRESHOLDS = [0.7, 0.8, 0.9]


def load(director: str) -> dict[int, list[dict]]:
    runs = {}
    for p in sorted((RES / director).glob("seed*.csv")):
        with p.open() as f:
            runs[int(p.stem[4:])] = [{k: float(v) for k, v in r.items()} for r in csv.DictReader(f)]
    return runs


def first_reach(rows: list[dict], key: str, thr: float) -> float | None:
    for r in rows:
        if r[key] >= thr:
            return r["timesteps"]
    return None


def perm_test(a: list[float], b: list[float]) -> float:
    """Exact two-sided permutation test on the difference of means."""
    a, b = np.asarray(a, float), np.asarray(b, float)
    pooled = np.concatenate([a, b])
    obs = abs(a.mean() - b.mean())
    n, hits, total = len(a), 0, 0
    for idx in itertools.combinations(range(len(pooled)), n):
        mask = np.zeros(len(pooled), bool)
        mask[list(idx)] = True
        d = abs(pooled[mask].mean() - pooled[~mask].mean())
        hits += d >= obs - 1e-12
        total += 1
    return hits / total


def _round(x):
    if isinstance(x, float):
        return round(x, 4)
    if isinstance(x, dict):
        return {k: _round(v) for k, v in x.items()}
    if isinstance(x, list):
        return [_round(v) for v in x]
    return x


def main():
    data: dict = {"dials": DIALS, "directors": {}, "thresholds": THRESHOLDS}
    per_seed: dict[str, dict[str, list[float]]] = {}
    for d in DIRECTORS:
        runs = load(d)
        if not runs:
            continue
        steps = [r["timesteps"] for r in next(iter(runs.values()))]
        n = min(len(rows) for rows in runs.values())
        curves = {}
        for key in ["exam_hold", "exam_pass", "probe_mean", *[f"probe_{x}" for x in DIALS], *[f"level_{x}" for x in DIALS], "train_hold_ema", "episodes"]:
            curves[key] = [[rows[i][key] for i in range(n)] for rows in runs.values()]
        stats = {
            # Area under the exam learning curve: mean exam hold over all evaluations (trapezoid over steps).
            "auc": [float(np.trapezoid(rows_k, steps[:n]) / (steps[n - 1] - steps[0])) for rows_k in curves["exam_hold"]],
            "final_curve": [rows_k[-1] for rows_k in curves["exam_hold"]],
            # Same for the probe battery (skill across every dial).
            "probe_auc": [float(np.trapezoid(rows_k, steps[:n]) / (steps[n - 1] - steps[0])) for rows_k in curves["probe_mean"]],
            "best": [max(rows_k) for rows_k in curves["exam_hold"]],
        }
        for thr in THRESHOLDS:
            stats[f"reach_{thr}"] = [first_reach(rows, "exam_hold", thr) for rows in runs.values()]
        per_seed[d] = stats
        data["directors"][d] = {"seeds": list(runs), "steps": steps[:n], "curves": curves, "stats": stats}

    fe = RES / "final_eval.json"
    if fe.exists():
        rows = json.loads(fe.read_text())
        for d in data["directors"]:
            mine = sorted([r for r in rows if r["director"] == d], key=lambda r: r["seed"])
            data["directors"][d]["final"] = mine
            per_seed[d]["final_exam"] = [r["exam_hold"] for r in mine]
            per_seed[d]["final_probes"] = [r["probe_mean"] for r in mine]
            if mine and "hard_hold" in mine[0]:
                per_seed[d]["final_hard"] = [r["hard_hold"] for r in mine]
    bl = RES / "baselines.json"
    if bl.exists():
        data["baselines"] = json.loads(bl.read_text())

    # Each director against the random baseline, per metric.
    tests = {}
    if "random" in per_seed:
        for d in per_seed:
            if d == "random":
                continue
            tests[d] = {}
            for key in ["auc", "probe_auc", "reach_0.8", "reach_0.9", "final_curve", "final_exam", "final_hard", "final_probes"]:
                if key in per_seed[d] and key in per_seed["random"] and None not in per_seed[d][key] + per_seed["random"][key]:
                    a, b = per_seed[d][key], per_seed["random"][key]
                    tests[d][key] = {"diff": float(np.mean(a) - np.mean(b)), "p": perm_test(a, b)}
    data["tests_vs_random"] = tests

    meta = next(iter(sorted((RES / "focus").glob("seed*.json"))), None)
    if meta:
        data["config"] = json.loads(meta.read_text())
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(_round(data), separators=(",", ":")))
    print(f"wrote {OUT} ({OUT.stat().st_size // 1024} KB)")

    # Markdown summary.
    lines = ["| Director | Seeds | Mean exam hold over training (AUC) | Mean probe hold over training | Exam hold at the end of training | Final exam (256 waves) | Final hard exam (256 waves) | Final probes (224 waves) | Steps to exam hold 0.8 |", "|---|---|---|---|---|---|---|---|---|"]
    fmt = lambda xs: f"{np.mean(xs):.3f} ({min(xs):.3f} to {max(xs):.3f})"
    for d, st in per_seed.items():
        reach = st["reach_0.8"]
        got = [x for x in reach if x is not None]
        reach_s = (f"{np.mean(got) / 1e6:.2f}M" if got else "never") + f" ({len(got)}/{len(reach)} seeds)"
        lines.append(f"| {d} | {len(st['auc'])} | {fmt(st['auc'])} | {fmt(st['probe_auc'])} | {fmt(st['final_curve'])} | {fmt(st['final_exam']) if 'final_exam' in st else '-'} | {fmt(st['final_hard']) if 'final_hard' in st else '-'} | {fmt(st['final_probes']) if 'final_probes' in st else '-'} | {reach_s} |")
    lines += ["", "Permutation tests against the random baseline (difference of means, exact two-sided p):", ""]
    for d, t in tests.items():
        lines.append(f"* {d}: " + ", ".join(f"{k} {v['diff']:+.3f} (p={v['p']:.3f})" for k, v in t.items()))
    (RES / "summary.md").write_text("\n".join(lines) + "\n")
    print("\n".join(lines))


if __name__ == "__main__":
    main()
