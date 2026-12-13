# natyalipi-rl

Optional reinforcement-learning package for games built with Natyalipi. It
exposes games as [Gymnasium](https://gymnasium.farama.org/) environments (the
Farama Foundation API that Minigrid, Atari and MuJoCo envs share), so any
Gymnasium-compatible library (Stable-Baselines3, CleanRL, RLlib, TorchRL...)
can train agents on them: test players for new games, difficulty tuning,
playtesting bots.

It lives outside the engine. Nothing in `src/` imports it, the site build never
bundles it, and game developers who only want the engine can ignore the `rl/`
folder entirely.

## Quick start

```bash
npm ci && npm run rl:build             # bundles rl/js into natyalipi_rl/runner.mjs
pip install -e rl                      # gymnasium + numpy
pip install -e "rl[train]"             # + stable-baselines3, torch, matplotlib
pip install -e "rl[track]"             # optional: W&B + TensorBoard live tracking
```

```python
import gymnasium as gym
import natyalipi_rl  # registers the envs

env = gym.make("Natyalipi/Volley-v0")
obs, info = env.reset(seed=0)
obs, reward, terminated, truncated, info = env.step(env.action_space.sample())
```

For training, use the batched vector env (one pipe round trip steps every copy):

```python
from stable_baselines3 import PPO
from natyalipi_rl.vec_env import NatyalipiVecEnv

env = NatyalipiVecEnv("volley", n_envs=16)
PPO("MlpPolicy", env).learn(1_000_000)
```

## Environments

| Env id | Game | Actions | Observation | Reward | Episode ends |
|---|---|---|---|---|---|
| `Natyalipi/Volley-v0` | the engine's two-paddle rally game (`examples/sketches/pong.ts`); agent plays left vs the built-in CPU | `Discrete(3)`: stay, up, down | 8 floats: ball position and velocity, both paddles, serving flag, score gap | +1 per point won, −1 per point lost | first to 7, or 10,000 steps |
| `Natyalipi/Bricksmith-v1` | Bricksmith brick breaker, all 5 levels, 3 lives; the ball launches itself 2.5 s after a serve, as for the in-game CPU | `Discrete(4)`: stay, launch, left, right | 129 floats: paddle, lowest ball, ball count, nearest capsule, lives, level, serving flag, and the 9×13 brick field (hits left / 3, steel −1) | change in the game's own score | last life lost, all levels cleared, or 10,000 steps |
| `Natyalipi/RingwardDrill-v0` | one wave of the Ringward radial defense (`examples/sketches/ringward/drill.ts`), paddle only, core never falls; a director picks the wave's seven difficulty dials | `Discrete(18)`: orbit (hold, ccw, cw) × slide (stay, in, out) × strike | 127 floats: paddle, strike state, foe counts, and the 12 most urgent foes relative to the paddle (angle, distance, inward and sideways speed, mass, hp, flung, ranged) | −1 per point of core bite, +0.1 per foe destroyed | wave cleared, or 3,000 steps (the rest of the wave then counts as bitten) |

The drill's score is the **hold rate**, the share of the wave's bite kept off
the core (0 to 1). Pass `options` to choose the wave director, used by the
adaptive waves research (`examples/research.html`, unpublished for now; open it with `npm run dev`):

```python
env = gym.make("Natyalipi/RingwardDrill-v0", options={"director": "focus"})  # fixed | random | staircase | focus
vec = NatyalipiVecEnv("ringward-drill", n_envs=16, options={"director": "random", "seed": 1})
vec.runner.query()   # the director's current dial levels and episode count
vec = NatyalipiVecEnv("ringward-drill", n_envs=32, options={"battery": "exam"})  # held-out evaluation waves
```

One director is shared by every copy in a runner, so it sees all the agent's
episodes, as a single trainee's coach would. See
[benchmarks/ADAPTIVE.md](benchmarks/ADAPTIVE.md) for the experiment.

`Natyalipi/Bricksmith-v0` is the same game without auto-launch. Policies
trained on it can learn to never launch and stall the episode until the step
limit, so use v1; v0 stays only to reproduce the first benchmark.

Every agent step repeats the action for 4 engine frames at the engine's fixed
60 Hz step (Atari-style action repeat), so a step is 1/15 s of game time.
Observations are normalised to roughly [−1, 1]. Same seed and same actions
replay exactly.

Action `-1` (`natyalipi_rl.AUTOPILOT`) hands that step to the game's own
built-in CPU player, which gives a free scripted baseline.

## How the bridge works

The games are TypeScript and stay the single source of truth. Each game already
keeps its rules in pure functions (`newPong`/`stepPong`,
`newBricksmith`/`stepBricksmith`) that the browser game and the unit tests call.
`rl/js/games.ts` wraps those in a small adapter (reset, tick, observe, score),
and `rl/js/runner.ts` steps N copies in one headless Node process. esbuild
bundles that into a 32 KB `runner.mjs` with only the engine code the games use.

Python talks to the runner over stdin/stdout with a fixed binary layout
(documented at the top of `runner.ts`): one request carries all N actions, one
reply carries all N observations, rewards, done flags and episode stats.
Finished copies reset themselves in Node with the next seed in their sequence.

Why this and not the alternatives:

* **Porting game logic to Python** would double every game and drift. The
  runner reuses the exact code players run.
* **One process per env** (Gymnasium's `AsyncVectorEnv`) pays a round trip per
  env per step. Batching in one process pays it once per step for all copies.
* **Running a browser** (Playwright) would add rendering cost the agent does
  not need.

Measured on a 4-core cloud VM: about 130,000 env steps/s for Volley and 35,000
for Bricksmith with 16 copies of random play, against roughly 11,000 steps/s
for a whole PPO training loop. The simulator is not the bottleneck.

## Replays

Every episode can be saved as a replay: the env id, the seed and one character
per agent step. The games are deterministic, so that is enough to play the
episode back exactly, frame for frame, with the real game graphics. A 2,500-step
Volley match is about 65 KB including the policy's action probabilities and
value estimate per step.

```python
from natyalipi_rl.replay import RecordReplay, record_sb3, save, verify

# A trained Stable-Baselines3 model, with its probabilities and values per step:
rep = record_sb3(model, "Natyalipi/Bricksmith-v1", seed=7, meta={"run": "ppo seed 2"})
assert verify(rep)            # re-runs the actions headlessly and checks the return
save(rep, "bricksmith.json")

# Or record every episode of any Gymnasium loop:
env = RecordReplay(gym.make("Natyalipi/Volley-v0"), "replays/")
```

Open a replay in the **replay viewer** (`examples/replay.html`, on the site as
[agent replays](https://arnurb.github.io/Natyalipi/examples/replay.html)):
drop the file on the page, or link to it with `?src=<url>`. It plays the
episode at 0.25× to 16×, steps one agent step at a time, scrubs a timeline of
return, value estimate and rewards, shows the action probabilities and the
exact observation the agent saw, checks that the replay reproduces, and records
the game canvas to a WebM video. `&step=N&autoplay=1&clean=1` opens a game-only
view at a given moment, for slides and papers.

Exact playback across machines needs bit-identical physics. `Math.sin` and
friends may differ by an ulp between JavaScript engines (Node and Chrome do),
and a rally amplifies that within seconds, so game rules use the engine's
deterministic `dsin`, `dcos`, `datan2` and `dhypot` (`src/core/dmath.ts`).

## Experiment tracking (W&B and TensorBoard)

Training scripts can stream their numbers live to
[Weights & Biases](https://wandb.ai) (W&B), to [TensorBoard](https://www.tensorflow.org/tensorboard),
or to both. Both are optional installs and off by default: without the flags
nothing changes and nothing is sent anywhere. The Natyalipi site has no
sign-in and never sees these numbers; finished results are still published
as static pages (the research page and replays).

| | W&B | TensorBoard |
|---|---|---|
| Where it runs | wandb.ai (hosted) | your machine |
| Live view from anywhere | yes, a link per run | only where the files are |
| Account | free W&B account | none |
| Sharing | public projects and reports | share the event files |

### Install

```bash
pip install -e "rl[train,wandb]"         # Weights & Biases
pip install -e "rl[train,tensorboard]"   # TensorBoard
pip install -e "rl[train,track]"         # both
```

### Use

```bash
python rl/benchmarks/train_ppo.py --game volley --seed 0 --wandb --tensorboard
```

Every run logs the same metrics to both tools, with environment timesteps as
the x axis:

* `eval/*`: return, score and episode length on the held-out eval seeds (the same numbers as the CSV)
* `rollout/*`: training episode return and length
* `train/*`: PPO losses, entropy, KL, clip fraction, explained variance
* `time/*`: steps per second and wall time

The run's config (game, seed, PPO settings, git commit) is saved with it, and
the final eval, speed and library versions go in the run summary.

| Flag | Meaning |
|---|---|
| `--wandb` | stream to W&B |
| `--wandb-project NAME` | project (default `$WANDB_PROJECT`, else `natyalipi-rl`) |
| `--wandb-entity NAME` | your user name or a team (default `$WANDB_ENTITY`, else your default entity) |
| `--wandb-group NAME` | group runs, e.g. all seeds of one experiment (default `<game>-ppo`) |
| `--wandb-tags a,b` | tags to filter runs by |
| `--wandb-offline` | write to disk only, upload later with `wandb sync` |
| `--wandb-save-model` | upload the trained model `.zip` as a W&B artifact |
| `--tensorboard` | write TensorBoard event files |
| `--run-name NAME` | run name in both tools (default `<game>-ppo-seed<seed>`) |
| `--track-dir DIR` | local folder for tracking files (default `rl/runs/`, gitignored) |

### Link a W&B account

1. Sign up at [wandb.ai](https://wandb.ai/site). The free plan covers personal
   projects, and W&B has a free academic plan for research.
2. Log in once on each machine you train on:

   ```bash
   wandb login        # opens wandb.ai/authorize; paste the API key it shows
   ```

   This stores the key in `~/.netrc`, outside the repository. On a server or
   in CI, set the `WANDB_API_KEY` environment variable instead (from a secret
   store, never a file in the repo). Keys can be made and revoked under
   *User settings → API keys* on wandb.ai.
3. Run with `--wandb`. The script prints the run's link; the page updates
   live while training runs, and you can open it from any device.
4. To train as a team, create a team on wandb.ai and pass
   `--wandb-entity <team>` (or set `WANDB_ENTITY`).

Projects are private by default. To share results, make the project public
under its settings, or write a W&B *Report* (charts plus text, good for a paper
supplement) and share its link. Never commit an API key: `.netrc` and
environment variables keep it out of git, and `rl/runs/` and `wandb/` are
gitignored.

No network, or a cluster without internet? Use `--wandb-offline` and later
`wandb sync rl/runs/wandb/offline-run-*` from a machine that has it.
`WANDB_MODE=disabled` turns W&B off without editing a command.

### View in TensorBoard

```bash
tensorboard --logdir rl/runs/tb     # then open http://localhost:6006
```

Each run is a subfolder named after the run, so several seeds or games show as
separate curves. TensorBoard refreshes while training writes, so leave it open
during a run. To look from another computer, copy `rl/runs/tb/` over, or use
`ssh -L 6006:localhost:6006 <host>` to reach a remote training machine.

### Track your own scripts

`natyalipi_rl.tracking` is the same helper the benchmark uses:

```python
import argparse
from stable_baselines3 import PPO
from natyalipi_rl.tracking import Tracker, add_tracking_args
from natyalipi_rl.vec_env import NatyalipiVecEnv

ap = argparse.ArgumentParser()
add_tracking_args(ap)                    # --wandb, --tensorboard, ...
args = ap.parse_args()

tracker = Tracker.from_args(args, name="my-run", group="my-experiment", config={"lr": 2.5e-4})
model = PPO("MlpPolicy", NatyalipiVecEnv("volley", n_envs=16))
tracker.attach(model)                    # SB3's own stats go to W&B / TensorBoard
model.learn(1_000_000)
tracker.log({"eval/win_rate": 0.97}, step=model.num_timesteps)
tracker.summary({"final_win_rate": 0.97})
tracker.finish()
```

Inside an SB3 callback, `self.logger.record("eval/x", v)` followed by
`self.logger.dump(self.num_timesteps)` reaches both tools too. Every method
is a no-op when no backend is on, so scripts need no `if` around it.

## Adding a game

1. Keep the game's rules in pure functions on a plain state object (the engine
   convention already).
2. Add an adapter to `rl/js/games.ts`: action list, observation layout and
   names, reward, and `done()`. Add it to `GAMES`.
3. Register an env id in `natyalipi_rl/__init__.py`.
4. Use `dsin`/`dcos`/`datan2`/`dhypot` instead of `Math` trig in the rules, so replays play back the same everywhere.
5. Export a view function that draws a state (like `pongView` or `bricksmithView`) and add it to the replay viewer.
6. `tests/rl.test.ts` and `rl/tests` pick it up automatically.

## Benchmarks

`benchmarks/train_ppo.py` trains PPO (Stable-Baselines3) on a game with a fixed
seed, evaluating every 100k steps on held-out game seeds, and
`benchmarks/plot.py` draws the curves. Results and how to reproduce them are in
[`benchmarks/REPORT.md`](benchmarks/REPORT.md). Add `--wandb` and/or
`--tensorboard` to watch a run live (see [Experiment tracking](#experiment-tracking-wb-and-tensorboard)).

## Tests

```bash
npx vitest run tests/rl.test.ts        # adapters: layout, determinism, CPU sanity
python -m pytest rl/tests              # Gymnasium env checker, seeding, batching, SB3 VecEnv, replays, tracking
npx vitest run tests/replay.test.ts    # viewer playback, and that shipped sample replays reproduce in JS
```
