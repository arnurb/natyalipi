import type { FictionWorld, FictionStory, FictionThing } from '../../../../src';

/**
 * Fresnel (id saltmark; the lighthouse in it is still the Saltmark): a short original text adventure for the fiction kit, written to
 * exercise what a classic interpreter is for: rooms, a locked door, a dark
 * cellar, a light source, containers, a timed threat, score and undo.
 */

const SHIP_DEADLINE = 160;

function won(w: FictionWorld): string | undefined {
  if (!w.vars.lampLit || !w.vars.wound) return undefined;
  w.award('beam', 0);
  w.end('won');
  return 'The beam swings out over the marsh: long, white, sure, once every ten heartbeats. Out past the bar the bell changes its note, and the dark shape of the schooner leans away from the shoal and into the deep channel. You sit down on the iron step and watch the light go round until the tide turns.';
}

const matches = (w: FictionWorld) => w.carried('tin');

const things: FictionThing[] = [
  // Causeway and yard
  { id: 'marsh', name: 'salt marsh', nouns: ['marsh', 'tide', 'water', 'sea'], adjectives: ['salt'], location: 'causeway', scenery: true,
    desc: 'Grey water creeps between the reeds, filling the channels one by one.' },
  { id: 'tower', name: 'lighthouse', nouns: ['lighthouse', 'tower', 'light'], adjectives: ['white'], location: 'yard', scenery: true,
    desc: 'Seventy feet of whitewashed stone. At the top, the lantern glass is dark.' },
  { id: 'mat', name: 'doormat', nouns: ['doormat', 'mat'], adjectives: ['coir'], location: 'yard', scenery: true,
    desc: 'A coir doormat, salt-stiff, in front of the cottage door.',
    before: {
      lookunder: (w) => revealKey(w),
      move: (w) => revealKey(w),
      pull: (w) => revealKey(w),
      take: (w) => revealKey(w),
      search: (w) => revealKey(w),
    } },
  { id: 'key', name: 'brass key', nouns: ['key'], adjectives: ['brass', 'small'], location: undefined, portable: true,
    desc: 'A small brass key, green at the bow.' },
  { id: 'door', name: 'cottage door', nouns: ['door'], adjectives: ['cottage', 'front', 'green'], location: 'yard', scenery: true,
    openable: true, open: false, locked: true, key: 'key',
    desc: (w) => `A green door, salt-blistered. It is ${w.thing('door').open ? 'open' : w.thing('door').locked ? 'shut and locked' : 'shut'}.` },

  // Cottage
  { id: 'table', name: 'table', nouns: ['table'], adjectives: ['kitchen', 'scrubbed'], location: 'cottage', scenery: true, supporter: true,
    desc: 'A scrubbed table, the keeper\'s logbook open on it.' },
  { id: 'log', name: 'logbook', nouns: ['logbook', 'log', 'book', 'entries', 'entry'], adjectives: ['keeper\'s', 'keepers'], location: 'table', portable: true,
    desc: 'A heavy logbook with a marbled cover. The last few entries are in a hurried hand.',
    readable: '"Nov 3. Oil low. Brought last cans down to the cellar, out of the frost.\nNov 4. Clockwork slipping. Took the crank to the boathouse bench to file the pawl.\nNov 5. Rowing over for the doctor. Spare key where it always is. Back before dark."\nThere are no more entries.' },
  { id: 'almanac', name: 'tide almanac', nouns: ['almanac', 'book', 'tables'], adjectives: ['tide', 'thin'], location: 'table', portable: true,
    desc: 'A thin paper-bound book of tide tables, swollen with damp.',
    readable: 'Columns of small figures. Someone has ringed tonight in pencil: high water, and the causeway covered until morning.' },
  { id: 'stove', name: 'stove', nouns: ['stove', 'range', 'mantel', 'mantelpiece'], adjectives: ['cold', 'iron'], location: 'cottage', scenery: true,
    desc: 'The stove is cold. A mantelpiece runs above it.' },
  { id: 'tin', name: 'tin of matches', nouns: ['tin', 'matches', 'match', 'matchbox'], adjectives: ['match'], location: 'cottage', portable: true,
    initial: 'A tin of matches sits on the mantel above the stove.',
    desc: 'A flat tin of strike-anywhere matches, still dry.',
    before: { light: () => 'You strike a match. It flares, smokes and dies. Better to light something with it.' } },
  { id: 'lantern', name: 'storm lantern', nouns: ['lantern'], adjectives: ['storm', 'hurricane'], location: 'cottage', portable: true,
    initial: 'A storm lantern hangs from a hook by the door.',
    desc: (w) => `A tin storm lantern with a glass chimney. It is ${w.thing('lantern').lit ? 'burning steadily' : 'unlit'}.`,
    before: {
      light: (w) => {
        const l = w.thing('lantern');
        if (l.lit) return 'It is already lit.';
        if (!matches(w)) return 'You have nothing to light it with.';
        l.lit = true;
        l.moved = true;
        w.award('lantern', 5);
        return 'You strike a match, lift the chimney and touch it to the wick. The storm lantern blooms with yellow light.';
      },
    } },
  { id: 'trapdoor', name: 'trapdoor', nouns: ['trapdoor', 'trap', 'hatch'], adjectives: ['trap'], location: 'cottage', scenery: true, openable: true, open: false,
    desc: (w) => `A square trapdoor with an iron ring. It is ${w.thing('trapdoor').open ? 'open, and a ladder goes down into darkness' : 'closed'}.` },
  { id: 'cot', name: 'cot', nouns: ['cot', 'bed'], adjectives: ['narrow'], location: 'cottage', scenery: true, desc: 'Neatly made. Nobody slept here last night.' },

  // Cellar
  { id: 'can', name: 'can of lamp oil', nouns: ['can', 'oil', 'paraffin'], adjectives: ['lamp', 'oil', 'tin'], location: 'cellar', portable: true,
    initial: 'One can of lamp oil stands apart from the empty barrels.',
    desc: (w) => (w.vars.oiled ? 'An empty oil can.' : 'A heavy can of lamp oil. It sloshes.'),
    before: {
      pour: (w, a) => pourOil(w, a.ind),
      // "put oil in lamp" means the oil, not the can.
      insert: (w, a) => (a.ind?.id === 'lamp' ? pourOil(w, a.ind) : undefined),
      take: (w) => {
        if (w.thing('can').location === 'player') return undefined;
        w.award('can', 5);
        return undefined;
      },
    } },
  { id: 'barrels', name: 'barrels', nouns: ['barrels', 'barrel', 'nets', 'net'], adjectives: ['empty'], location: 'cellar', scenery: true, desc: 'Empty, every one. The keeper kept the full can apart.' },

  // Shingle and boathouse
  { id: 'dinghy', name: 'dinghy', nouns: ['dinghy', 'boat', 'oars'], adjectives: ['upturned'], location: 'boathouse', scenery: true, desc: 'Upturned on trestles. The keeper took the other boat.' },
  { id: 'bench', name: 'workbench', nouns: ['workbench', 'bench', 'vice'], adjectives: ['work'], location: 'boathouse', scenery: true, supporter: true, desc: 'A scarred bench with a vice and a scatter of files.' },
  { id: 'crank', name: 'iron crank', nouns: ['crank', 'handle'], adjectives: ['iron', 'crank', 'winding'], location: 'bench', portable: true,
    desc: 'A bent iron crank handle, its pawl freshly filed.',
    before: {
      take: (w) => {
        if (w.carried('crank')) return undefined;
        w.award('crank', 5);
        return undefined;
      },
      turn: (w) => (w.location === 'watch' ? windClockwork(w) : 'You turn the crank in the air. Nothing happens.'),
      insert: (w, a) => (a.ind?.id === 'clockwork' ? windClockwork(w) : undefined),
    } },

  // Tower
  { id: 'stair', name: 'iron stair', nouns: ['stair', 'stairs', 'staircase'], adjectives: ['iron', 'spiral'], location: 'base', scenery: true, desc: 'It winds up into the dark.' },
  { id: 'clockwork', name: 'clockwork', nouns: ['clockwork', 'socket', 'weights', 'mechanism', 'machine'], adjectives: ['brass', 'winding'], location: 'watch', scenery: true,
    desc: (w) => (w.vars.wound ? 'The weights hang high and the brass gears tick round. The lens turns above.' : 'A brass mechanism the size of a cabinet. Its weights have run all the way down. The square winding socket is empty.'),
    before: {
      wind: (w) => windClockwork(w),
      turn: (w) => windClockwork(w),
      push: () => 'You push the gears; they move a tooth and stop.',
    } },
  { id: 'barometer', name: 'barometer', nouns: ['barometer', 'glass'], location: 'watch', scenery: true, desc: 'The needle points at STORMY, and has been thinking about going lower.' },
  { id: 'desk', name: 'desk', nouns: ['desk'], location: 'watch', scenery: true, desc: 'A sloped desk with nothing on it but a ring of old tea.' },
  { id: 'lens', name: 'great lens', nouns: ['lens', 'prisms', 'prism'], adjectives: ['great', 'glass'], location: 'lantern', scenery: true,
    desc: 'Rings of glass prisms stacked like a beehive taller than you, built to throw one small flame twenty miles.' },
  { id: 'lamp', name: 'wick lamp', nouns: ['lamp', 'wick', 'reservoir'], adjectives: ['wick', 'brass'], location: 'lantern', scenery: true,
    desc: (w) => `A brass lamp with three round wicks, set in the heart of the lens. ${w.vars.lampLit ? 'It burns with a hard white flame.' : w.vars.oiled ? 'The reservoir is full.' : 'Its reservoir is bone dry.'}`,
    before: {
      light: (w) => {
        if (w.vars.lampLit) return 'It is already burning.';
        if (!w.vars.oiled) return 'You hold a match to the wick. It chars and goes out: there is no oil in the reservoir.';
        if (!matches(w)) return 'You have nothing to light it with.';
        w.vars.lampLit = true;
        w.award('lamp', 10);
        const text = 'You strike a match and light the three wicks. The flame climbs, steadies and turns white, and the great lens fills with it.';
        const end = won(w);
        return end ? `${text}\n\n${end}` : `${text} But the lens stands still: one fixed glare, not the Saltmark's turning beam. No ship will know this light.`;
      },
      extinguish: () => 'Not tonight.',
      'pour:ind': (w, a) => (a.obj?.id === 'can' ? undefined : 'That would not burn.'),
    } },
  { id: 'telescope', name: 'telescope', nouns: ['telescope', 'spyglass', 'glass'], adjectives: ['brass'], location: 'gallery', scenery: true,
    desc: 'A brass telescope on a swivel, pointed out to sea.',
    before: {
      lookthrough: (w) => ship(w),
      search: (w) => ship(w),
      examine: () => undefined,
    } },
];

function ship(w: FictionWorld): string {
  w.award('ship', 5);
  return 'Out past the bar, a two-masted schooner runs before the wind, heading straight for the Saltmark shoal. Her bell is ringing for a light that isn\'t there.';
}

function revealKey(w: FictionWorld): string {
  const key = w.thing('key');
  if (key.location !== undefined) return 'There is nothing else under the mat.';
  w.move(key, 'yard');
  w.award('key', 5);
  return 'You lift the corner of the doormat. Underneath, pressed into the shells, is a small brass key.';
}

function pourOil(w: FictionWorld, into: FictionThing | undefined): string {
  if (w.vars.oiled) return 'The can is empty.';
  if (!into) return 'Pour it into what?';
  if (into.id !== 'lamp') return `That wouldn't help ${w.the(into)}.`;
  w.vars.oiled = true;
  w.award('oil', 5);
  return 'You fill the lamp\'s reservoir to the brass line. The wick drinks it up.';
}

function windClockwork(w: FictionWorld): string {
  if (w.location !== 'watch') return "You can't see any such thing.";
  if (w.vars.wound) return 'The clockwork is fully wound.';
  if (!w.carried('crank')) return 'The square socket needs a crank handle. Your fingers will not do.';
  w.vars.wound = true;
  w.award('wound', 10);
  const text = 'You fit the iron crank into the socket and wind. The weights climb the shaft, the pawl clicks on its new edge, and overhead the great lens begins, slowly, to turn.';
  const end = won(w);
  return end ? `${text}\n\n${end}` : `${text} It turns dark: there is no flame in it.`;
}

export const saltmarkStory: FictionStory = {
  title: 'Fresnel',
  intro:
    'The relief boat is three days late, the keeper rowed out for the doctor and has not come back, and the Saltmark light has been dark since dusk. Somewhere past the bar a ship\'s bell is ringing. You came out along the causeway to find out why.',
  byline: 'An interactive fragment. Natyalipi classic terminal series, release 1.\nType HELP if you are stuck.',
  start: 'causeway',
  maxScore: 50,
  rooms: [
    { id: 'causeway', name: 'Causeway', exits: { north: 'yard', south: { to: 'causeway', when: () => false, blocked: 'The tide has the road. There is no going back now.' } },
      desc: 'A spine of wet stones runs north across the salt marsh to the lighthouse island. The tide is coming in on both sides, and south, the road back to the village is already under water.' },
    { id: 'yard', name: 'Lighthouse Yard', exits: { north: 'base', east: { to: 'cottage', door: 'door' }, in: { to: 'cottage', door: 'door' }, west: 'shingle', south: 'causeway' },
      desc: (w) => `A walled yard of crushed shells. The white tower rises to the north; the keeper's cottage squats to the east, its green door ${w.thing('door').open ? 'standing open' : 'shut'} behind a doormat. A path drops west to the shingle. The causeway is south.` },
    { id: 'cottage', name: "Keeper's Cottage", exits: { west: 'yard', out: 'yard', down: { to: 'cellar', door: 'trapdoor' } },
      desc: (w) => `One room: a cold stove, a narrow cot, a scrubbed table. A trapdoor in the floor is ${w.thing('trapdoor').open ? 'open' : 'closed'}. The door out is west.` },
    { id: 'cellar', name: 'Cellar', dark: true, exits: { up: 'cottage' },
      desc: 'Damp brick, a smell of tar. Old nets and a row of barrels line the walls. A ladder goes up.' },
    { id: 'shingle', name: 'Shingle', exits: { east: 'yard', north: 'boathouse', west: { to: 'shingle', when: () => false, blocked: 'The breakers would have you off your feet.' } },
      desc: 'A steep beach of grey stones that roar as each wave drags back. A boathouse leans at the top of the shingle to the north. The yard is east.' },
    { id: 'boathouse', name: 'Boathouse', exits: { south: 'shingle', out: 'shingle' },
      desc: 'Tarred planks and the smell of rope. An upturned dinghy sits on trestles beside a workbench. The shingle is south.' },
    { id: 'base', name: 'Tower Base', exits: { up: 'watch', south: 'yard', out: 'yard' },
      desc: 'The tower\'s ground floor, round and bare, smelling of paraffin. An iron stair spirals up. The yard is south.' },
    { id: 'watch', name: 'Watch Room', exits: { up: 'lantern', down: 'base' },
      desc: 'Just under the lantern: a desk, a barometer, and the brass clockwork that turns the great lens above. The stair goes on up to the lantern and down to the base.' },
    { id: 'lantern', name: 'Lantern Room', exits: { down: 'watch', out: 'gallery' },
      desc: 'Glass on every side and the wind loud against it. The great lens stands in the middle, round a brass wick lamp. A low door leads out onto the gallery.' },
    { id: 'gallery', name: 'Gallery', exits: { in: 'lantern' },
      desc: 'An iron walkway round the top of the tower, wet with spray. The marsh is all water now. A brass telescope is bolted to the rail.' },
  ],
  things,
  everyTurn: (w) => {
    if (w.over) return undefined;
    const m = w.moves;
    if (m === 30) return 'Far off, the ship\'s bell rings again. Closer.';
    if (m === 80) return 'The bell is clearer now. You can hear the slap of canvas between its strokes.';
    if (m === 130) return 'The bell is close, too close, and ringing without stopping.';
    if (m >= SHIP_DEADLINE) {
      w.end('lost');
      return 'Out past the bar there is a long splintering groan, and the bell stops. The Saltmark light stayed dark.';
    }
    return undefined;
  },
  help: 'Light the Saltmark before the ship reaches the shoal. Read what the keeper left behind. Useful verbs: LOOK, EXAMINE, TAKE, DROP, OPEN, UNLOCK, LIGHT, POUR, WIND, LOOK UNDER, LOOK THROUGH, INVENTORY, UNDO, SAVE, RESTORE. Directions: N, S, E, W, UP, DOWN, IN, OUT.',
  walkthrough: [
    'north', 'look under mat', 'take key', 'unlock door with key', 'open door', 'east', 'read logbook', 'take lantern', 'take tin', 'light lantern',
    'open trapdoor', 'down', 'take can', 'up', 'west', 'west', 'north', 'take crank', 'south', 'east', 'north', 'up', 'up',
    'pour oil into lamp', 'light lamp', 'out', 'look through telescope', 'in', 'down', 'wind clockwork',
  ],
};
