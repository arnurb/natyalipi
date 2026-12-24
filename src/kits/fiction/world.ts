/**
 * Parser interactive fiction: a world of rooms and things, a two-word-and-up
 * parser in the 1980s home-computer tradition, and a turn runner with undo,
 * save and restore. A story is plain data plus hooks; the runner turns a line
 * the player typed into the text that comes back.
 *
 * This is a rational reconstruction of what a text adventure interpreter does
 * for the player (status line, prompt, parser replies, undo, save), not of any
 * story file format: stories are TypeScript objects, not compiled bytecode.
 */

export type FictionDir = 'north' | 'south' | 'east' | 'west' | 'northeast' | 'northwest' | 'southeast' | 'southwest' | 'up' | 'down' | 'in' | 'out';

/** Text that may depend on the world when it is shown. */
export type FictionProse = string | ((w: FictionWorld) => string);

export interface FictionExit {
  to: string;
  /** A door thing that must be open to pass. */
  door?: string;
  /** The way is open only when this holds. */
  when?: (w: FictionWorld) => boolean;
  /** Said when the way is shut. */
  blocked?: FictionProse;
}

export interface FictionRoom {
  id: string;
  name: string;
  desc: FictionProse;
  /** Needs a light to see in. */
  dark?: boolean;
  exits: Partial<Record<FictionDir, string | FictionExit>>;
  /** Runs before the default action while the player is here; a string stops it. */
  before?: (w: FictionWorld, a: FictionAction) => string | undefined;
  /** Mutable flag: has the player been here (for brief room descriptions). */
  visited?: boolean;
}

export interface FictionThing {
  id: string;
  /** Short name with no article: "brass lantern". */
  name: string;
  /** Words the parser takes for it: nouns first, then any adjectives. */
  nouns: string[];
  adjectives?: string[];
  /** Where it is: a room id, a thing id, or 'player'. undefined is nowhere (not yet in play). */
  location: string | undefined;
  desc?: FictionProse;
  /** Shown in the room description until the thing is first moved. */
  initial?: FictionProse;
  portable?: boolean;
  /** Part of the room: not listed, cannot be taken. */
  scenery?: boolean;
  container?: boolean;
  supporter?: boolean;
  openable?: boolean;
  open?: boolean;
  locked?: boolean;
  /** Thing id that locks and unlocks it. */
  key?: string;
  lit?: boolean;
  readable?: FictionProse;
  /** Has the player taken it yet. */
  moved?: boolean;
  /** Article for the name; default "a"/"an". Use "some" or "the" when it reads better. */
  article?: string;
  /** Per-verb overrides: a string replaces the default reply; undefined carries on. */
  before?: Partial<Record<string, (w: FictionWorld, a: FictionAction) => string | undefined>>;
  /** Free state for the story. */
  vars?: Record<string, number | string | boolean>;
}

export interface FictionAction {
  verb: string;
  /** Direct object. */
  obj?: FictionThing;
  /** Indirect object (after a preposition). */
  ind?: FictionThing;
  dir?: FictionDir;
  /** Did the player type "all". */
  all?: boolean;
}

export interface FictionStory {
  title: string;
  /** Shown once, above the first room. */
  intro: string;
  /** Banner lines under the intro: "An interactive fable", release, and so on. */
  byline?: string;
  start: string;
  rooms: FictionRoom[];
  things: FictionThing[];
  maxScore: number;
  /** Before every default action, anywhere. */
  before?: (w: FictionWorld, a: FictionAction) => string | undefined;
  /** After each counted turn: the world's own clock (tides, a ship, a candle burning down). */
  everyTurn?: (w: FictionWorld) => string | undefined;
  /** Help text for HELP / HINT. */
  help?: FictionProse;
  /** Commands that solve the story, for attract mode and tests. */
  walkthrough?: string[];
  /** Extra grammar lines, tried before the built-in ones. */
  grammar?: FictionGrammarLine[];
}

/** "take {o}", "put {o} in {i}", "go {d}". A pattern word with '/' means any of them. */
export type FictionGrammarLine = [pattern: string, verb: string];

export const FICTION_DIRS: Record<string, FictionDir> = {
  n: 'north', north: 'north', s: 'south', south: 'south', e: 'east', east: 'east', w: 'west', west: 'west',
  ne: 'northeast', northeast: 'northeast', nw: 'northwest', northwest: 'northwest',
  se: 'southeast', southeast: 'southeast', sw: 'southwest', southwest: 'southwest',
  u: 'up', up: 'up', upstairs: 'up', d: 'down', down: 'down', downstairs: 'down', in: 'in', inside: 'in', out: 'out', outside: 'out',
};

/** Built-in grammar, most specific first. */
export const FICTION_GRAMMAR: FictionGrammarLine[] = [
  ['look', 'look'], ['l', 'look'],
  ['look at/to {o}', 'examine'], ['examine/x/inspect/check/describe {o}', 'examine'],
  ['look in/inside/into {o}', 'search'], ['search {o}', 'search'],
  ['look under/beneath/below {o}', 'lookunder'],
  ['look through/out {o}', 'lookthrough'],
  ['take/get/grab/carry {o} from/off/out {i}', 'take'], ['pick up {o}', 'take'], ['pick {o} up', 'take'], ['take/get/grab/carry {o}', 'take'],
  ['put/place/drop {o} in/into/inside {i}', 'insert'], ['insert {o} in/into {i}', 'insert'],
  ['put/place/set {o} on/onto/upon {i}', 'puton'], ['put/set {o} down', 'drop'], ['put down {o}', 'drop'], ['drop/discard {o}', 'drop'],
  ['open {o} with {i}', 'unlock'], ['unlock {o} with {i}', 'unlock'], ['unlock {o}', 'unlock'], ['lock {o} with {i}', 'lock'], ['lock {o}', 'lock'],
  ['open {o}', 'open'], ['close/shut {o}', 'close'],
  ['read {o}', 'read'],
  ['light/ignite/kindle {o} with {i}', 'light'], ['light/ignite/kindle {o}', 'light'], ['strike {o}', 'light'],
  ['turn/switch on {o}', 'light'], ['turn/switch {o} on', 'light'],
  ['turn/switch off {o}', 'extinguish'], ['turn/switch {o} off', 'extinguish'], ['extinguish/douse/snuff {o}', 'extinguish'], ['blow out {o}', 'extinguish'],
  ['wind/crank {o} with {i}', 'wind'], ['wind/crank {o}', 'wind'], ['wind up {o}', 'wind'], ['turn {o} with {i}', 'wind'], ['turn/rotate {o}', 'turn'],
  ['pour/empty {o} in/into/on/onto {i}', 'pour'], ['fill {i} with {o}', 'pour'], ['pour/empty {o}', 'pour'],
  ['move/lift/shift/raise {o}', 'move'], ['push/press/shove {o}', 'push'], ['pull/tug/yank {o}', 'pull'],
  ['enter {o}', 'enter'], ['climb {o}', 'climb'], ['go in/into {o}', 'enter'],
  ['go/walk/run/head {d}', 'go'], ['{d}', 'go'],
  ['eat {o}', 'eat'], ['drink {o}', 'drink'], ['wear {o}', 'wear'], ['ring {o}', 'ring'], ['give {o} to {i}', 'give'],
  ['touch/feel/rub {o}', 'touch'], ['smell/sniff {o}', 'smell'], ['smell', 'smell'], ['listen to {o}', 'listen'], ['listen', 'listen'],
  ['break/smash/hit/attack/kick {o}', 'attack'],
  ['inventory/i/inv', 'inventory'], ['wait/z', 'wait'], ['sleep', 'sleep'], ['jump', 'jump'], ['sing', 'sing'], ['swim', 'swim'],
  ['again/g', 'again'], ['undo', 'undo'], ['save', 'save'], ['restore/load', 'restore'], ['restart', 'restart'], ['quit/q', 'quit'],
  ['score', 'score'], ['help/hint/hints/about', 'help'], ['verbose', 'verbose'], ['brief', 'brief'], ['xyzzy/plugh', 'magic'],
];

/** Commands that do not use up a move. */
const META = new Set(['again', 'undo', 'save', 'restore', 'restart', 'quit', 'score', 'help', 'verbose', 'brief', 'inventory', 'look', 'examine']);
const ARTICLES = new Set(['a', 'an', 'the', 'some', 'my']);

interface Pending {
  line: string;
  phrase: string;
  candidates: FictionThing[];
}

/** What the runner remembers between turns, for undo and save. */
interface Snapshot {
  location: string;
  moves: number;
  score: number;
  awarded: string[];
  over: 'won' | 'lost' | undefined;
  vars: Record<string, number | string | boolean>;
  things: Record<string, Omit<FictionThing, 'before' | 'desc' | 'initial' | 'readable'>>;
  rooms: Record<string, boolean>;
}

export class FictionWorld {
  readonly story: FictionStory;
  readonly rooms = new Map<string, FictionRoom>();
  readonly things = new Map<string, FictionThing>();
  location = '';
  moves = 0;
  score = 0;
  over: 'won' | 'lost' | undefined;
  verbose = true;
  /** FictionStory-wide variables. */
  vars: Record<string, number | string | boolean> = {};
  private awarded = new Set<string>();
  private readonly undoStack: string[] = [];
  private readonly initial: string;
  private it: FictionThing | undefined;
  private lastLine = '';
  private pending: Pending | undefined;
  private forced: { phrase: string; thing: FictionThing } | undefined;
  private readonly vocab = new Set<string>();
  private readonly grammar: { words: string[][]; verb: string }[];
  /** Text of the last SAVE, so RESTORE works with no storage. Games may persist it. */
  saved: string | undefined;

  constructor(story: FictionStory) {
    this.story = story;
    // Copies, so two worlds of one story (a restart, a test, the landing tile) never share state.
    for (const r of story.rooms) this.rooms.set(r.id, { ...r });
    for (const t of story.things) this.things.set(t.id, { ...t, vars: t.vars ? { ...t.vars } : undefined });
    this.grammar = [...(story.grammar ?? []), ...FICTION_GRAMMAR].map(([p, verb]) => ({ words: p.split(' ').map((w) => w.split('/')), verb }));
    for (const g of this.grammar) for (const alts of g.words) for (const w of alts) if (!w.startsWith('{')) this.vocab.add(w);
    for (const k of Object.keys(FICTION_DIRS)) this.vocab.add(k);
    for (const t of story.things) for (const w of [...t.nouns, ...(t.adjectives ?? [])]) this.vocab.add(w);
    for (const w of ['all', 'everything', 'it', 'them', 'and', 'then', 'with', 'to', 'from', 'of', 'at']) this.vocab.add(w);
    this.location = story.start;
    this.initial = this.snapshot();
  }

  // ---- queries ------------------------------------------------------------

  get room(): FictionRoom {
    return this.rooms.get(this.location)!;
  }

  thing(id: string): FictionThing {
    const t = this.things.get(id);
    if (!t) throw new Error(`no thing ${id}`);
    return t;
  }

  carried(t: FictionThing | string): boolean {
    const thing = typeof t === 'string' ? this.thing(t) : t;
    return this.holderChain(thing).includes('player');
  }

  /** The chain of locations from a thing outward: [box, table, kitchen]. */
  private holderChain(t: FictionThing): string[] {
    const chain: string[] = [];
    let loc = t.location;
    while (loc !== undefined && chain.length < 16) {
      chain.push(loc);
      const holder = this.things.get(loc);
      loc = holder?.location;
    }
    return chain;
  }

  /** Things directly in a place (a room, a thing, or 'player'). */
  contents(place: string): FictionThing[] {
    return [...this.things.values()].filter((t) => t.location === place);
  }

  /** Can things inside this one be seen and reached. */
  private openTo(t: FictionThing): boolean {
    return t.supporter === true || (t.container === true && (t.open === true || t.openable !== true));
  }

  /** Everything the player can see and touch right now. */
  scope(): FictionThing[] {
    const out: FictionThing[] = [];
    const add = (place: string) => {
      for (const t of this.contents(place)) {
        out.push(t);
        if (this.openTo(t)) add(t.id);
      }
    };
    add('player');
    if (!this.isDark()) add(this.location);
    return out;
  }

  /** Is there a lit light source here or in hand. */
  isDark(): boolean {
    if (!this.room.dark) return false;
    const lit = (place: string): boolean =>
      this.contents(place).some((t) => t.lit || (this.openTo(t) && lit(t.id)));
    return !lit('player') && !lit(this.location);
  }

  /** "a brass lantern", "some lamp oil". */
  a(t: FictionThing): string {
    const art = t.article ?? (/^[aeiou]/i.test(t.name) ? 'an' : 'a');
    return art ? `${art} ${t.name}` : t.name;
  }

  the(t: FictionThing): string {
    return t.article === '' ? t.name : `the ${t.name}`;
  }

  prose(p: FictionProse | undefined): string {
    return p === undefined ? '' : typeof p === 'string' ? p : p(this);
  }

  /** Put a thing somewhere (room, thing, 'player', or undefined to take it out of play). */
  move(t: FictionThing | string, to: string | undefined): void {
    const thing = typeof t === 'string' ? this.thing(t) : t;
    thing.location = to;
  }

  /** Award points once per key. */
  award(key: string, points: number): void {
    if (this.awarded.has(key)) return;
    this.awarded.add(key);
    this.score += points;
  }

  hasAwarded(key: string): boolean {
    return this.awarded.has(key);
  }

  /** End the story. The view shows the result and offers restart, restore and undo. */
  end(result: 'won' | 'lost'): void {
    this.over = result;
  }

  // ---- turns --------------------------------------------------------------

  /** The opening text: intro, byline and the first room. */
  opening(): string {
    const parts = [this.story.intro, '', this.story.title.toUpperCase()];
    if (this.story.byline) parts.push(this.story.byline);
    parts.push('', this.describeRoom(true));
    this.room.visited = true;
    return parts.join('\n');
  }

  /** Run one typed line. Returns the reply text (may hold several paragraphs). */
  command(line: string): string {
    const clean = line.toLowerCase().replace(/[^a-z0-9 .,'-]/g, ' ').trim();
    if (!clean) return 'I beg your pardon?';
    if (this.over && !/^(undo|restart|restore|load|quit|q)$/.test(clean)) {
      return 'The story is over. Type RESTART, RESTORE or UNDO.';
    }
    // Chains: "take lamp. n" and "take lamp then go north".
    const parts = clean.split(/\s*(?:\.|,? then )\s*/).filter(Boolean);
    const out: string[] = [];
    for (const p of parts) {
      out.push(this.one(p));
      if (this.over) break;
    }
    return out.join('\n\n');
  }

  private one(line: string): string {
    // A reply to "Which do you mean...?"
    if (this.pending) {
      const p = this.pending;
      this.pending = undefined;
      const pick = this.answer(line.split(/\s+/), p.candidates);
      if (pick.length === 1) {
        this.forced = { phrase: p.phrase, thing: pick[0]! };
        try {
          return this.one(p.line);
        } finally {
          this.forced = undefined;
        }
      }
    }
    let words = line.split(/\s+/).filter((w) => !ARTICLES.has(w));
    if (words[0] === 'again' || words[0] === 'g') {
      if (!this.lastLine) return "You can hardly repeat that.";
      words = this.lastLine.split(' ');
    }
    const unknown = words.find((w) => !this.vocab.has(w) && !/^\d+$/.test(w));
    if (unknown) return `I don't know the word "${unknown}".`;

    for (const g of this.grammar) {
      const m = this.match(g.words, words);
      if (!m) continue;
      const text = this.run(g.verb, m, words.join(' '));
      return text;
    }
    return /^(go|walk|run)$/.test(words[0] ?? '') ? 'Which way?' : `That's not a sentence I recognise.`;
  }

  /** Try a grammar line against words; returns slot texts or undefined. */
  private match(pattern: string[][], words: string[]): Record<string, string[]> | undefined {
    const slots: Record<string, string[]> = {};
    const go = (pi: number, wi: number): boolean => {
      if (pi === pattern.length) return wi === words.length;
      const alts = pattern[pi]!;
      const slot = alts[0]!.match(/^\{(\w)\}$/)?.[1];
      if (!slot) {
        if (wi < words.length && alts.includes(words[wi]!)) return go(pi + 1, wi + 1);
        return false;
      }
      if (slot === 'd') {
        if (wi < words.length && FICTION_DIRS[words[wi]!]) {
          slots.d = [words[wi]!];
          return go(pi + 1, wi + 1);
        }
        return false;
      }
      // A noun phrase: one or more words, as few as let the rest match.
      for (let end = wi + 1; end <= words.length; end++) {
        slots[slot] = words.slice(wi, end);
        if (go(pi + 1, end)) return true;
      }
      return false;
    };
    return go(0, 0) ? slots : undefined;
  }

  /** Candidates that a reply to "Which do you mean...?" picks out. An adjective alone will do: "iron", "the iron one". */
  private answer(phrase: string[], candidates: FictionThing[]): FictionThing[] {
    const words = phrase.filter((w) => !ARTICLES.has(w) && w !== 'one');
    if (words.length === 0) return [];
    return candidates.filter((t) => words.every((w) => t.nouns.includes(w) || t.adjectives?.includes(w)));
  }

  /** Things in `pool` that a noun phrase names. */
  private resolve(phrase: string[], pool: FictionThing[]): FictionThing[] {
    const words = phrase.filter((w) => !ARTICLES.has(w));
    if (words.length === 1 && (words[0] === 'it' || words[0] === 'them')) return this.it && pool.includes(this.it) ? [this.it] : [];
    const hits = pool.filter((t) => {
      const known = new Set([...t.nouns, ...(t.adjectives ?? [])]);
      return words.every((w) => known.has(w)) && words.some((w) => t.nouns.includes(w));
    });
    return hits;
  }

  private run(verb: string, slots: Record<string, string[]>, line: string): string {
    const scope = this.scope();
    const a: FictionAction = { verb };
    if (slots.d) a.dir = FICTION_DIRS[slots.d[0]!];
    const objOf = (key: 'o' | 'i'): FictionThing | string | undefined => {
      const phrase = slots[key];
      if (!phrase) return undefined;
      if (key === 'o' && (phrase[0] === 'all' || phrase[0] === 'everything')) {
        a.all = true;
        return undefined;
      }
      if (this.forced && this.forced.phrase === phrase.join(' ')) return this.forced.thing;
      let hits = this.resolve(phrase, scope);
      if (hits.length === 0) {
        if (this.isDark()) return "It's too dark to see.";
        return "You can't see any such thing.";
      }
      // Prefer what is held for drop/insert/pour, what is not held for take.
      if (hits.length > 1) {
        const held = hits.filter((t) => this.carried(t));
        const loose = hits.filter((t) => !this.carried(t));
        if (['drop', 'insert', 'puton', 'pour', 'give', 'wear', 'eat'].includes(verb) && held.length === 1) hits = held;
        else if (verb === 'take' && loose.length === 1) hits = loose;
      }
      if (hits.length > 1) {
        this.pending = { line, phrase: phrase.join(' '), candidates: hits };
        const names = hits.map((t) => this.the(t));
        return `Which do you mean, ${names.slice(0, -1).join(', ')} or ${names.at(-1)}?`;
      }
      return hits[0];
    };
    const o = objOf('o');
    if (typeof o === 'string') return o;
    const i = objOf('i');
    if (typeof i === 'string') return i;
    a.obj = o;
    a.ind = i;
    if (a.obj) this.it = a.obj;

    const meta = META.has(verb);
    if (!meta) this.pushUndo();
    if (verb !== 'undo') this.lastLine = line;

    const reply = this.perform(a);
    if (meta || verb === 'undo') return reply;
    this.moves++;
    const tick = this.story.everyTurn?.(this);
    return tick ? `${reply}\n\n${tick}` : reply;
  }

  /** Hooks, then the default behaviour. */
  perform(a: FictionAction): string {
    if (a.all) return this.doAll(a);
    const hooks = [
      () => this.story.before?.(this, a),
      () => this.room.before?.(this, a),
      () => (a.obj ? a.obj.before?.[a.verb]?.(this, a) : undefined),
      () => (a.ind ? a.ind.before?.[`${a.verb}:ind`]?.(this, a) : undefined),
    ];
    for (const h of hooks) {
      const r = h();
      if (r !== undefined) return r;
    }
    return this.standard(a);
  }

  private doAll(a: FictionAction): string {
    if (a.verb !== 'take' && a.verb !== 'drop') return "You can't use \"all\" with that verb.";
    const pool =
      a.verb === 'take'
        ? this.scope().filter((t) => !this.carried(t) && t.portable && !t.scenery)
        : this.contents('player');
    if (pool.length === 0) return a.verb === 'take' ? 'There is nothing here to take.' : 'You are empty-handed.';
    return pool.map((t) => `${t.name}: ${this.perform({ verb: a.verb, obj: t })}`).join('\n');
  }

  /** Default replies, the same in every story. */
  standard(a: FictionAction): string {
    const o = a.obj;
    const need = (what = 'What do you want to do that to?') => what;
    switch (a.verb) {
      case 'look':
        return this.describeRoom(true);
      case 'go':
        return this.go(a.dir!);
      case 'enter':
        return this.go('in');
      case 'inventory': {
        const held = this.contents('player');
        if (held.length === 0) return 'You are empty-handed.';
        return ['You are carrying:', ...held.map((t) => `  ${this.a(t)}${t.lit ? ' (providing light)' : ''}${this.inside(t, '    ')}`)].join('\n');
      }
      case 'examine': {
        if (!o) return need('What do you want to examine?');
        let text = this.prose(o.desc) || `You see nothing special about ${this.the(o)}.`;
        if (o.container || o.supporter) text += this.inside(o, ' ', true);
        return text;
      }
      case 'search':
        if (!o) return need();
        if (o.container && o.openable && !o.open) return `${cap(this.the(o))} is closed.`;
        return this.inside(o, '', true).trim() || `There is nothing ${o.supporter ? 'on' : 'in'} ${this.the(o)}.`;
      case 'lookunder':
        return 'You find nothing of interest.';
      case 'lookthrough':
        return o ? `You can't see through ${this.the(o)}.` : need();
      case 'take': {
        if (!o) return need('What do you want to take?');
        if (o.location === 'player') return 'You already have that.';
        if (o.scenery || !o.portable) return o.scenery ? "That's hardly portable." : "You can't take that.";
        this.move(o, 'player');
        o.moved = true;
        return 'Taken.';
      }
      case 'drop':
        if (!o) return need('What do you want to drop?');
        if (!this.carried(o)) return "You aren't carrying that.";
        this.move(o, this.location);
        return 'Dropped.';
      case 'insert':
      case 'puton': {
        if (!o || !a.ind) return need();
        if (!this.carried(o)) return `You aren't holding ${this.the(o)}.`;
        if (o === a.ind) return "You can't put something inside itself.";
        const into = a.verb === 'insert';
        if (into && !a.ind.container) return `You can't put things in ${this.the(a.ind)}.`;
        if (!into && !a.ind.supporter) return `You can't put things on ${this.the(a.ind)}.`;
        if (into && a.ind.openable && !a.ind.open) return `${cap(this.the(a.ind))} is closed.`;
        this.move(o, a.ind.id);
        return `You put ${this.the(o)} ${into ? 'in' : 'on'} ${this.the(a.ind)}.`;
      }
      case 'open':
        if (!o) return need('What do you want to open?');
        if (!o.openable) return `You can't open ${this.the(o)}.`;
        if (o.open) return "It's already open.";
        if (o.locked) return "It's locked.";
        o.open = true;
        return o.container && this.contents(o.id).length > 0 ? `You open ${this.the(o)}, revealing ${this.list(this.contents(o.id))}.` : 'Opened.';
      case 'close':
        if (!o) return need('What do you want to close?');
        if (!o.openable) return `You can't close ${this.the(o)}.`;
        if (!o.open) return "It's already closed.";
        o.open = false;
        return 'Closed.';
      case 'unlock':
      case 'lock': {
        if (!o) return need();
        if (!o.key) return `You can't ${a.verb} ${this.the(o)}.`;
        if (a.verb === 'unlock' && !o.locked) return "It isn't locked.";
        if (a.verb === 'lock' && o.locked) return "It's already locked.";
        if (a.verb === 'lock' && o.open) return "You'll have to close it first.";
        const key = a.ind ?? this.contents('player').find((t) => t.id === o.key);
        if (!key) return `What do you want to ${a.verb} ${this.the(o)} with?`;
        if (key.id !== o.key) return `${cap(this.the(key))} doesn't fit.`;
        if (!this.carried(key)) return `You aren't holding ${this.the(key)}.`;
        o.locked = a.verb === 'lock';
        return a.verb === 'unlock' ? `You unlock ${this.the(o)} with ${this.the(key)}.` : `You lock ${this.the(o)}.`;
      }
      case 'read':
        if (!o) return need('What do you want to read?');
        return this.prose(o.readable) || `There's nothing written on ${this.the(o)}.`;
      case 'light':
        return o ? `You can't light ${this.the(o)}.` : need();
      case 'extinguish':
        if (!o) return need();
        if (!o.lit) return "It isn't lit.";
        o.lit = false;
        return `${cap(this.the(o))} goes out.`;
      case 'wind':
      case 'turn':
        return o ? `Turning ${this.the(o)} achieves nothing.` : need();
      case 'pour':
        return o ? `You can't pour ${this.the(o)}.` : need();
      case 'move':
      case 'push':
      case 'pull':
        if (!o) return need();
        return o.portable ? `Moving ${this.the(o)} reveals nothing.` : "It won't budge.";
      case 'climb':
        return "You can't climb that.";
      case 'eat':
        return "That's plainly inedible.";
      case 'drink':
        return "You can't drink that.";
      case 'wear':
        return "You can't wear that.";
      case 'ring':
        return 'Nothing happens.';
      case 'give':
        return 'There is no one here to give it to.';
      case 'touch':
        return 'You feel nothing unexpected.';
      case 'smell':
        return 'Salt, mostly.';
      case 'listen':
        return 'You hear the wind and the water.';
      case 'attack':
        return 'Violence is not the answer here.';
      case 'wait':
        return 'Time passes.';
      case 'sleep':
        return "You're far too restless to sleep.";
      case 'jump':
        return 'You jump on the spot, fruitlessly.';
      case 'sing':
        return 'Your singing is abominable.';
      case 'swim':
        return 'The water is far too cold.';
      case 'magic':
        return 'A hollow voice says "Fool."';
      case 'score':
        return `Your score is ${this.score} of a possible ${this.story.maxScore}, in ${this.moves} move${this.moves === 1 ? '' : 's'}.`;
      case 'help':
        return this.prose(this.story.help) || 'Explore, examine everything, and try things.';
      case 'verbose':
        this.verbose = true;
        return 'Full room descriptions, always.';
      case 'brief':
        this.verbose = false;
        return 'Full descriptions only on a first visit.';
      case 'undo':
        return this.undo() ? '[Previous turn undone.]' : '[You cannot undo any further.]';
      case 'save':
        this.saved = this.snapshot();
        return 'Saved.';
      case 'restore':
        if (!this.saved) return 'There is no saved game.';
        this.load(this.saved);
        return `Restored.\n\n${this.describeRoom(true)}`;
      case 'restart':
        this.load(this.initial);
        this.undoStack.length = 0;
        for (const r of this.rooms.values()) r.visited = false;
        return this.opening();
      case 'quit':
        this.over ??= 'lost';
        return 'Thanks for playing. Type RESTART to begin again.';
      default:
        return "You can't do that here.";
    }
  }

  private go(dir: FictionDir): string {
    const exit = this.room.exits[dir];
    if (!exit) return this.isDark() ? 'You stumble into something in the dark.' : "You can't go that way.";
    const e: FictionExit = typeof exit === 'string' ? { to: exit } : exit;
    if (e.door) {
      const door = this.thing(e.door);
      if (!door.open) return `${cap(this.the(door))} is closed.`;
    }
    if (e.when && !e.when(this)) return this.prose(e.blocked) || "You can't go that way.";
    this.location = e.to;
    const first = !this.room.visited;
    this.room.visited = true;
    return this.describeRoom(first || this.verbose);
  }

  /** FictionRoom name, description and what is lying about. */
  describeRoom(full: boolean): string {
    if (this.isDark()) return 'Darkness\nIt is pitch dark here. You can feel the walls, but see nothing.';
    const r = this.room;
    const parts = [r.name];
    if (full) parts.push(this.prose(r.desc));
    const notes: string[] = [];
    const plain: FictionThing[] = [];
    for (const t of this.contents(this.location)) {
      if (t.scenery) {
        if ((t.container || t.supporter) && this.openTo(t) && this.contents(t.id).length > 0) {
          notes.push(`${t.supporter ? 'On' : 'In'} ${this.the(t)} you can see ${this.list(this.contents(t.id))}.`);
        }
        continue;
      }
      if (!t.moved && t.initial) notes.push(this.prose(t.initial));
      else plain.push(t);
    }
    if (plain.length) notes.push(`You can see ${this.list(plain)} here.`);
    if (notes.length) parts.push(notes.join(' '));
    return parts.join('\n');
  }

  /** "a key, a rope and some oil". */
  list(things: FictionThing[]): string {
    const names = things.map((t) => this.a(t) + (t.lit ? ' (lit)' : ''));
    if (names.length <= 1) return names[0] ?? 'nothing';
    return `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
  }

  private inside(t: FictionThing, indent: string, sentence = false): string {
    if (!(t.container || t.supporter) || !this.openTo(t)) return '';
    const c = this.contents(t.id);
    if (c.length === 0) return '';
    if (sentence) return ` ${t.supporter ? 'On' : 'In'} ${this.the(t)} you can see ${this.list(c)}.`;
    return c.map((x) => `\n${indent}${this.a(x)}`).join('');
  }

  // ---- undo, save, restore ------------------------------------------------

  snapshot(): string {
    const things: Snapshot['things'] = {};
    for (const t of this.things.values()) {
      const { before: _b, desc: _d, initial: _i, readable: _r, ...data } = t;
      things[t.id] = JSON.parse(JSON.stringify(data)) as Snapshot['things'][string];
    }
    const rooms: Record<string, boolean> = {};
    for (const r of this.rooms.values()) rooms[r.id] = r.visited === true;
    const s: Snapshot = { location: this.location, moves: this.moves, score: this.score, awarded: [...this.awarded], over: this.over, vars: { ...this.vars }, things, rooms };
    return JSON.stringify(s);
  }

  load(text: string): void {
    const s = JSON.parse(text) as Snapshot;
    this.location = s.location;
    this.moves = s.moves;
    this.score = s.score;
    this.awarded = new Set(s.awarded);
    this.over = s.over;
    this.vars = { ...s.vars };
    for (const t of this.things.values()) {
      const data = s.things[t.id];
      if (!data) continue;
      // Clear optional state that the snapshot did not have (JSON drops undefined).
      for (const k of ['location', 'open', 'locked', 'lit', 'moved', 'vars'] as const) delete t[k];
      Object.assign(t, data);
    }
    for (const r of this.rooms.values()) r.visited = s.rooms[r.id] ?? false;
    this.pending = undefined;
  }

  private pushUndo(): void {
    this.undoStack.push(this.snapshot());
    if (this.undoStack.length > 64) this.undoStack.shift();
  }

  private undo(): boolean {
    const s = this.undoStack.pop();
    if (!s) return false;
    this.load(s);
    return true;
  }
}

function cap(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
