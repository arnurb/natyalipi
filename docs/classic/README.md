# Classic Terminal Games: reconstruction notes

The Classic Terminal Games section rebuilds command-line games in Natyalipi.
The list comes from Bryan Lunduke's article
[The best command-line only video games](https://lunduke.locals.com/post/5338589/the-best-command-line-only-video-games),
which picks seven: AsciiPatrol, Cataclysm: Dark Days Ahead, SSHTron, DRL,
Ascii Sector, Dwarf Fortress and the Frotz interpreter. All seven are here:
the first batch rebuilt four, the second batch the last three. Hollowmere goes past the list, to
a Czech text adventure from 1989.

## Method: rational reconstruction

Each game is a *rational reconstruction* <citation-chip ref="montfort-2012">[10 PRINT, 2012]</citation-chip>. We rebuild the rules and the feel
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
  <citation-chip ref="johnson-2017-ascii">[Johnson, 2015/2017]</citation-chip> <citation-chip ref="kyzrati-2014-art">[Grid Sage, 2014 (Art)]</citation-chip>
- **Each game keeps three lists:** what was *reconstructed* (we are fairly
  sure the original works this way), what was *inferred* (the sources did not
  say, so we chose), and what was *changed* on purpose. These lists are the raw
  material for a later article on rational reconstruction of ASCII games.
- **The genre is not evidence.** A rule known only from the wider genre, such
  as other moon-buggy or light-cycle games, is listed as inferred. All eight
  lists were checked against sources this way in December 2026.

The original's license is listed for the record. Since no code or assets are
reused, the reconstruction does not inherit it. Everything here is MIT, like
the rest of Natyalipi.

The games were renamed in December 2026 (Craterline, Lightwake, Gatecrawl,
Saltmark, Farhaul and Deepholt became Sea of Rains, Trace, Floor Eight,
Fresnel, Manifest and Delve). Their ids, file names and links are unchanged.

| Natyalipi game | Reconstructs | Original by | Original's license |
| --- | --- | --- | --- |
| Sea of Rains | [AsciiPatrol](https://ascii-patrol.com/) | msokalski (2016 on), after the arcade moon-buggy genre | GPL-3.0-or-later (per Debian's copyright file) |
| Trace | [SSHTron](https://github.com/zachlatta/sshtron) | Zach Latta | MIT |
| Floor Eight | [DRL](https://drl.chaosforge.org/) (DoomRL) | Kornel Kisielewicz, ChaosForge | GPL-2.0-or-later code, CC BY-SA 4.0 art |
| Fresnel | [Frotz](https://gitlab.com/DavidGriffith/frotz) | Stefan Jokisch (1995), David Griffith and others | GPL-2.0-or-later |
| Ashfall | [Cataclysm: Dark Days Ahead](https://cataclysmdda.org/) | Whales (2010), then the CleverRaven community | CC BY-SA 3.0 |
| Manifest | [Ascii Sector](https://www.asciisector.net/) | Christian Knudsen (2007 on) | Freeware, closed source |
| Delve | [Dwarf Fortress](http://www.bay12games.com/dwarves/) | Tarn and Zach Adams, Bay 12 Games (2006 on) | Proprietary; the classic version is free of charge |
| Hollowmere | [Belegost](https://worldofspectrum.org/software?id=0006003) (beyond Lunduke's list) | Miroslav Fídler, František Fuka, Tomáš Rylek (Golden Triangle), Cybexlab, 1989 | Public domain per World of Spectrum; freeware per the Lysator Tolkien games list |

---

<a id="craterline"></a>
## Sea of Rains (after AsciiPatrol)

`examples/sketches/classic/craterline.ts`

**The original.** AsciiPatrol is a terminal take on the arcade moon-buggy
game: a six-wheeled buggy rolls across the moon, jumps craters and rocks,
and shoots forward and upward at once. The Lunduke article notes its color,
parallax backgrounds, animated enemies and sound.

**Reconstructed**
- The player speeds the buggy up and slows it down.
- Several parallax layers: stars, a far range and near hills, each scrolling
  slower than the ground.

**Inferred**
- The buggy scrolls right by itself at one of three speeds (slow, cruise,
  fast), and its place on screen slides forward as it speeds up.
- One fire button sends a shell forward along the ground *and* one straight
  up. Forward shells have a short range, and only one is in flight at a time.
- Craters must be jumped. Small rocks can be jumped or shot; big rocks take two hits.
- Saucers arrive from behind, weave over the buggy and drop bombs. A bomb
  that lands makes a new crater.
- A lettered course from A to Z. After a crash you restart from the last letter.
- Exact speeds, jump arc, gravity, ranges, scores and the length of a leg
  (220 columns). These are tuned by feel and by the attract-mode autopilot.
  The rule used: a jump at cruise speed must clear a 6-column crater with the
  whole 10-column buggy.
- A crash happens when any of the three wheels is over a crater while
  grounded, or when the body overlaps a rock below a height threshold.
- Bomb craters are only made where they leave room to land and jump again.
  Without that rule, some jumps need timing too exact for a person.

**Changed**
- Three spoked wheels `(|)` instead of six, so the buggy reads at 10 columns.
- A time bonus at every letter. The arcade game pays one at every fifth.
- No mines, tanks, second (champion) course, crouching or level menu yet.
- No music. The arcade theme is well known and is not ours to copy.

**Engine:** sketch, banner text, beeps and jingles, PauseMenu. No new engine code.

---

<a id="lightwake"></a>
## Trace (after SSHTron)

`examples/sketches/classic/lightwake.ts`

**The original.** SSHTron is a multiplayer light-cycle game played by
connecting to a server over SSH (`ssh sshtron.zachlatta.com`)
<citation-chip ref="arnold-1980-curses">[curses, 1980]</citation-chip> <citation-chip ref="nethack4-2013-term">[NetHack 4, 2013]</citation-chip>. Its README
gives WASD or vim keys to steer and says not to use the arrows.

**Reconstructed**
- Steering with WASD or vim keys (h j k l).
- A shared arena that riders drop into and out of, like a server people join.

**Inferred**
- Riders move on a grid and leave a solid wall. Hitting any wall, the
  arena edge included, ends the run.
- Riders cannot reverse.
- **Respawning and scoring.** We did not find the original's scoring rules
  documented. Trace uses: a wrecked rider's wall crumbles after 0.7 s, the
  rider respawns after 1.6 s at a spot with a clear run ahead, one point per
  second alive, ten for each rider who hits your wall, and a two-minute match.
- **Bots.** The original fills with real people. Trace fills empty seats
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
## Floor Eight (after DRL)

`examples/sketches/classic/gatecrawl.ts`

**The original.** DRL (formerly DoomRL) retells a famous first-person
shooter as a turn-based, top-down roguelike
<citation-chip ref="toy-arnold-1980-rogue">[Rogue, 1980]</citation-chip> <citation-chip ref="craddock-2016-rogue">[Rogue / Craddock, 2016]</citation-chip> <citation-chip ref="roguelike-review-1999">[Roguelike Review, 1999]</citation-chip>. It is faster and more combat
heavy than most roguelikes, leans on ranged combat, has level-ups that grant
traits, and a small inventory where items do not stack. It began in 2002 and
was open-sourced in December 2016.

**Reconstructed**
- Turn-based movement and shooting on a procedurally built floor of rooms and
  corridors, with field of view.
- Guns with magazines, separate ammo pools and reloading as an action. The
  shotgun hits hard up close and falls off with range. The rotary gun fires
  bursts of weaker shots. Rockets explode and can hurt you.
- Monsters that shoot back, faster melee monsters, a big boss at the end.
- A trait choice at each level-up.
- A small inventory where items do not stack.

**Inferred**
- The map you have seen stays on screen.
- The trait choice is one of three.
- All numbers: hit chances, damage dice, speeds, XP curve, floor count
  (eight), monster mix per floor. Over 1,000 games the attract-mode bot
  usually dies on floors 6 to 8 and wins about 1 in 70, so a careful person
  should do better. First pass, needs playtesting.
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
- Fixed limits on what you carry: up to four medkits, one armor value, one of
  each gun.
- Traits are our own seven, with our own names.
- No item identification, no special levels, no challenge modes yet.

**Engine:** `fieldOfView` from `src/light`, sketch, banner, PauseMenu. No new engine code.

---

<a id="saltmark"></a>
## Fresnel (after Frotz)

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
  is longer than the screen. Arnav compared the status line with the
  original by eye (December 2026), and it matches.
- The parser conversation: verb and noun, prepositions ("put oil in lamp",
  "unlock door with key"), synonyms, abbreviations (`x`, `i`, `l`, `z`, `g`,
  `n s e w ne nw se sw u d`), "it", "all", chained commands ("take key. east"),
  `I don't know the word "..."`, `Which do you mean, ...?`, and terse default
  replies ("Taken.", "Dropped.", "You can't go that way.").
- Meta commands: UNDO, SAVE, RESTORE, RESTART, SCORE, AGAIN, VERBOSE, BRIEF,
  QUIT. A timed threat and an ending with a final score.

**Inferred**
- Dark rooms that need a carried light. This is a habit of text adventures,
  not of Frotz itself.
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

<a id="ashfall"></a>
## Ashfall (after Cataclysm: Dark Days Ahead)

`examples/sketches/classic/ashfall.ts`

**The original.** Cataclysm: DDA is an open-ended survival roguelike in a
world after a zombie apocalypse <citation-chip ref="johnson-2017-ascii">[Johnson, 2015/2017]</citation-chip>, with a vast item and crafting system, body
part injuries, needs, vehicles and seasons. Its content is CC BY-SA 3.0.

**What we reconstructed is a slice.** The original is far too large to
rebuild whole, so Ashfall keeps the core loop in one small town over three
nights: scavenge, craft, fortify, survive.

Sources: Wikipedia; RogueBasin; the Cataclysm: DDA wiki on turns, stealth and
broken limbs; NamuWiki; TV Tropes; a 2014 beginner's guide on the garthright
blog. The original changes often, so its versions differ.

**Reconstructed**
- Turn-based movement on a grid, with time passing per turn, day and night,
  and a shorter view radius at night.
- Hunger and thirst that rise with time and hurt when ignored.
- Injuries land on a body part, each with its own health. A broken leg slows
  walking. Bandages heal a part.
- Searching furniture (dressers, fridges, cupboards) for food, water and parts.
- Crafting from parts with a recipe list, including nail boards and spears,
  and boarding up doors and windows with planks and nails.
- Zombies that see or hear you, and bash through doors and windows.
- Melee with wielded weapons; bumping attacks.

**Inferred**
- Every number: need rates, zombie hit points, the 55% zombie hit chance,
  barricade strength, the time and hammer it takes to pull one down, and how many
  arrive each dusk. We tuned them so a careful
  player lives through three nights and a careless one does not.
- The exact recipes, such as a bandage from two rags or a torch from a stick
  and a rag.
- Each piece of furniture is searched once.
- Zombies wander when they have not noticed you.

**Changed**
- A fixed goal: survive until the morning of day 4. The original has no win.
- A turn is five minutes. In the original it is seconds.
- More zombies come every dusk. In the original each area holds a limited number.
- A broken arm halves your blows. In the original it rules out two-handed weapons.
- A bandage also mends a broken limb. The original asks for a splint and days of rest.
- Zombies do not track you by smell, as some of the original's do.
- Three zombie kinds (shambler, runner, brute from day 2) stand in for the
  original's long list.
- One town, one season, no vehicles, no skills, no mutations, no z-levels.
- Bumping a tree gives a stick, so a torch is always reachable. In the original
  you smash young trees for them.
- All item names, furniture and town layout are new.

---

<a id="farhaul"></a>
## Manifest (after Ascii Sector)

`examples/sketches/classic/farhaul.ts`

**The original.** Ascii Sector is a space trading and combat game in ASCII
<citation-chip ref="kyzrati-2014-fonts">[Grid Sage, 2014 (Fonts)]</citation-chip>,
in the line of Elite, Privateer and TradeWars 2002. You fly between sectors,
trade, take missions and fight in real time; it also has turn-based combat on
foot. It is freeware and closed source.

Sources: the game's own manual; RogueBasin; LinuxLinks; the developer's update
posts on Space Sim Central.

**Reconstructed**
- A map of sectors joined by jump points; jumping takes jump fuel.
- Stations of different kinds (farms and mines among them), with a commodity
  exchange where you buy goods to sell elsewhere.
- Upgrades for guns, shields, armor and hold, and delivery contracts.
- Real-time space combat, turning left and right, with lasers and with shields
  that recharge. Pirates attack; destroyed ships can drop cargo to scoop up.

**Inferred**
- Prices lean on what a station makes and what it needs. The manual says to buy
  in one place and sell in another, but not how prices are set.
- Price formulas, their random swing on each visit, pirate odds per sector,
  upgrade costs and every combat number.
- Ships drift when you stop thrusting. No source describes the original's flight
  this closely.
- Eight headings with turn repeat when a key is held, since a terminal
  cannot steer smoothly. A row counts as two columns so speed looks the same
  in every direction.

**Changed**
- A goal: pay off the 20,000 credit loan on the ship.
- A ship out of fuel in an empty sector can call a tow to the nearest station,
  for a fee. This is our own rule, so that a run never ends stuck.
- Docking opens menus. In the original you walk around the base.
- Any ship can scoop cargo. The original sells the scoop as equipment.
- No ground combat or boarding, no guilds, factions or quests, no
  persistent galaxy. Sector and station names are new.
- An attract-mode autopilot fights pirates for the landing tile.

---

<a id="deepholt"></a>
## Delve (after Dwarf Fortress)

`examples/sketches/classic/deepholt.ts`

**The original.** Dwarf Fortress is a colony simulation in a generated world
<citation-chip ref="adams-2021-df">[Dwarf Fortress, 2021]</citation-chip>.
You never steer a dwarf: you designate digging, build workshops and set up
stockpiles and orders, and the dwarves take the work themselves, with their
own needs and moods. The classic version is free of charge; the source is not
public.

**What we reconstructed is the job system and digging,** not the world
simulation, history or personalities.

Sources: the Dwarf Fortress wiki (quickstart guide, stone industry, wealth);
the game's bug tracker; Wikipedia; PC Gamer's beginner's guide. The original
changes between versions; these mostly describe the ones from 2012 to 2022.

**Reconstructed**
- Indirect control. Mark rectangles to dig or to fell trees, and lay out farm
  plots; dwarves take the jobs themselves.
- Digging rock yields stone only some of the time.
- Workshops of 3x3 on open floor, each with its own orders queue: carpenter
  (beds, barrels), mason (blocks), smelter (ore and fuel to bars), still
  (crops to drink).
- Needs: dwarves stop work to eat and drink. When the drink runs out they need
  water, or they die of thirst.
- Wealth from made goods brings migrants, and bigger attacks.
- Real time with pause.

**Inferred**
- All numbers: job times, growth time, need rates, the raid's size, the
  wealth values and what a workshop costs.
- Dwarves pick the nearest open job, and die of hunger if the food runs out.
- A breadth-first path search per job, limited in range, stands in for the
  original's pathing.

**Changed**
- One map level instead of z-levels; the hill is the top six rows and the
  rock is below.
- Ore veins always yield ore. In the original this has varied by version.
- The mason also makes stone crafts, which have their own workshop in the
  original. The smelter burns logs, not charcoal or coke.
- Farms plant a crop and harvest two. The original has separate seeds, which
  come back when a crop is eaten or brewed.
- One wave of migrants and one raid, each on a set day.
- No stockpile zones: goods go straight into one shared stock.
- No moods, skills, nobles, military squads or world history. In a raid every
  dwarf who can reach the raiders drops their job and fights; the rest carry on.
  Bars in the stock count as forged picks. Raiders come from the east edge, or
  from the nearest spot with a way to the dwarves if that is cut off.
- Dwarf names are new and drawn from a small fixed list.

---

<a id="hollowmere"></a>
## Hollowmere (after Belegost)

`examples/sketches/classic/hollowmere.ts`

**The original.** Belegost is a 1989 Czech text adventure (a *textovka*)
for the ZX Spectrum 128K, by the Golden Triangle group: Miroslav Fídler,
František Fuka (who also wrote its AY music) and Tomáš Rylek, published under
the Cybexlab label. It was later ported to the Atari ST, DOS, Psion,
NeXTSTEP, Mac OS X and iPhone. It is the first game here from beyond
Lunduke's list, picked from our research on text games written for
non-English keyboards; Czechoslovak textovky are the best documented case
(Švelch, *Game Studies* 13(2), 2013).

**License.** World of Spectrum lists it as "Free (Public Domain)", and the
English Wikipedia cites that. The Lysator Tolkien games list calls it
freeware. We record both. It does not matter for the code, since nothing is
reused, but it matters for the setting: Belegost is set in Tolkien's world (a
dwarf city taken by orcs, a gem called Alqualamír). Those names and that
world are not the game authors' to give away, so Hollowmere has its own
world, story, puzzles and text.

Sources: World of Spectrum entry; Lysator's Tolkien games list; Wikipedia
(en, cs); the Herní Archeolog reviews "Hra 300: Belegost (1989)" and "Hra
525: Belegost (1991)"; RingoHrani.cz; zx-spectrum.cz. We did not play the original for this build; everything
below is from those descriptions.

**Reconstructed**
- No parser. A row of icons for the verbs (go, take, drop, use, examine,
  help), moved with a cursor, and pop-up menus listing only what makes sense
  in the current room. USE takes two picks: the thing, then what to use it on.
- Ways out named by where they lead ("to the orchard", "up the scree slope"),
  not compass points.
- A pack limit of five things, with useless objects mixed in among the useful
  ones, so carrying is a real decision.
- Help answers with a short rhyme for the current room.
- Two parts: outdoors first, gathering things and finding the way in; then
  inside the mountain, where the door shuts behind you and there is no going
  back.
- Puzzles solved with the right item rather than with stats: a creature you
  help pays you back, something is burned, and the way out is a ride along an
  underground route.
- Timed pressure that can make the game unwinnable if you act late, and dead
  ends you walk into yourself (eating the food that was meant for someone else).
- Save and restore.

**Inferred**
- The screen layout: status line, room text, a story log, the pack line and
  the icon bar. We have only seen screenshots described, not studied.
- Darkness: three blind moves in an unlit room and you fall. In the original,
  going in without a light leaves you stuck.

**Changed**
- The cursor moves with the arrows and Enter. The original used Y, U, I, O and
  picked with P, and its keys could be changed.
- The timer is a lantern that burns down, with one refill. The original's timed
  event was burning moss going out.
- The guard is a hungry hound, won over with food. The original's is made drunk.
- Every way out is named by where it leads. The original uses compass
  directions later on.
- A new world and story: Hollowmere, the Dawnstone, a freed badger, a
  starving hound, a bat gallery smoked out with damp moss, a cistern drained
  with a sluice wheel, a web burned off, and an ore cart ride out. No names,
  places or lines come from Belegost or from Tolkien.
- English text. The original is Czech; a Czech text set would need the
  engine's font to carry diacritics (á, č, ě, ř, š, ž, ů), which is on the list
  <citation-chip ref="becker-1988-unicode">[Becker, 1988]</citation-chip> <citation-chip ref="kappenberg-2014">[Kappenberg, 2014]</citation-chip>.
- Saves are kept after every move, and R on the title resumes, instead of
  saving to tape or RAM.
- No music.

---

## Still open

Networked Trace over `src/net`, mines and the second course in
Sea of Rains, a second Fresnel-sized story to test the fiction kit, ground
combat in Manifest, z-levels in Delve, and a Czech text set for Hollowmere
once the font carries diacritics.
