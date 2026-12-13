"""Adaptive waves experiment: does a wave director speed up skill growth?

Trains PPO on the Ringward drill with one of four wave directors choosing
each training wave's seven difficulty dials, and measures skill on fixed
held-out batteries that do not depend on the director:

* exam   : waves at the target level (every dial 0.6), the goal skill
* probes : one dial at 1.0 and the rest at 0.25, per dial (skill profile)
* hard   : every dial at 1.0, beyond the target (final evaluation only)

    python rl/benchmarks/adaptive_waves.py train --director focus --seed 0 --timesteps 3000000
    python rl/benchmarks/adaptive_waves.py baselines

Writes results/adaptive/<director>/seed<N>.csv (one row per evaluation, with
the director's dial levels at that moment) and .json (config, versions).
Directors: fixed, random, staircase, focus (see examples/sketches/ringward/drill.ts).
"""

from __future__ import annotations

import argparse
import csv
import json
import os
import platform
import subprocess
import sys
import time
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import gymnasium  # noqa: E402
import stable_baselines3  # noqa: E402
import torch  # noqa: E402
from stable_baselines3 import PPO  # noqa: E402
from stable_baselines3.common.callbacks import BaseCallback  # noqa: E402
from stable_baselines3.common.utils import set_random_seed  # noqa: E402
from stable_baselines3.common.vec_env import VecNormalize  # noqa: E402

from natyalipi_rl.bridge import AUTOPILOT  # noqa: E402
from natyalipi_rl.vec_env import NatyalipiVecEnv  # noqa: E402

GAME = "ringward-drill"
DIRECTORS = ["fixed", "random", "staircase", "focus"]
DIALS = ["count", "spread", "pace", "tempo", "heft", "swift", "ranged"]
# Same PPO settings as the Volley/Bricksmith baselines (train_ppo.py).
PPO_KW = dict(
    n_steps=128,
    batch_size=256,
    n_epochs=4,
    learning_rate=2.5e-4,
    gamma=0.99,
    gae_lambda=0.95,
    clip_range=0.1,
    ent_coef=0.01,
    vf_coef=0.5,
    max_grad_norm=0.5,
    policy_kwargs=dict(net_arch=dict(pi=[64, 64], vf=[64, 64])),
)
N_ENVS = 16
MAX_STEPS = 3_000  # 200 s of game time; a wave still running then is forfeited
EXAM_EPISODES = 32
PROBE_EPISODES = 4  # per dial
EVAL_SEED = 1_000_000  # game seeds from here are never trained on
FINAL_SEED = 2_000_000
RESULTS = Path(__file__).resolve().parent / "results" / "adaptive"


def battery(policy_fn, which: str, episodes: int, seed: int) -> np.ndarray:
    """Hold rate of each episode of a battery (exam or probes), one episode per copy."""
    env = NatyalipiVecEnv(GAME, n_envs=episodes, max_steps=MAX_STEPS, seed=0, options={"battery": which})
    obs = env.runner.reset_all([seed + i for i in range(episodes)])
    done = np.zeros(episodes, dtype=bool)
    hold = np.zeros(episodes)
    while not done.all():
        obs, _, dones, infos = env.step(policy_fn(obs))
        for i in np.flatnonzero(dones & ~done):
            hold[i] = infos[i]["episode"]["score"]
            done[i] = True
    env.close()
    return hold


def evaluate(policy_fn, seed: int = EVAL_SEED, exam_n: int = EXAM_EPISODES, probe_n: int = PROBE_EPISODES, hard_n: int = 0) -> dict:
    exam = battery(policy_fn, "exam", exam_n, seed)
    # Probe battery: game seed s plays probe s % 7, so 7*k copies give k per dial.
    probes = battery(policy_fn, "probes", probe_n * len(DIALS), seed - seed % len(DIALS))
    row = dict(exam_hold=float(exam.mean()), exam_pass=float((exam >= 0.8).mean()))
    for k, d in enumerate(DIALS):
        row[f"probe_{d}"] = float(probes[k :: len(DIALS)].mean())
    row["probe_mean"] = float(probes.mean())
    if hard_n:
        hard = battery(policy_fn, "hard", hard_n, seed)
        row["hard_hold"] = float(hard.mean())
    return row


class EvalLog(BaseCallback):
    def __init__(self, env: NatyalipiVecEnv, every: int, path: Path):
        super().__init__()
        self.env, self.every, self.path = env, every, path
        self.next = 0
        self.t0 = time.time()
        self.rows: list[dict] = []

    def _on_training_start(self):
        self.t0 = time.time()
        self._eval()

    def _on_step(self) -> bool:
        if self.num_timesteps >= self.next:
            self._eval()
        return True

    def _on_training_end(self):
        if self.rows[-1]["timesteps"] != self.num_timesteps:
            self._eval()

    def _eval(self):
        wall = time.time() - self.t0
        row = dict(timesteps=self.num_timesteps, wall_s=round(wall, 1))
        row.update(evaluate(lambda o: self.model.predict(o, deterministic=True)[0]))
        st = self.env.runner.query()
        row["episodes"] = st["episodes"]
        row["train_hold_ema"] = round(st["meanHold"], 4)
        for d in DIALS:
            row[f"level_{d}"] = st["levels"][d]
        self.rows.append(row)
        with self.path.open("w", newline="") as f:
            w = csv.DictWriter(f, fieldnames=list(row))
            w.writeheader()
            w.writerows(self.rows)
        lv = " ".join(f"{st['levels'][d]:.2f}" for d in DIALS)
        print(f"[{self.path.parent.name} {self.path.stem}] t={row['timesteps']:>8} wall={wall:6.0f}s exam={row['exam_hold']:.3f} pass={row['exam_pass']:.2f} probes={row['probe_mean']:.3f} levels={lv}", flush=True)
        self.next = (self.num_timesteps // self.every + 1) * self.every


def git_commit() -> str:
    try:
        return subprocess.check_output(["git", "rev-parse", "--short", "HEAD"], text=True).strip()
    except Exception:
        return "unknown"


def train(args):
    torch.set_num_threads(args.threads)
    set_random_seed(args.seed)
    out = args.out / args.director
    out.mkdir(parents=True, exist_ok=True)
    raw = NatyalipiVecEnv(GAME, n_envs=N_ENVS, max_steps=MAX_STEPS, seed=args.seed,
                          options={"director": args.director, "seed": args.seed + 1})
    env = VecNormalize(raw, norm_obs=False, norm_reward=True, gamma=PPO_KW["gamma"])
    model = PPO("MlpPolicy", env, seed=args.seed, verbose=0, device="cpu", **PPO_KW)
    cb = EvalLog(raw, args.eval_every, out / f"seed{args.seed}.csv")
    t0 = time.time()
    model.learn(total_timesteps=args.timesteps, callback=cb)
    wall = time.time() - t0
    model.save(out / f"seed{args.seed}.zip")
    meta = dict(
        game=GAME, director=args.director, seed=args.seed, timesteps=args.timesteps, n_envs=N_ENVS, frameskip=4,
        max_steps=MAX_STEPS, exam_episodes=EXAM_EPISODES, probe_episodes_per_dial=PROBE_EPISODES, eval_seed=EVAL_SEED,
        ppo=PPO_KW, norm_reward=True, wall_s=round(wall, 1), steps_per_s=round(args.timesteps / wall),
        torch_threads=args.threads,
        versions=dict(python=platform.python_version(), torch=torch.__version__, sb3=stable_baselines3.__version__,
                      gymnasium=gymnasium.__version__, numpy=np.__version__,
                      node=subprocess.check_output(["node", "--version"], text=True).strip()),
        machine=dict(cpu=platform.processor() or platform.machine(), cores=os.cpu_count()),
        commit=git_commit(),
    )
    (out / f"seed{args.seed}.json").write_text(json.dumps(meta, indent=2))
    raw.close()


def final(args):
    """Final models on bigger held-out batteries (256 exam waves, 256 hard waves, 32 per probe dial)."""
    path = args.out / "final_eval.json"
    # Keep models already evaluated (evaluation is deterministic), add new ones.
    rows = json.loads(path.read_text()) if path.exists() else []
    done = {(r["director"], r["seed"]) for r in rows}
    for director in DIRECTORS:
        for zip_path in sorted((args.out / director).glob("seed*.zip")):
            if (director, int(zip_path.stem[4:])) in done:
                continue
            model = PPO.load(zip_path, device="cpu")
            r = evaluate(lambda o: model.predict(o, deterministic=True)[0], seed=FINAL_SEED, exam_n=256, probe_n=32, hard_n=256)
            r.update(director=director, seed=int(zip_path.stem[4:]))
            rows.append(r)
            print(r, flush=True)
            path.write_text(json.dumps(sorted(rows, key=lambda r: (r["director"], r["seed"])), indent=2))


def baselines(args):
    """Reference policies on the final batteries: uniform random actions and the built-in CPU pilot."""
    rng = np.random.default_rng(0)
    rows = []
    for name, fn in [("random", lambda o: rng.integers(0, 18, len(o))), ("builtin_cpu", lambda o: np.full(len(o), AUTOPILOT))]:
        r = evaluate(fn, seed=FINAL_SEED, exam_n=256, probe_n=32, hard_n=256)
        r["policy"] = name
        rows.append(r)
        print(r, flush=True)
    args.out.mkdir(parents=True, exist_ok=True)
    (args.out / "baselines.json").write_text(json.dumps(rows, indent=2))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("cmd", choices=["train", "final", "baselines"])
    ap.add_argument("--director", choices=DIRECTORS, default="fixed")
    ap.add_argument("--seed", type=int, default=0)
    ap.add_argument("--timesteps", type=int, default=3_000_000)
    ap.add_argument("--eval-every", type=int, default=100_000)
    ap.add_argument("--out", type=Path, default=RESULTS)
    ap.add_argument("--threads", type=int, default=1)
    args = ap.parse_args()
    {"train": train, "final": final, "baselines": baselines}[args.cmd](args)


if __name__ == "__main__":
    main()
