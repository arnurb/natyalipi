import { type Color, PauseMenu, type Sketch, type SketchSetup, bannerWidth, platform, wrapText } from '../../../src';

/**
 * Hollowmere: a menu-driven text adventure, rebuilt from Belegost (1989), the
 * Czech ZX Spectrum textovka. There is no parser. You pick a verb from an icon
 * bar (go, take, drop, use, look, help), then pick from a pop-up list of what
 * makes sense here. Ways out are named by where they lead, not by compass
 * points. You carry at most five things, and the pack is full of things that
 * might be useless. Help answers in rhymes. Once the gate shuts behind you
 * there is no way back, and your lantern is burning down.
 *
 * World, story, puzzles and every line of text are new. See docs/classic.
 */

export const PACK_LIMIT = 5;
export const LAMP_MOVES = 80;
export const OIL_MOVES = 60;
const DARK_STEPS = 3;

// ---- the world ---------------------------------------------------------------

export interface Exit {
  label: string;
  to: string;
  when?: (s: MereState) => boolean;
  /** Said when `when` is false. */
  blocked?: string;
}

export interface Room {
  id: string;
  name: string;
  dark?: boolean;
  desc: (s: MereState) => string;
  exits: Exit[];
  hint: string;
}

export interface Thing {
  id: string;
  name: string;
  desc: string | ((s: MereState) => string);
  /** Where it starts: a room id, or undefined while it is not in the world yet. */
  start: string | undefined;
  portable?: boolean;
}

const has = (s: MereState, id: string) => s.where[id] === 'pack';
const here = (s: MereState, id: string) => s.where[id] === s.at;
const lit = (s: MereState) => has(s, 'lantern') && s.lamp > 0 && s.flags.has('lamp-lit');

export const ROOMS: Room[] = [
  {
    id: 'ford', name: 'Thornford',
    desc: () => 'A shallow ford where a brown stream runs over flat stones. Thorn hedges crowd the bank. Above the slope to the north, the mountain shows a dark gate cut into its face.',
    exits: [{ label: 'to the orchard', to: 'orchard' }, { label: 'to the charcoal hut', to: 'hut' }, { label: 'up the scree slope', to: 'slope' }],
    hint: 'The gate is shut and the dark is deep; / gather your tools before you climb the steep.',
  },
  {
    id: 'orchard', name: 'Old orchard',
    desc: (s) => `Gnarled pear trees, long gone wild. Moss grows thick on a tumbled wall.${s.flags.has('badger-free') ? '' : ' Something is thrashing in the long grass.'}`,
    exits: [{ label: 'back to the ford', to: 'ford' }],
    hint: 'A creature caught will never forget / the hand that cuts it from the net.',
  },
  {
    id: 'hut', name: "Charcoal burner's hut",
    desc: () => 'A low hut that smells of old smoke. A bench, a cold hearth, shelves of odds and ends. Whoever lived here left in a hurry.',
    exits: [{ label: 'out to the ford', to: 'ford' }],
    hint: 'Not all you find is worth the load; / five things at most will walk the road.',
  },
  {
    id: 'slope', name: 'Scree slope',
    desc: (s) => `Loose stones slide under your boots. A mound of fresh earth sits against a boulder${s.flags.has('dug') ? ', torn open now' : ''}. The path goes on up toward the gate.`,
    exits: [{ label: 'down to the ford', to: 'ford' }, { label: 'up to the gate', to: 'gate' }],
    hint: 'What claws can find, no blade can dig; / a friend is worth a forest of twig.',
  },
  {
    id: 'gate', name: 'Gate ledge',
    desc: (s) => `A ledge before a great door of grey stone, carved with a lantern and a falling river. ${s.flags.has('gate-open') ? 'The door stands open on darkness.' : 'There is a keyhole at the height of your chest.'}`,
    exits: [
      { label: 'down the slope', to: 'slope' },
      { label: 'through the gate', to: 'gatehall', when: (s) => s.flags.has('gate-open'), blocked: 'The stone door does not move.' },
    ],
    hint: 'The door will open, but never twice; / step through with all you need. Think twice.',
  },
  {
    id: 'gatehall', name: 'Gatehall', dark: true,
    desc: () => 'A long hall under the mountain. The door you came through is shut fast behind you, with no handle on this side. Rubble lies along one wall where the roof has come down.',
    exits: [{ label: 'deeper, into the gallery', to: 'gallery' }, { label: 'to the guard post', to: 'guardpost' }],
    hint: 'A bar of iron, rusted brown, / will turn what water holds you down.',
  },
  {
    id: 'gallery', name: 'Bat gallery', dark: true,
    desc: (s) => `A high, narrow gallery. ${s.flags.has('bats-gone') ? 'The roof is empty now, and the air still smells of smoke.' : 'The roof is alive with bats, thousands of them, shifting and whispering.'}`,
    exits: [
      { label: 'back to the gatehall', to: 'gatehall' },
      { label: 'on to the hall of pillars', to: 'pillars', when: (s) => s.flags.has('bats-gone'), blocked: 'You take three steps and the bats pour down from the roof, a storm of wings. You stumble back.' },
    ],
    hint: 'Wings that hate the reek of smoke / fly from a smouldering green cloak.',
  },
  {
    id: 'guardpost', name: 'Guard post', dark: true,
    desc: (s) => `A cramped post where the old wardens kept watch. ${s.flags.has('hound-fed') ? 'A grey hound lies on its chain, gnawing happily.' : 'A gaunt grey hound strains on a chain across the far arch, growling.'}`,
    exits: [
      { label: 'back to the gatehall', to: 'gatehall' },
      { label: 'past the hound to the cistern', to: 'cistern', when: (s) => s.flags.has('hound-fed'), blocked: 'The hound lunges, teeth bared, as far as the chain allows. Not that way.' },
    ],
    hint: 'A hungry dog will not let pass; / a sweeter thing than you, alas.',
  },
  {
    id: 'pillars', name: 'Hall of pillars', dark: true,
    desc: () => 'A hall of tall pillars, each carved as a figure holding up the roof. Stairs go down to the old rail head; a doorway breathes heat from a forge long cold.',
    exits: [{ label: 'back to the gallery', to: 'gallery' }, { label: 'to the smithy', to: 'smithy' }, { label: 'down the stair to the rail head', to: 'railhead' }],
    hint: 'A lamp that dies leaves you to the stone; / the smithy keeps what keeps it going on.',
  },
  {
    id: 'smithy', name: 'Smithy', dark: true,
    desc: () => 'An anvil, a cold forge, tools hung on pegs. A big clay jar stands in the corner.',
    exits: [{ label: 'back to the hall of pillars', to: 'pillars' }],
    hint: 'Oil for one filling, no more than that; / pour while you can, and don\'t lose your hat.',
  },
  {
    id: 'cistern', name: 'Cistern', dark: true,
    desc: (s) => s.flags.has('drained')
      ? 'The cistern is drained. Wet steps lead down where the water stood, and a sluice wheel stands open.'
      : 'A deep square cistern full of black water. Steps go down into it and vanish. A sluice wheel is set into the wall, rusted stiff.',
    exits: [
      { label: 'back to the guard post', to: 'guardpost' },
      { label: 'down the wet steps to the vault', to: 'vault', when: (s) => s.flags.has('drained'), blocked: 'The steps go down into deep black water. You would drown.' },
    ],
    hint: 'A wheel that sleeps in rust and brine / will wake for iron, not for twine.',
  },
  {
    id: 'vault', name: 'Drowned vault', dark: true,
    desc: (s) => `A small vault, still dripping. ${s.flags.has('web-gone') ? 'A plinth stands in the middle, scorched clean.' : 'A thick grey web, old and strong as rope, wraps a plinth in the middle.'} A drain channel runs off into the dark.`,
    exits: [{ label: 'up to the cistern', to: 'cistern' }, { label: 'along the drain channel', to: 'railhead' }],
    hint: 'What knives can\'t cut and hands can\'t tear / will crackle at a flame laid bare.',
  },
  {
    id: 'railhead', name: 'Rail head', dark: true,
    desc: (s) => `Rails run off down a long tunnel that falls away into the dark. ${s.flags.has('wedge-out') ? '' : 'An ore cart stands at the top, held by an iron wedge under its wheel.'}`,
    exits: [{ label: 'up the stair to the hall of pillars', to: 'pillars' }],
    hint: 'The rails run down, and down is out; / knock out the wedge, and hold on stout.',
  },
];

export const THINGS: Thing[] = [
  { id: 'pears', name: 'windfall pears', desc: 'Small hard pears, sweet enough.', start: 'orchard', portable: true },
  { id: 'moss', name: 'damp moss', desc: 'A thick wad of wet green moss. It would never burn clean.', start: 'orchard', portable: true },
  { id: 'snare', name: 'snare', desc: (s) => (s.flags.has('badger-free') ? 'A cut snare.' : 'A wire snare, and caught in it a young badger, wild-eyed and tired.'), start: 'orchard' },
  { id: 'knife', name: 'knife', desc: 'A short, sharp knife with a bone handle.', start: 'hut', portable: true },
  { id: 'lantern', name: 'lantern', desc: (s) => (s.flags.has('lamp-lit') ? `A tin lantern, burning. It will last about ${Math.max(0, s.lamp)} more moves.` : 'A tin lantern with oil in it. It is not lit.'), start: 'hut', portable: true },
  { id: 'tinderbox', name: 'tinderbox', desc: 'Flint, steel and dry tinder in a little box.', start: 'hut', portable: true },
  { id: 'boot', name: 'odd boot', desc: 'One boot. Where the other went is a mystery.', start: 'hut', portable: true },
  { id: 'pipe', name: 'clay pipe', desc: 'A clay pipe, stem snapped short.', start: 'hut', portable: true },
  { id: 'mound', name: 'mound', desc: 'Fresh earth, heaped against a boulder.', start: 'slope' },
  { id: 'key', name: 'iron key', desc: 'A heavy key with a bow shaped like a lantern.', start: undefined, portable: true },
  { id: 'door', name: 'stone door', desc: 'Carved with a lantern and a falling river. Very old, very heavy.', start: 'gate' },
  { id: 'bar', name: 'iron bar', desc: 'A rusty iron bar, as long as your arm. A good lever.', start: 'gatehall', portable: true },
  { id: 'bats', name: 'bats', desc: 'Thousands of them. They hate you already.', start: 'gallery' },
  { id: 'hound', name: 'hound', desc: (s) => (s.flags.has('hound-fed') ? 'Quite content now.' : 'All ribs and teeth. Starving, by the look of it.'), start: 'guardpost' },
  { id: 'dice', name: 'bone dice', desc: 'Three bone dice. All of them land on six.', start: 'guardpost', portable: true },
  { id: 'jar', name: 'clay jar', desc: (s) => (s.flags.has('oil-used') ? 'Empty now.' : 'Half full of lamp oil.'), start: 'smithy' },
  { id: 'tongs', name: 'smith\'s tongs', desc: 'Long iron tongs. Heavy.', start: 'smithy', portable: true },
  { id: 'wheel', name: 'sluice wheel', desc: 'An iron wheel set in the wall, rusted stiff. It wants a lever.', start: 'cistern' },
  { id: 'web', name: 'web', desc: 'Grey web, thick as rope. Something lives in the cracks above it, and does not come out.', start: 'vault' },
  { id: 'stone', name: 'Dawnstone', desc: 'A stone the size of an egg that holds a slow light of its own, like first light on snow.', start: undefined, portable: true },
  { id: 'cart', name: 'ore cart', desc: 'An iron cart on the rails, big enough to sit in.', start: 'railhead' },
  { id: 'wedge', name: 'wedge', desc: 'An iron wedge jammed under the front wheel. It holds the cart.', start: 'railhead' },
];

const ROOM = new Map(ROOMS.map((r) => [r.id, r]));
export const THING = new Map(THINGS.map((t) => [t.id, t]));

// ---- state and rules ---------------------------------------------------------

export interface MereState {
  at: string;
  /** Where each thing is: a room id, 'pack', or undefined (gone, or not yet in the world). */
  where: Record<string, string | undefined>;
  flags: Set<string>;
  moves: number;
  lamp: number;
  darkSteps: number;
  log: string[];
  over: 'won' | 'lost' | undefined;
}

export type Action =
  | { verb: 'go'; exit: number }
  | { verb: 'take'; thing: string }
  | { verb: 'drop'; thing: string }
  | { verb: 'use'; thing: string; on?: string }
  | { verb: 'look'; thing?: string }
  | { verb: 'help' };

export function newMere(): MereState {
  const s: MereState = { at: 'ford', where: {}, flags: new Set(), moves: 0, lamp: LAMP_MOVES, darkSteps: 0, log: [], over: undefined };
  for (const t of THINGS) s.where[t.id] = t.start;
  say(s, 'The old wardens hid the Dawnstone under the mountain, and the mountain closed its door. You have come to bring it out.');
  say(s, describe(s));
  return s;
}

export function say(s: MereState, text: string): void {
  s.log.push(text);
  if (s.log.length > 60) s.log.shift();
}

export const room = (s: MereState) => ROOM.get(s.at)!;
export const canSee = (s: MereState) => !room(s).dark || lit(s);
export const pack = (s: MereState) => THINGS.filter((t) => has(s, t.id));
/** Things you can see in this room. */
export const visible = (s: MereState) => (canSee(s) ? THINGS.filter((t) => here(s, t.id)) : []);

export function describe(s: MereState): string {
  const r = room(s);
  if (!canSee(s)) return `${r.name}. It is pitch dark. You can feel the way you came, and nothing else.`;
  return r.desc(s);
}

const desc = (s: MereState, t: Thing) => (typeof t.desc === 'string' ? t.desc : t.desc(s));

/** What a use does, keyed `thing` or `thing>target`. Undefined means nothing happens. */
const USES: Record<string, (s: MereState) => string> = {
  'knife>snare': (s) => {
    if (s.flags.has('badger-free')) return 'The snare is already cut.';
    s.flags.add('badger-free');
    return 'You saw through the wire. The badger shakes itself, gives you a long look, and trundles off toward the slope.';
  },
  'tinderbox>lantern': (s) => {
    if (s.flags.has('lamp-lit')) return 'It is already burning.';
    if (s.lamp <= 0) return 'The wick is dry. There is no oil left.';
    s.flags.add('lamp-lit');
    return 'Flint, steel, a spark. The lantern takes and throws a warm yellow circle around you.';
  },
  'tinderbox>moss': (s) => {
    if (s.at !== 'gallery') return 'The moss smoulders, smokes, and goes out. A waste here.';
    s.where.moss = undefined;
    s.flags.add('bats-gone');
    return 'The damp moss will not burn, but it smokes: thick, green, choking smoke that climbs to the roof. The bats boil out in a shrieking river and are gone down some far shaft.';
  },
  'key>door': (s) => {
    s.flags.add('gate-open');
    s.where.key = undefined;
    return 'The key turns with a groan of old iron, and stays in the lock. The great door swings inward on darkness.';
  },
  'pears>hound': (s) => {
    s.where.pears = undefined;
    s.flags.add('hound-fed');
    return 'You toss the pears. The hound wolfs them down, cores and all, then flops onto its side, thumping its tail. The way past is clear.';
  },
  pears: (s) => {
    s.where.pears = undefined;
    return 'You eat the pears. Hard, but sweet. You feel better, though perhaps someone else needed them more.';
  },
  'bar>wheel': (s) => {
    if (s.flags.has('drained')) return 'The sluice is already open.';
    s.flags.add('drained');
    return 'You set the bar in the spokes and heave. Rust shrieks, the wheel turns, and somewhere a sluice opens. The black water slides away down a drain, leaving wet steps going down.';
  },
  'lantern>web': (s) => {
    if (!lit(s)) return 'The lantern is not lit.';
    s.flags.add('web-gone');
    s.where.stone = 'vault';
    return 'You hold the lantern to the web. It catches with a hiss and runs with little flames, and something in the cracks above scuttles away. On the scorched plinth, a stone glows with its own pale light: the Dawnstone.';
  },
  'knife>web': () => 'The knife sticks and drags. This web is far too tough to cut.',
  'lantern>jar': (s) => {
    if (s.flags.has('oil-used')) return 'The jar is empty.';
    s.flags.add('oil-used');
    s.lamp += OIL_MOVES;
    return 'You fill the lantern from the jar. It burns brighter, and will last a good while longer.';
  },
  'bar>wedge': (s) => {
    s.flags.add('wedge-out');
    s.over = has(s, 'stone') ? 'won' : 'lost';
    return has(s, 'stone')
      ? 'You climb into the cart and knock the wedge out with the bar. The cart lurches, rolls, and races down the tunnel, faster and faster, sparks streaming from the wheels, until it bursts out of the mountainside into cold grey morning. In your hand the Dawnstone answers the sunrise.'
      : 'You climb into the cart and knock the wedge out. It races down the tunnel and out into the morning. You are free, and empty-handed. The Dawnstone is still under the mountain.';
  },
  cart: () => 'You climb into the cart. It rocks, but the wedge holds it. You climb out again.',
  'knife>mound': () => 'The earth is packed hard over stones. The knife gets nowhere.',
  'bar>door': () => 'The bar scrapes on the stone. The door is shut with a lock, not a bolt.',
  'knife>hound': () => 'You will not get close enough, and you do not want to.',
  dice: () => 'You roll the dice: six, six, six. Somebody\'s luck, once.',
};

/** Run one action, then let the world move. */
export function act(s: MereState, a: Action): void {
  if (s.over) return;
  const r = room(s);
  switch (a.verb) {
    case 'go': {
      const e = exits(s)[a.exit];
      if (!e) return;
      if (e.when && !e.when(s)) return say(s, e.blocked ?? 'You can\'t go that way.');
      if (!canSee(s)) s.darkSteps++;
      else s.darkSteps = 0;
      s.at = e.to;
      if (e.to === 'gatehall' && r.id === 'gate') say(s, 'You step through. Behind you the great door swings shut with a boom that you feel in your teeth. There is no going back.');
      // A badger you freed digs up the key.
      if (s.at === 'slope' && s.flags.has('badger-free') && !s.flags.has('dug')) {
        s.flags.add('dug');
        s.where.key = 'slope';
        say(s, 'The badger you freed is here, scraping at the mound. It tears it open, sniffs at something iron, and trundles off satisfied.');
      }
      say(s, describe(s));
      break;
    }
    case 'take': {
      const t = THING.get(a.thing)!;
      if (!here(s, t.id) || !canSee(s)) return say(s, 'You don\'t see that here.');
      if (!t.portable) return say(s, 'You can\'t carry that.');
      if (pack(s).length >= PACK_LIMIT) return say(s, `Your pack is full: five things is all you can carry. Drop something first.`);
      s.where[t.id] = 'pack';
      say(s, `You take the ${t.name}.`);
      break;
    }
    case 'drop': {
      const t = THING.get(a.thing)!;
      if (!has(s, t.id)) return;
      s.where[t.id] = s.at;
      if (t.id === 'lantern') s.flags.delete('lamp-lit');
      say(s, t.id === 'lantern' ? 'You set the lantern down and blow it out to save the oil.' : `You drop the ${t.name}.`);
      break;
    }
    case 'use': {
      const key = a.on ? `${a.thing}>${a.on}` : a.thing;
      const f = USES[key];
      say(s, f ? f(s) : a.on ? `Nothing happens when you use the ${THING.get(a.thing)!.name} on the ${THING.get(a.on)!.name}.` : `You can't think what to do with the ${THING.get(a.thing)!.name} on its own.`);
      break;
    }
    case 'look':
      say(s, a.thing ? desc(s, THING.get(a.thing)!) : describe(s));
      return; // looking takes no time
    case 'help':
      say(s, canSee(s) ? r.hint : 'In the dark, the wise turn back / and light the lamp they always pack.');
      return;
  }
  tick(s);
}

function tick(s: MereState): void {
  s.moves++;
  if (s.flags.has('lamp-lit') && has(s, 'lantern')) {
    s.lamp--;
    if (s.lamp === 15) say(s, 'The lantern flame is getting low.');
    if (s.lamp === 5) say(s, 'The lantern gutters. It will not last much longer.');
    if (s.lamp <= 0) {
      s.flags.delete('lamp-lit');
      say(s, 'The lantern goes out.');
    }
  }
  if (room(s).dark && !canSee(s) && s.darkSteps >= DARK_STEPS && !s.over) {
    s.over = 'lost';
    say(s, 'In the blind dark your foot finds nothing. You fall a long way. Hollowmere keeps its stone, and now it keeps you too.');
  }
}

/** The ways out of the current room you know of. In the dark you only find the way back. */
export function exits(s: MereState): Exit[] {
  return room(s).exits;
}

/** The menu's choices for a verb, as label + action pairs. */
export function choices(s: MereState, verb: Action['verb'], using?: string): { label: string; action: Action }[] {
  switch (verb) {
    case 'go':
      return exits(s).map((e, i) => ({ label: e.label, action: { verb: 'go', exit: i } }));
    case 'take':
      return visible(s).filter((t) => t.portable).map((t) => ({ label: t.name, action: { verb: 'take', thing: t.id } }));
    case 'drop':
      return pack(s).map((t) => ({ label: t.name, action: { verb: 'drop', thing: t.id } }));
    case 'use':
      if (!using) return pack(s).map((t) => ({ label: t.name, action: { verb: 'use', thing: t.id } }));
      return [
        { label: '(on its own)', action: { verb: 'use', thing: using } },
        ...[...visible(s), ...pack(s)].filter((t) => t.id !== using).map((t) => ({ label: `on the ${t.name}`, action: { verb: 'use', thing: using, on: t.id } as Action })),
      ];
    case 'look':
      return [{ label: 'around', action: { verb: 'look' } }, ...[...visible(s), ...pack(s)].map((t) => ({ label: t.name, action: { verb: 'look', thing: t.id } as Action }))];
    case 'help':
      return [];
  }
}

/** A route through the whole game, as menu picks: used by attract mode and tests. */
export const WALKTHROUGH: Action[] = [
  { verb: 'go', exit: 1 }, // hut
  { verb: 'take', thing: 'knife' },
  { verb: 'take', thing: 'lantern' },
  { verb: 'take', thing: 'tinderbox' },
  { verb: 'go', exit: 0 }, // ford
  { verb: 'go', exit: 0 }, // orchard
  { verb: 'use', thing: 'knife', on: 'snare' },
  { verb: 'take', thing: 'pears' },
  { verb: 'take', thing: 'moss' },
  { verb: 'go', exit: 0 }, // ford
  { verb: 'go', exit: 2 }, // slope
  { verb: 'drop', thing: 'knife' },
  { verb: 'take', thing: 'key' },
  { verb: 'go', exit: 1 }, // gate
  { verb: 'use', thing: 'key', on: 'door' },
  { verb: 'use', thing: 'tinderbox', on: 'lantern' },
  { verb: 'go', exit: 1 }, // gatehall
  { verb: 'take', thing: 'bar' },
  { verb: 'go', exit: 0 }, // gallery
  { verb: 'use', thing: 'tinderbox', on: 'moss' },
  { verb: 'go', exit: 0 }, // gatehall
  { verb: 'go', exit: 1 }, // guard post
  { verb: 'use', thing: 'pears', on: 'hound' },
  { verb: 'go', exit: 1 }, // cistern
  { verb: 'use', thing: 'bar', on: 'wheel' },
  { verb: 'go', exit: 1 }, // vault
  { verb: 'use', thing: 'lantern', on: 'web' },
  { verb: 'take', thing: 'stone' },
  { verb: 'go', exit: 1 }, // rail head
  { verb: 'use', thing: 'bar', on: 'wedge' },
];

// ---- screen ------------------------------------------------------------------

const VERBS: { verb: Action['verb']; label: string; icon: string }[] = [
  { verb: 'go', label: 'GO', icon: '>>' },
  { verb: 'take', label: 'TAKE', icon: '/\\' },
  { verb: 'drop', label: 'DROP', icon: '\\/' },
  { verb: 'use', label: 'USE', icon: '<>' },
  { verb: 'look', label: 'LOOK', icon: '()' },
  { verb: 'help', label: 'HELP', icon: '??' },
];
const ICON_W = 10;
const BAR_Y = 39;

export interface MenuState {
  icon: number;
  /** Open pop-up: its options and the highlighted row. */
  popup: { label: string; action: Action }[] | undefined;
  row: number;
  /** Picked first item of a two-step USE. */
  using: string | undefined;
}

export const newMenu = (): MenuState => ({ icon: 0, popup: undefined, row: 0, using: undefined });

export function mereView(g: Sketch): (s: MereState, m: MenuState, title: boolean, resumable?: boolean) => void {
  const ink = g.rgb(232, 220, 190);
  const dim = g.rgb(130, 120, 100);
  const gold = g.rgb(240, 190, 80);
  const bg = g.rgb(14, 12, 10);
  const panel = g.rgb(30, 26, 20);
  const hi = g.rgb(240, 190, 80);
  const dark = g.rgb(20, 16, 10);
  const green = g.rgb(150, 210, 120);
  const red = g.rgb(230, 110, 90);
  return (s, m, title, resumable = false) => {
    g.clear(' ', ink, bg);
    const r = room(s);
    // Status line, inverted.
    const status = ` ${r.name.toUpperCase()}`;
    const right = `${has(s, 'lantern') ? (s.flags.has('lamp-lit') ? `lamp ${s.lamp}   ` : s.lamp > 0 ? 'lamp unlit   ' : 'lamp out   ') : ''}moves ${s.moves} `;
    g.text(0, 0, status.padEnd(g.cols - right.length) + right, dark, gold);

    // The room: description, what is here, ways out.
    let y = 2;
    for (const line of wrapText(describe(s), g.cols - 4)) g.text(2, y++, line, ink);
    y++;
    const seen = visible(s);
    if (seen.length) {
      for (const line of wrapText(`You see: ${seen.map((t) => t.name).join(', ')}.`, g.cols - 4)) g.text(2, y++, line, green);
    }
    for (const line of wrapText(`Ways: ${exits(s).map((e) => e.label).join('; ')}.`, g.cols - 4)) g.text(2, y++, line, dim);

    // The story so far, newest at the bottom.
    const top = Math.max(y + 1, 12);
    const bottom = 34;
    g.text(0, top - 1, '-'.repeat(g.cols), g.rgb(50, 44, 34));
    const lines: string[] = [];
    for (const msg of s.log.slice(-8)) lines.push(...wrapText(msg, g.cols - 4), '');
    const show = lines.slice(-(bottom - top + 1));
    show.forEach((line, i) => g.text(2, top + i, line, i >= show.length - 1 - (wrapText(s.log.at(-1) ?? '', g.cols - 4).length) ? ink : dim));

    // The pack.
    const items = pack(s);
    g.text(0, 36, '-'.repeat(g.cols), g.rgb(50, 44, 34));
    g.text(2, 37, `PACK ${items.length}/${PACK_LIMIT}: ${items.length ? items.map((t) => t.name).join(', ') : 'empty'}`, items.length >= PACK_LIMIT ? gold : ink);

    // The icon bar.
    VERBS.forEach((v, i) => {
      const x = 2 + i * (ICON_W + 3);
      const on = i === m.icon && !title;
      const fg = on ? dark : ink;
      const b = on ? hi : panel;
      g.text(x, BAR_Y, `+${'-'.repeat(ICON_W - 2)}+`, on ? gold : dim);
      g.text(x, BAR_Y + 1, `|${v.icon.padStart(5).padEnd(ICON_W - 2)}|`, fg, b);
      g.text(x, BAR_Y + 2, `|${v.label.padStart(Math.floor((ICON_W - 2 + v.label.length) / 2)).padEnd(ICON_W - 2)}|`, fg, b);
      g.text(x, BAR_Y + 3, `+${'-'.repeat(ICON_W - 2)}+`, on ? gold : dim);
    });
    g.text(2, g.rows - 1, 'arrows choose   Enter picks   Esc backs out   Esc again for the menu', dim);

    // The pop-up, rising from its icon.
    if (m.popup && !title) {
      const head = m.using ? `use the ${THING.get(m.using)!.name}` : VERBS[m.icon]!.label.toLowerCase();
      const w = Math.max(head.length + 4, ...m.popup.map((c) => c.label.length + 4), 18);
      const x = Math.min(2 + m.icon * (ICON_W + 3), g.cols - w - 1);
      const h = m.popup.length + 2;
      const y0 = BAR_Y - h - 1;
      g.text(x, y0, `+${`[ ${head} ]`.padEnd(w - 2, '-')}+`, gold, panel);
      m.popup.forEach((c, i) => {
        const on = i === m.row;
        g.text(x, y0 + 1 + i, `|${` ${c.label}`.padEnd(w - 2)}|`, on ? dark : ink, on ? hi : panel);
      });
      g.text(x, y0 + h - 1, `+${'-'.repeat(w - 2)}+`, gold, panel);
    }

    const center = (yy: number, str: string, fg: Color = ink) => g.text(Math.floor((g.cols - str.length) / 2), yy, str, fg, bg);
    const opts = { ink: 'self', scaleX: 1 };
    if (title) {
      for (let yy = 13; yy <= 27; yy++) g.text(0, yy, ' '.repeat(g.cols), ink, bg);
      g.banner(Math.floor((g.cols - bannerWidth('HOLLOWMERE', opts)) / 2), 15, 'HOLLOWMERE', gold, opts);
      center(22, 'a text adventure without typing', dim);
      center(24, '[Enter]  begin');
      if (resumable) center(26, '[R]  resume your last game', dim);
    } else if (s.over) {
      center(BAR_Y - 2, s.over === 'won' ? '  THE DAWNSTONE IS OUT. YOU WIN.  [Enter] again  ' : '  THE END.  [Enter] try again  ', s.over === 'won' ? green : red);
    }
  };
}

/** Feed one menu key. Returns an action when a choice completes it. */
export function menuKey(s: MereState, m: MenuState, key: 'left' | 'right' | 'up' | 'down' | 'pick' | 'back'): Action | undefined {
  if (!m.popup) {
    if (key === 'left') m.icon = (m.icon + VERBS.length - 1) % VERBS.length;
    if (key === 'right') m.icon = (m.icon + 1) % VERBS.length;
    if (key !== 'pick') return undefined;
    const verb = VERBS[m.icon]!.verb;
    if (verb === 'help') return { verb: 'help' };
    const list = choices(s, verb);
    if (!list.length) {
      say(s, { go: 'There is no way out of here.', take: canSee(s) ? 'There is nothing here you can carry.' : 'You can\'t see a thing.', drop: 'You are carrying nothing.', use: 'You are carrying nothing to use.', look: '' }[verb] || 'Nothing.');
      return undefined;
    }
    m.popup = list;
    m.row = 0;
    return undefined;
  }
  if (key === 'up') m.row = (m.row + m.popup.length - 1) % m.popup.length;
  if (key === 'down') m.row = (m.row + 1) % m.popup.length;
  if (key === 'back' || key === 'left' || key === 'right') {
    const was = m.using;
    m.popup = undefined;
    m.using = undefined;
    if (key === 'back' && was) {
      m.popup = choices(s, 'use');
      m.row = 0;
    }
    if (key !== 'back') return menuKey(s, m, key);
    return undefined;
  }
  if (key !== 'pick') return undefined;
  const c = m.popup[m.row]!;
  if (VERBS[m.icon]!.verb === 'use' && !m.using && c.action.verb === 'use') {
    m.using = c.action.thing;
    m.popup = choices(s, 'use', m.using);
    m.row = 0;
    return undefined;
  }
  m.popup = undefined;
  m.using = undefined;
  return c.action;
}

/** The menu keys that pick an action, for attract mode to press. */
export function keysFor(s: MereState, m: MenuState, a: Action): ('left' | 'right' | 'up' | 'down' | 'pick')[] {
  const keys: ('left' | 'right' | 'up' | 'down' | 'pick')[] = [];
  const target = VERBS.findIndex((v) => v.verb === a.verb);
  for (let i = m.icon; i !== target; i = (i + 1) % VERBS.length) keys.push('right');
  keys.push('pick');
  if (a.verb === 'help') return keys;
  const same = (x: Action, y: Action) => JSON.stringify(x) === JSON.stringify(y);
  if (a.verb === 'use') {
    const first = choices(s, 'use').findIndex((c) => c.action.verb === 'use' && c.action.thing === a.thing);
    for (let i = 0; i < first; i++) keys.push('down');
    keys.push('pick');
    const second = choices(s, 'use', a.thing).findIndex((c) => same(c.action, a));
    for (let i = 0; i < second; i++) keys.push('down');
  } else {
    const row = choices(s, a.verb).findIndex((c) => same(c.action, a));
    for (let i = 0; i < row; i++) keys.push('down');
  }
  keys.push('pick');
  return keys;
}

const SAVE_KEY = 'natyalipi.hollowmere.save';

export function serialize(s: MereState): string {
  return JSON.stringify({ at: s.at, where: s.where, flags: [...s.flags], moves: s.moves, lamp: s.lamp, darkSteps: s.darkSteps });
}

export function restore(text: string): MereState | undefined {
  try {
    const d = JSON.parse(text);
    const s = newMere();
    Object.assign(s, { at: d.at, where: d.where, flags: new Set(d.flags), moves: d.moves, lamp: d.lamp, darkSteps: d.darkSteps });
    s.log = ['Restored.', describe(s)];
    return s;
  } catch {
    return undefined;
  }
}

export const hollowmere: SketchSetup = (g) => {
  for (const k of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Enter', 'Space', 'KeyR']) g.input.bind(k, [k]);
  g.input.bind('pause', ['Escape']);
  const pause = new PauseMenu({ credits: g.credits, cols: g.cols, rows: g.rows });
  const draw = mereView(g);
  const store = platform.defaultStore();
  let s = newMere();
  let m = newMenu();
  let demo = true;
  let title = true;
  let titleTime = 2.5;
  let step = 0;
  let queue: ReturnType<typeof keysFor> = [];
  let wait = 0;

  const start = () => {
    s = newMere();
    m = newMenu();
    demo = false;
    title = false;
  };

  g.update = (dt) => {
    if (pause.open) {
      const a = pause.update(g);
      if (a === 'restart') start();
      else if (a === 'title') {
        s = newMere();
        m = newMenu();
        demo = title = true;
        step = 0;
        titleTime = 2.5;
      }
      return;
    }
    if (demo) {
      if (g.pressed('Enter') || g.pressed('Space')) return start();
      const saved = store.getItem(SAVE_KEY);
      if (g.pressed('KeyR') && saved) {
        start();
        s = restore(saved) ?? s;
        return;
      }
      if (g.pressed('pause')) return pause.show();
      if (title) {
        titleTime -= dt;
        if (titleTime <= 0) title = false;
        return;
      }
      wait -= dt;
      if (wait > 0) return;
      if (!queue.length) {
        if (s.over || step >= WALKTHROUGH.length) {
          s = newMere();
          m = newMenu();
          step = 0;
          title = true;
          titleTime = 2.5;
          return;
        }
        queue = keysFor(s, m, WALKTHROUGH[step++]!);
      }
      const key = queue.shift()!;
      const a = menuKey(s, m, key);
      if (a) act(s, a);
      wait = queue.length ? 0.25 : 1.6;
      return;
    }
    if (s.over) {
      if (g.pressed('Enter') || g.pressed('Space')) start();
      else if (g.pressed('pause')) pause.show();
      return;
    }
    if (g.pressed('pause')) {
      if (m.popup) menuKey(s, m, 'back');
      else pause.show();
      return;
    }
    const map = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', Enter: 'pick', Space: 'pick' } as const;
    for (const [code, key] of Object.entries(map)) {
      if (!g.pressed(code)) continue;
      const a = menuKey(s, m, key);
      if (a) {
        act(s, a);
        // The original saved to tape or RAM; here every move is kept, and R on the title resumes.
        if (s.over) store.removeItem(SAVE_KEY);
        else store.setItem(SAVE_KEY, serialize(s));
      }
    }
  };
  g.draw = () => {
    draw(s, m, title, demo && !!store.getItem(SAVE_KEY));
    pause.draw(g.buffer);
  };
};
