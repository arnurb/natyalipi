import type { Bindings, Credits, SketchSetup } from '../../src';
import { gameCredits, techCredits } from './credits';
import { afterglyph, makeAfterglyph } from './afterglyph';
import { brimswing } from './brimswing';
import { bricksmith } from './bricksmith';
import { CALCULATORS } from './calculator';
import { CLASSICS } from './classic';
import { compass } from './compass';
import { cube } from './cube';
import { driftchord } from './driftchord';
import { flocking } from './flocking';
import { fluidTank } from './fluid-tank';
import { glyphRaid } from './glyph-raid';
import { makeOrbkeep, orbkeep } from './orbkeep';
import { physicsTestbed } from './physics-testbed';
import { plasma } from './plasma';
import { pong } from './pong';
import { rain } from './rain';
import { rigidSandbox } from './rigid-sandbox';
import { ropeCloth } from './rope-cloth';
import { ringward } from './ringward';
import { makeRunestead, runestead } from './runestead';
import type { BuildingType } from './runestead/data';
import { shadowCaster } from './shadow-caster';
import { starfield } from './starfield';
import { torchCellar } from './torch-cellar';
import { turnstone } from './turnstone';
import { typecast } from './typecast';
import { shutterbyte } from './shutterbyte';
import { makeUnspell, unspell } from './unspell';
import { makeWickrun, wickrun } from './wickrun';
import { VARSHA_BINDINGS, akshar } from './gist';
import { EIGHTH_BIT_BINDINGS, eighthBit } from './eighth-bit';
import { PANINI_BINDINGS, PANINI_SCREEN, panini } from './panini';
import { dimple } from './dimple';
import { longwire } from './longwire';
import { masthead } from './masthead';

/** Where a demo is listed on the landing page. */
export type DemoSection = 'games' | 'atari' | 'tech' | 'classic' | 'calculator' | 'iscii';

/** For a classic terminal game: the game it reconstructs, and where the notes on it are. */
export interface ClassicOrigin {
  /** The original, as players know it: "AsciiPatrol". */
  after: string;
  /** Who made it and when, as far as we know. */
  by: string;
  /** The original's license, for the record: we reuse no code, art or text from it. */
  license: string;
  /** Link to the original. */
  url: string;
  /** Anchor in the notes (docs/classic/README.md, or docs/<doc>/README.md) with what we kept, inferred and changed. */
  notes: string;
  /** Which notes: 'classic' (the default) or 'calculator'. */
  doc?: 'classic' | 'calculator';
  /** Calculator games: the machines the program is written for. */
  platform?: string;
}

export interface Demo {
  id: string;
  section: DemoSection;
  title: string;
  blurb: string;
  setup: SketchSetup;
  /** Who made it: shown in the pause menu, under the game and on its landing tile. */
  credits: Credits;
  /** Key bindings when the game claims more keys than the defaults (Tab, Backspace, typing keys). */
  bindings?: Bindings;
  /** CSS font family for wide script clusters (Devanagari); the page loads it before the game starts. */
  scriptFont?: string;
  /** Browser only: left out of the terminal player (terminals cannot shape Devanagari on a fixed grid, or report a key being held). */
  browserOnly?: boolean;
  /** Screen size when it is not the usual 80 x 45 cells at 14 px (a game that needs finer detail). */
  screen?: { cols: number; rows: number; fontSize: number };
  /** Kind of map document this game loads from the editor's library. */
  mapKind?: string;
  /** Build the game with a map (and, for Runestead, building art) from the editor. */
  load?: (map: string[] | undefined, art?: Record<string, string[]>) => SketchSetup;
  /** Classic terminal games only: what it reconstructs. */
  origin?: ClassicOrigin;
}

export const demos: Demo[] = [
  { id: 'shutterbyte', section: 'games', credits: gameCredits({ role: 'Inspired by', names: ['Panorama by Escoffery, Swanson and Jhala'] }), title: 'ShutterByte', blurb: 'Photography in generative ASCII landscapes: walk, aim, zoom, focus and expose, hold your breath and shoot. Photos are scored on framing, thirds, horizon, focus, exposure and the moment; a taste test learns your eye, and the best go to a shared gallery.', setup: shutterbyte,
    screen: { cols: 160, rows: 64, fontSize: 9 } },
  { id: 'akshar-varsha', section: 'iscii', credits: gameCredits({ role: 'Counterfactual for', names: ['the GIST Devanagari terminal (IIT Kanpur, C-DAC, 1980s); no game for it is known'] }), title: 'Akshar Varsha', blurb: 'Counterfactual: a typing game imagined for India\'s GIST Devanagari terminal, which is real but has no known games. Hindi words fall; key them on INSCRIPT in spoken order while the screen draws some vowel signs first, fold conjuncts with the virama, and press TAB for Roman words.', setup: akshar,
    screen: { cols: 80, rows: 45, fontSize: 18 }, bindings: VARSHA_BINDINGS, scriptFont: '"Noto Sans Devanagari"', browserOnly: true },
  { id: 'eighth-bit', section: 'iscii', credits: gameCredits({ role: 'Counterfactual for', names: ['ISCII terminals on seven-bit lines (India, early 1990s); no game like it is known'] }), title: 'The Eighth Bit', blurb: 'Counterfactual: a mystery in seven telegrams. The line to your telegraph office drops the top bit of every character, so ISCII Hindi arrives as symbols. Raise the lost bits, mind the words that make sense both ways, and work out who took the flood relief money. No Hindi needed.', setup: eighthBit,
    screen: { cols: 80, rows: 45, fontSize: 18 }, bindings: EIGHTH_BIT_BINDINGS, scriptFont: '"Noto Sans Devanagari"', browserOnly: true },
  { id: 'panini-machine', section: 'iscii', credits: gameCredits({ role: 'Counterfactual for', names: ['the Indian-script terminals of the later 1980s; no such game is known'] }, { role: 'Rules by', names: ['Pāṇini, c. 5th to 4th century BCE'] }), title: "Pāṇini's Machine", blurb: 'Counterfactual: a puzzle game imagined for a 1980s ISCII terminal. Write the short sound rules that turn deva + indra into devendra, naming whole groups of sounds with the codes Pāṇini built for his Sanskrit grammar over two thousand years ago. Twelve puzzles; no Sanskrit needed.', setup: panini,
    screen: PANINI_SCREEN, bindings: PANINI_BINDINGS, scriptFont: '"Noto Sans Devanagari"', browserOnly: true },
  { id: 'longwire', section: 'games', credits: gameCredits(), title: 'Morning Dispatch! II', blurb: 'The Long Wire: build a newspaper chain on a 3D map you can turn. Bureaus gather the news, wires carry it, papers sell it, and rival owners can buy you out on the exchange. Five scenarios from 1902 to 2024, with faked photos, paid stories and lopsided debates to judge.', setup: longwire,
    screen: { cols: 150, rows: 56, fontSize: 11 } },
  { id: 'masthead', section: 'games', credits: gameCredits(), title: 'Morning Dispatch!', blurb: 'Newspaper tycoon, 1890 to 2030, in the style of the old railroad tycoon games: lay delivery routes across a state map, then at 2 AM pick each front page and its exact headline. Check your sources, mind your readers\' trust, and keep an independent paper alive from the penny press to the feed.', setup: masthead,
    screen: { cols: 120, rows: 50, fontSize: 12 } },
  { id: 'dimple', section: 'games', credits: gameCredits(), title: 'Dimple', blurb: 'Minigolf on floating ASCII greens, in 3D: aim, hold to swing the power meter and putt. Bank off rails, climb ramps, drop off ledges and dodge sand, water and sweeping mills, over a classic course and a winding one of rooms and twisty hallways.', setup: dimple, browserOnly: true },
  { id: 'brimswing', section: 'games', credits: gameCredits(), title: 'Brimswing', blurb: 'Fluid puzzle in a floating glass cistern, seen in 3D: a spring pours heavy, glowing solution that sinks, pools and runs left to right. Catch swinging pendulum cranes so their paddles cork drains or dam the flow, mix two springs by color, and fill the flasks before the springs run dry.', setup: brimswing },
  { id: 'turnstone', section: 'games', credits: gameCredits(), title: 'Turnstone', blurb: 'Perspective puzzle in 3D: roll a marble through floating towers you only ever see flat. Turn the world a quarter at a time so far ledges line up and join, and set off domino and seesaw machines that only move while you face their plane.', setup: turnstone },
  { id: 'typecast', section: 'games', credits: gameCredits(), title: 'Typecast', blurb: 'Starship card duel for two captains, online: host a duel and send the 6-letter hail code, or drill against a drone. Deploy crew and ships to three sectors, then print the captain\'s log of the battle on dot-matrix green-bar paper.', setup: typecast },
  { id: 'liars-compass', section: 'games', credits: gameCredits({ role: 'Based on', names: ['On Bullshit by Harry G. Frankfurt'] }), title: "Liar's Compass", blurb: 'Comic-panel visual novel on Harry Frankfurt\'s On Bullshit: a night-shift fact-checker learns why a liar tracks the truth and a bullshitter ignores it, then sorts the town\'s claims into true, lie and the third bin.', setup: compass },
  { id: 'ringward', section: 'games', credits: gameCredits(), title: 'Ringward', blurb: 'Radial tower defense: foes close in from every side on a glowing core. Fly a curved paddle around it, bat them back into each other, and buy bolt, pulse and frost towers with the shards.', setup: ringward },
  { id: 'afterglyph', section: 'games', credits: gameCredits(), title: 'Afterglyph', blurb: 'Rule-pushing puzzle where rules name symbols and arrive late. [#] IS PUSH moves every #, and IS 3 only takes hold three moves on, then lingers three moves after you break it.', setup: afterglyph,
    mapKind: 'afterglyph-map', load: (map) => makeAfterglyph({ map }) },
  { id: 'unspell', section: 'games', credits: gameCredits(), title: 'Unspell', blurb: 'Rule-writing puzzle: the world is spelled in letters. Pull letters out of words to break them, spell new sentences, and flip the board so every line reads backwards.', setup: unspell,
    mapKind: 'unspell-map', load: (map) => makeUnspell({ map }) },
  { id: 'wickrun', section: 'games', credits: gameCredits(), title: 'Wickrun', blurb: 'Platformer: carry a lamp through a dark quarry, ride lifts over lava, stomp mites, relight braziers as checkpoints and find the way out.', setup: wickrun,
    mapKind: 'wickrun-map', load: (map) => makeWickrun({ map }) },
  { id: 'runestead', section: 'games', credits: gameCredits(), title: 'Runestead', blurb: 'Real-time strategy: workers cut wood and mine ore, raise huts, barracks and a forge, research up to a Keep, and burn the raiders\' warcamp.', setup: runestead,
    mapKind: 'runestead-map',
    load: (map, art) => makeRunestead({ map, art: art as Partial<Record<BuildingType, string[]>> }) },
  { id: 'driftchord', section: 'games', credits: gameCredits(), title: 'Driftchord', blurb: 'Particle-flow music puzzle: drag arrows and wells to steer thousands of motes into jars; each full jar brings a layer of the song in.', setup: driftchord },
  { id: 'orbkeep', section: 'games', credits: gameCredits(), title: 'Orbkeep', blurb: 'First-person raycaster: glyph-shaded walls, ASCII-art Husks that shrink with distance, six orbs to gather across four rooms.', setup: orbkeep, mapKind: 'orbkeep-map', load: (map) => makeOrbkeep({ map }) },
  { id: 'bricksmith', section: 'atari', credits: gameCredits(), title: 'Bricksmith', blurb: 'Brick breaker: bracketed bricks that wear down, a paddle that grows D\'s, power-up capsules, five forge-themed levels.', setup: bricksmith },
  { id: 'pong', section: 'atari', credits: gameCredits(), title: 'PongNL', blurb: 'All-character Pong: lettered paddles, O ball, # banner scores, chiptune beeps. 1P vs CPU or 2P.', setup: pong },
  { id: 'glyph-raid', section: 'atari', credits: gameCredits(), title: 'Glyph Raid', blurb: 'Fixed shooter: a marching formation of two-pose raiders, bunkers that erode # % : ., a bonus courier.', setup: glyphRaid },
  ...CLASSICS,
  ...CALCULATORS,
  { id: 'physics-testbed', section: 'tech', credits: techCredits(), title: 'Physics testbed', blurb: 'A bench of nine rigid body scenes: stacks, a pyramid, dominoes, friction and bounce side by side, a pinned bridge, a chain, a seesaw and a pile. Drag, bomb, single step and tune the solver.', setup: physicsTestbed },
  { id: 'fluid-tank', section: 'tech', credits: techCredits(), title: 'Fluid tank', blurb: 'Stable fluids in glyphs: ink jets, rising smoke, a wind tunnel vortex street, a paint tank and a pumped channel. Pour and stir with the mouse, draw walls, tune swirl, thickness and lift, and view velocity, curl or pressure.', setup: fluidTank },
  { id: 'flocking', section: 'tech', credits: techCredits(), title: 'Flocking', blurb: 'Boids: every glyph steers by keeping apart, lining up and staying together. Murmurations, hawks that hunt, three schools on a reef, a migration loop and a canyon. Lure, scare, drop rocks and tune the rules live.', setup: flocking },
  { id: 'torch-cellar', section: 'tech', credits: techCredits(), title: 'Torch cellar', blurb: 'Colored point lights in a dark cellar: flickering torches, a drifting wisp and your lantern fall off through the glyph ramp, mix where they overlap and are blocked by walls. Click to place more.', setup: torchCellar },
  { id: 'shadow-caster', section: 'tech', credits: techCredits(), title: 'Shadow caster', blurb: 'Drag a lamp around a room and watch hard shadows swing behind every wall. Sentries spot it only by clear line of sight; Tab turns the lamp into an eye with fog of war.', setup: shadowCaster },
  { id: 'rigid-sandbox', section: 'tech', credits: techCredits(), title: 'Rigid sandbox', blurb: 'Crates, balls and planks that fall, tumble, stack and slide. Drop and fling them with the mouse, and switch between wood, ice, rubber and stone to feel friction and bounce.', setup: rigidSandbox },
  { id: 'rope-cloth', section: 'tech', credits: techCredits(), title: 'Rope & cloth', blurb: 'Verlet physics in letters: an NATYALIPI banner flaps on a pole in gusty wind beside weighted ropes. Pull points with the mouse, tear the banner, cut ropes with a right-drag.', setup: ropeCloth },
  { id: 'cube', section: 'tech', credits: techCredits(), title: 'Lit cube', blurb: 'Per-cell triangle rasterizer, depth test, Lambert shading to a glyph ramp.', setup: cube },
  { id: 'plasma', section: 'tech', credits: techCredits(), title: 'Plasma', blurb: 'Sine fields mapped to a 70-glyph ramp and hue.', setup: plasma },
  { id: 'starfield', section: 'tech', credits: techCredits(), title: 'Starfield', blurb: 'Perspective projection with a depth buffer.', setup: starfield },
  { id: 'rain', section: 'tech', credits: techCredits(), title: 'Glyph rain', blurb: 'Falling Unicode glyphs with fading trails.', setup: rain },
];
