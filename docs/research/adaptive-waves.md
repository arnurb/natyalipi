# Adaptive waves

**Preliminary and unpublished.** This page is left out of the public site until the results are ready to publish (build with `VITE_RESEARCH=1` to include it).

**Can a wave director that tunes each wave's size, spread, speed and mix make a player of Ringward improve faster than random waves?** This project builds the parts to ask that question with reinforcement-learning players first, and with people next: a parameterised wave generator, four wave directors, a Gymnasium environment, and a controlled experiment. You can also play the drill yourself, with any of the directors coaching you.

The idea comes from [ProcDefense](#references) (Thorne, Nelakkutti, Reinhart and Jhala, 2017), a radial defense game built as a platform for procedural player skill training: a paddle orbits a core, projectiles come in, and a training subsystem adjusts difficulty parameters through a modular interface, with the aim of improving the player's skill rather than only matching it. Ringward, an original Natyalipi game, has the same core shape (a paddle arc on an orbit around a core under attack from every side), so it makes a natural test bed. The game, the generator, the directors and the experiment here are our own.

## Try the drill

{{drill}}

Orbit with Left/Right, slide in and out with Up/Down (or point with the mouse), and strike with Space or a click. A drill is one wave, paddle only, against a core that never falls: every bite is counted instead. After each wave the director sees your **hold rate**, the share of the wave's bite you kept off the core, and picks the next wave's dials. The bottom row of the game and the bars beside it show the dials of the current wave; the dial the focus director is probing is lit. Switch the player to **trained PPO agent** to watch a focus-trained player (seed 1, 3M steps) run the same drill, or to the campaign's **built-in CPU pilot**.

## Question

Ringward's campaign has ten hand-made waves. A player who wants to get better at it can replay them, but most of that time goes to waves that are too easy or too hard to teach anything. ProcDefense frames the alternative: let a system watch performance and set the parameters of the next challenge, with the goal of faster skill growth, even at the cost of more frustration than an enjoyment-driven difficulty system would allow.

We ask, for an RL player trained with a fixed budget of play:

1. Does an **adaptive** director reach a target level of skill in fewer steps than a director that draws **random** waves?
2. Is adapting **per dial** (targeting the weakest skill) better than adapting **one overall difficulty**?
3. How do both compare with simply practising at the target all along?

RL players are a stand-in with known limits (see [limitations](#limitations-and-next-steps)): they are cheap, repeatable and tireless, so they let us debug the directors and the measures before a study with people.

## The drill and the wave generator

A wave is generated from seven **dials**, each a level from 0 (easy) to 1 (hard). Levels map linearly to concrete properties:

{{table:dials}}

Spread sets both the number of entry fronts (1 to 4, evenly spaced around a random bearing) and how wide each one is. Foe kinds are dealt by largest remainder so the shares are exact, then shuffled; the time between spawns is jittered ±40%. Brutes are heavy and take five hits; splitters break into two mites; darts are fast; spitters stop at range and lob spit that has to be batted back. A seed fixes the layout, so a level vector plus a seed is a reproducible wave. Code: `examples/sketches/ringward/drill.ts`.

The game rules are the campaign's own (`rules.ts`), with towers off and a speed factor per foe. They now use the engine's deterministic trigonometry, so a drill replays bit for bit in Node and in any browser.

## Directors

Every director gets the hold rate of each finished wave and chooses the next wave's dials. A wave is **held** at a hold rate of 0.8 or more and **slipped** below 0.6.

* **fixed**: every wave at the target level (all dials 0.6). Plain practice at the goal.
* **random**: every dial drawn uniformly from 0 to 1 for each wave. The baseline.
* **staircase**: one overall difficulty for all dials, starting at 0. Up 0.05 after a held wave, down 0.05 after a slip. This is classic dynamic difficulty adjustment.
* **focus**: a level per dial, all starting at 0. Each wave plays every dial at its level except one, the focus, which is probed a step (0.1) higher. A held probe raises that dial; a slip lowers it and marks it weak. The focus is usually the weakest dial (lowest level, weak marks counting against it), and 30% of the time any dial, so a dial already at the top is re-checked and eased if it slips.

Focus is the closest to ProcDefense's proposal: it adjusts dials individually, attributes a result to the dial it changed, and keeps returning to the skill that is lagging.

## RL players

* Environment `Natyalipi/RingwardDrill-v0` (`rl/js/games.ts`), one wave per episode, 4 engine frames per action at 60 Hz.
* Actions: 18, every combination of orbit (hold, counter-clockwise, clockwise), slide (stay, in, out) and strike.
* Observation: 127 numbers. The paddle's radius, angle and strike state, how many foes are alive and queued, and the 12 most urgent foes, each relative to the paddle: angle (sine and cosine), distance, inward and sideways speed, mass, hit points, whether it is flung, and whether it is a spitter.
* Reward: −1 per point of core bite, +0.1 per foe destroyed. A wave still running after 3,000 steps (200 s) ends, and whatever is left counts as bitten.
* Learner: Stable-Baselines3 PPO with the same settings as the engine's other baselines (64×64 MLP, 16 environments, 128-step rollouts), reward normalisation on.

The director lives inside the environment runner and is shared by all 16 copies, so it sees every episode the player plays, the way one coach watches one trainee.

## Protocol

Four directors × 10 seeds, 3 million steps each (7,000 to 8,000 waves per run). Every 100k steps the current greedy policy is measured on fixed held-out batteries that never depend on the director:

* **exam**: 32 waves at the target level, from held-out seeds.
* **probes**: 28 waves, 4 per dial, each with that dial at 1.0 and the rest at 0.25, to profile skill per dial.

The final models are then measured on 256 exam waves, 224 probe waves and 256 **hard exam** waves (every dial at 1.0, well beyond the target) from another held-out seed range, along with two reference players: the campaign's built-in CPU pilot and random actions. Seeds are the unit of replication; differences against the random baseline are tested with an exact two-sided permutation test over the 10 + 10 seeds.

## Results

In short: **yes, with a caveat about how much.** The per-dial adaptive director (focus) makes the RL players improve faster than random waves, by a modest margin on the target and a large one beyond it. A one-knob adaptive staircase is the slowest to the target of all four, yet it ends up as skilled as focus on the hardest waves.

{{chart:curves}}

Every director's players pass the built-in CPU pilot and approach a perfect hold on the exam by about 1.5M steps, so the target is learnable under all four curricula and the differences are in **speed**. Focus starts slowest, because it begins at the easiest waves, then overtakes everything between 0.6M and 0.8M steps as its dials climb past the target. Fixed practice at the target is strong throughout. Random waves trail fixed and focus until 1M steps. Staircase spends its first million steps on easy waves and takes longest.

{{chart:reach}}

{{chart:final}}

The hard exam is where the directors separate. Players coached by an adaptive director, which keeps raising the dials once the target is held, hold 0.59 (focus) and 0.65 (staircase) of a full-difficulty wave's bite; players trained on random or fixed waves hold 0.35 and 0.39. Random waves do visit hard settings, but rarely with every dial high at once.

{{table:results}}

{{table:tests}}

{{chart:probes}}

{{chart:profile}}

Probes, where one dial is at its hardest and the rest easy, are nearly solved by every final player, except **tempo** (foes arriving 0.25 s apart): focus holds 0.97 of it, random 0.93, staircase 0.89 and fixed 0.87. Over training, focus has the best probe curve (mean 0.919 vs 0.907 for random, p = 0.03).

{{chart:curriculum}}

Focus raises its dials one at a time and holds most of them near the top by the end; staircase moves all seven together and oscillates around the level where the player holds about 80% of the bite.

## Findings

1. **Adaptive per-dial generation speeds up skill growth over random waves, modestly.** Focus has a higher mean exam hold over training (0.832 vs 0.813, p = 0.02), reaches a 0.9 exam hold sooner (by 0.18M steps on average, p = 0.05; the 0.8 threshold shows the same direction but is not significant, p = 0.35) and finishes with a slightly better exam score (0.989 vs 0.975, p < 0.001).
2. **Adaptive directors build skill beyond the target.** On full-difficulty waves, focus players hold 0.59 vs 0.35 for random (p < 0.001), and staircase players 0.65. A director that tracks performance keeps the trainee at the edge of their ability, so training does not stop at the level that was asked for.
3. **Adapting one knob is slow to the goal.** Staircase is the slowest of the four to the target (1.60M steps to a 0.8 exam hold vs 0.96M for random, p < 0.001), because a single difficulty level for all dials climbs at the pace of the hardest one. Adjusting dials separately, as ProcDefense's modular interface allows, avoids that.
4. **Practising the goal directly is a strong baseline when the goal is learnable.** Fixed has the best mean exam hold over training (0.851), but it is narrow: worst on the tempo probe and no better than random on the hard exam. Directors should be compared against it as well as against random.

These are results for one learner (PPO with a small MLP), one game and one target level; read them as evidence that the wave dials and directors matter and are measurable, not as a claim about people.

## Limitations and next steps

* **RL players are not people.** PPO does not get bored or frustrated, forgets differently, and learns from thousands of waves where a person plays dozens. A director that helps PPO may not help people, and the reverse. The drill above is ready for a human study: the same directors, the same hold rate, the same exam.
* **The exam is one target.** The target level (every dial at 0.6) is a choice. Harder targets, or targets that stress one dial, may rank the directors differently.
* **Ten seeds per director** detect moderate effects; the focus-vs-random speed gap is near the edge of what they resolve (p from 0.02 to 0.35 depending on the measure).
* **The target saturates.** Every curriculum gets the exam close to perfect by 1.5M steps, so the target measures speed, not final skill; the hard exam does that.
* **Directors are simple rules.** The focus director's thresholds, step and exploration rate were set once, not tuned. Learned directors (bandits over dials, or a teacher trained on learning progress) are natural next candidates, as are directors that use the richer game state ProcDefense's interface reports (positions, speeds and durability of every threat) to remediate specific mistakes.

Next: a human study using the drill (logged anonymously, with consent), a harder exam, and learned directors.

## Reproduce

```bash
npm ci && npm run rl:build
pip install -e "rl[train]"
python rl/benchmarks/adaptive_waves.py baselines
for s in 0 1 2 3 4 5 6 7 8 9; do for d in fixed random staircase focus; do
  python rl/benchmarks/adaptive_waves.py train --director $d --seed $s --timesteps 3000000
done; done
python rl/benchmarks/adaptive_waves.py final
python rl/benchmarks/adaptive_summary.py   # writes docs/research/adaptive-waves.json for this page
python rl/benchmarks/export_policy.py rl/benchmarks/results/adaptive/focus/seed1.zip docs/research/agents/focus.json
```

Details and per-run logs: `rl/benchmarks/ADAPTIVE.md` and `rl/benchmarks/results/adaptive/`.

## References

* B. R. Thorne, H. Nelakkutti, J. Reinhart and A. Jhala. "ProcDefense: A Game Framework for Procedural Player Skill Training." AIIDE 2017 Workshop on Experimental AI in Games (EXAG), AAAI Technical Report WS-17-19, pp. 132–134, 2017.
* G. N. Yannakakis and J. Togelius. "Experience-Driven Procedural Content Generation." IEEE Transactions on Affective Computing 2(3), 147–161, 2011.
* R. Hunicke. "The Case for Dynamic Difficulty Adjustment in Games." ACM SIGCHI International Conference on Advances in Computer Entertainment Technology (ACE), 2005.
* Y. Bengio, J. Louradour, R. Collobert and J. Weston. "Curriculum Learning." ICML 2009.
* R. Portelas, C. Colas, L. Weng, K. Hofmann and P.-Y. Oudeyer. "Automatic Curriculum Learning for Deep RL: A Short Survey." IJCAI 2020.
* J. Schulman, F. Wolski, P. Dhariwal, A. Radford and O. Klimov. "Proximal Policy Optimization Algorithms." arXiv:1707.06347, 2017.
