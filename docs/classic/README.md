# Classic Terminal Games: reconstruction notes

The Classic Terminal Games section rebuilds command-line games in Natyalipi.
The list comes from Bryan Lunduke's article
[The best command-line only video games](https://lunduke.locals.com/post/5338589/the-best-command-line-only-video-games),
which picks seven: AsciiPatrol, Cataclysm: Dark Days Ahead, SSHTron, DRL,
Ascii Sector, Dwarf Fortress and the Frotz interpreter. This first batch
covers four of them. The other three are planned below.

## Method: rational reconstruction

Each game is a *rational reconstruction*. We rebuild the rules and the feel
of the original from what is public about it: its own description, its
documentation, the genre it belongs to, and how people describe playing it.
We do not read, port or reuse its code, art, text, level data or music. So:

- **Names, art and text are new.** Every game has an original name, its own
  ASCII sprites and its own writing. The original is credited on the tile, in
  the pause menu's credits ("Reconstructed from ...") and here.
- **Mechanics are rebuilt from scratch** in the engine's usual shape: rules as
  plain functions on a plain state object (so tests can play whole games
  headless), with a thin sketch for keys and drawing.
- **All-ASCII.** Glyphs and box-drawing lines only. No half-block pixels.
- **Each game keeps three lists:** what was *reconstructed* (we are fairly
  sure the original works this way), what was *inferred* (the sources did not
  say, so we chose), and what was *changed* on purpose. These lists are the raw
  material for a later article on rational reconstruction of ASCII games.

The original's license is listed for the record. Since no code or assets are
reused, the reconstruction does not inherit it. Everything here is MIT, like
the rest of Natyalipi.

| Natyalipi game | Reconstructs | Original by | Original's license |
| --- | --- | --- | --- |
| Craterline | [AsciiPatrol](https://github.com/msokalski/ascii-patrol) | msokalski (2017 on), after the arcade moon-buggy genre | GPL-3.0-or-later (per Debian's copyright file) |
| Lightwake | [SSHTron](https://github.com/zachlatta/sshtron) | Zach Latta | MIT |
| Gatecrawl | [DRL](https://drl.chaosforge.org/) (DoomRL) | Kornel Kisielewicz, ChaosForge | GPL-2.0-or-later code, CC BY-SA 4.0 art |
| Saltmark | [Frotz](https://gitlab.com/DavidGriffith/frotz) | Stefan Jokisch (1995), David Griffith and others | GPL-2.0-or-later |

---

<a id="craterline"></a>
## Craterline (after AsciiPatrol)

`examples/sketches/classic/craterline.ts`

**The original.** AsciiPatrol is a terminal take on the arcade moon-buggy
game: a six-wheeled buggy rolls across the moon, jumps craters and rocks,
and shoots forward and upward at once. The Lunduke article notes its color,
parallax backgrounds, animated enemies and sound.

**Reconstructed**
- The buggy scrolls right by itself. The player only sets the speed (slow,
  cruise, fast), and the buggy's place on screen slides forward as it speeds up.
- One fire button sends a shell forward along the ground *and* one straight
  up. Forward shells have a short range, and only one is in flight at a time.
- Craters must be jumped. Small rocks can be jumped or shot; big rocks take two hits.
- Saucers arrive from behind, weave over the buggy and drop bombs. A bomb
  that lands makes a new crater.
- A lettered course from A to Z, with a time bonus at each checkpoint. After
  a crash you restart from the last letter.
- Several parallax layers: stars, a far range and near hills, each scrolling
  slower than the ground.

**Inferred**
- Exact speeds, jump arc, gravity, ranges, scores and the length of a leg
  (220 columns). These are tuned by feel and by the attract-mode autopilot.
  The rule used: a jump at cruise speed must clear a 6-column crater with the
  whole 10-column buggy.
- A crash happens when any of the three wheels is over a crater while
  grounded, or when the body overlaps a rock below a height threshold.
- Bomb craters are only made where they leave room to land and jump again.
  Without that rule, the autopilot found spots no player could pass.

**Changed**
- Three spoked wheels `(|)` instead of six, so the buggy reads at 10 columns.
- No mines, tanks or second (champion) course yet.
- No music. The arcade theme is well known and is not ours to copy.

**Engine:** sketch, banner text, beeps and jingles, PauseMenu. No new engine code.

---

<a id="lightwake"></a>
## Lightwake (after SSHTron)

`examples/sketches/classic/lightwake.ts`

**The original.** SSHTron is a multiplayer light-cycle game played by
connecting to a server over SSH (`ssh sshtron.zachlatta.com`). Its README
gives WASD or vim keys to steer and says not to use the arrows.

**Reconstructed**
- Riders move on a grid and leave a solid wall. Hitting any wall, the
  arena edge included, ends the run.
- Steering with WASD or vim keys (h j k l). Riders cannot reverse.
- A shared arena that riders drop into and out of, like a server people join.

**Inferred**
- **Respawning and scoring.** We did not find the original's scoring rules
  documented. Lightwake uses: a wrecked rider's wall crumbles after 0.7 s, the
  rider respawns after 1.6 s at a spot with a clear run ahead, one point per
  second alive, ten for each rider who hits your wall, and a two-minute match.
- **Bots.** The original fills with real people. Lightwake fills empty seats
  with bots that look ahead 2 to 5 cells, check the room each turn leaves (a
  capped flood fill), wander a little and sometimes cut across the nearest
  rider's path.
- Two turns can be queued, so a fast double tap (a U-turn) works.

**Changed**
- **Local, not networked.** One player against three bots, or two at one
  keyboard (WASD and the arrows) against two bots. Online play over the
  engine's `src/net` (WebRTC with a join code, as in Typecast) is the natural
  next step, and is closer to the original.
- Cells are twice as tall as wide, so riders cross a row in twice the time
  they cross a column. The speed on screen is the same in both directions.
- Box-drawing walls (`─ │ ┌ ┐ └ ┘`) with corners, not plain characters.

**Engine:** sketch, banner, beeps, PauseMenu. No new engine code.

---

<a id="gatecrawl"></a>
## Gatecrawl (after DRL)

`examples/sketches/classic/gatecrawl.ts`

**The original.** DRL (formerly DoomRL) retells a famous first-person
shooter as a turn-based, top-down roguelike. It is faster and more combat
heavy than most roguelikes, leans on ranged combat, has level-ups that grant
traits, and a small inventory where items do not stack. It began in 2002 and
was open-sourced in December 2016.

**Reconstructed**
- Turn-based movement and shooting on a procedurally built floor of rooms and
  corridors, with field of view and remembered map.
- Guns with magazines, separate ammo pools and reloading as an action. The
  shotgun hits hard up close and falls off with range. The rotary gun fires
  bursts of weaker shots. Rockets explode and can hurt you.
- Monsters that shoot back, faster melee monsters, a big boss at the end.
- A trait choice at each level-up (one of three).
- A small inventory: up to four medkits, one armor value, one of each gun.

**Inferred**
- All numbers: hit chances, damage dice, speeds, XP curve, floor count
  (eight), monster mix per floor. These are tuned so a simple bot reaches
  floor 2 or 3, so a careful person should go deeper. First pass, needs
  playtesting.
- Shots resolve instantly but are drawn as tracers that fly along the
  Bresenham line, and input waits until they land. This keeps the feel of
  seeing the shot.
- Turn order uses energy: everyone gains their speed each turn and acts at
  100, so a brute (speed 140) sometimes gets two moves to your one.

**Changed**
- New setting and names (a research base whose gate has breached; husk
  troopers, cinderlings, skull wisps, brutes, carapaces, a gate warden). There
  are no names, sprites, sounds or text from the shooter DRL is based on, or
  from DRL itself.
- Traits are our own seven, with our own names.
- No item identification, no special levels, no challenge modes yet.

**Engine:** `fieldOfView` from `src/light`, sketch, banner, PauseMenu. No new engine code.

---

<a id="saltmark"></a>
## Saltmark (after Frotz)

`src/kits/fiction/`, `examples/sketches/classic/saltmark/`

**The original.** Frotz is not a game. It is an interpreter for the
Z-machine, the virtual machine that 1980s text adventures were compiled to.
It plays those story files in a terminal. What players met through it was a
particular *screen* and a particular *conversation*.

**What we reconstructed is the interpreter's side, not the Z-machine.**
Writing a Z-machine would mean running other people's story files, and the
classic ones are not ours to ship. Instead the engine gets a small fiction kit
that behaves the way the player sees an interpreter behave, plus an
original story to play in it.

**Reconstructed**
- The screen: one inverted status line (room on the left, score and moves on
  the right), a scrolling transcript, a `>` prompt, and `[MORE]` when a reply
  is longer than the screen.
- The parser conversation: verb and noun, prepositions ("put oil in lamp",
  "unlock door with key"), synonyms, abbreviations (`x`, `i`, `l`, `z`, `g`,
  `n s e w ne nw se sw u d`), "it", "all", chained commands ("take key. east"),
  `I don't know the word "..."`, `Which do you mean, ...?`, and terse default
  replies ("Taken.", "Dropped.", "You can't go that way.").
- Meta commands: UNDO, SAVE, RESTORE, RESTART, SCORE, AGAIN, VERBOSE, BRIEF,
  QUIT. A timed threat and an ending with a final score.
- Dark rooms that need a carried light.

**Inferred**
- Exact wording of default replies is our own, written in the classic terse
  style. No lines are copied from any interpreter or story.
- Save and restore keep one slot, in browser storage or memory. This stands
  in for the interpreter's save files.
- Typing and command history (Up and Down) behave like a modern line editor.

**Changed**
- Stories are TypeScript data and hooks, not compiled bytecode.
- The amber-on-black palette is a nod to terminals of the period, not a copy
  of any one interpreter.

**Engine:** new kit `src/kits/fiction` (`FictionWorld`, `FictionScreen`), documented in docs/README.md under kits.

---

## Next batch

| Original | Plan | Notes |
| --- | --- | --- |
| Cataclysm: Dark Days Ahead (CC BY-SA 3.0) | A small survival roguelike: hunger, thirst, crafting from parts, a zombie town | Huge original. Reconstruct a slice (one town, one season). |
| Ascii Sector (license not checked yet) | Space trading and dogfights: a sector map, ports with prices, top-down combat | The article compares it to Elite and TradeWars 2002. |
| Dwarf Fortress (proprietary, free of charge) | A tiny colony sim: dig, stockpile, jobs, a z-level or two | Reconstruct the job system and digging, not the world simulation. |

Also open: networked Lightwake over `src/net`, mines and the second course in
Craterline, and a second Saltmark-sized story to test the fiction kit.
