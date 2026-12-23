import { type Mode, type Rule, rule } from './rules';
import type { NamedCode } from './sounds';

/**
 * The puzzles. Every word is real Sanskrit and every reference solution is one
 * of Pāṇini's own rules, cut down to what the machine can say. Where the cut
 * matters the level's note says so. Tests run each solution over its words.
 */
export interface Word {
  /** IAST, with + where words meet and - where a suffix joins. */
  from: string;
  to: string;
  gloss: string;
}

/** A real sūtra: its number, text and roman text. */
export interface Source {
  ref: string;
  text: string;
  iast: string;
}

export interface Level {
  chapter: 1 | 2 | 3;
  name: string;
  brief: string;
  mode: Mode;
  slots: number;
  words: Word[];
  /** Parts of a rule beyond target, before and put. */
  fields: ('after' | 'end' | 'fuse')[];
  names: NamedCode[];
  /** The U key: whole rows of stops. */
  varga?: boolean;
  hints: string[];
  solution: Rule[];
  sources: Source[];
  note: string;
}

const w = (from: string, to: string, gloss: string): Word => ({ from, to, gloss });

const S = {
  yan: { ref: '6.1.77', text: 'इको यणचि', iast: 'iko yaṇ aci' },
  ayav: { ref: '6.1.78', text: 'एचोऽयवायावः', iast: "eco 'yavāyāvaḥ" },
  guna: { ref: '6.1.87', text: 'आद्गुणः', iast: 'ād guṇaḥ' },
  vrddhi: { ref: '6.1.88', text: 'वृद्धिरेचि', iast: 'vṛddhir eci' },
  dirgha: { ref: '6.1.101', text: 'अकः सवर्णे दीर्घः', iast: 'akaḥ savarṇe dīrghaḥ' },
  kutva: { ref: '8.2.30', text: 'चोः कुः', iast: 'coḥ kuḥ' },
  jashEnd: { ref: '8.2.39', text: 'झलां जशोऽन्ते', iast: "jhalāṃ jaśo 'nte" },
  dha: { ref: '8.2.40', text: 'झषस्तथोर्धोऽधः', iast: "jhaṣas tathor dho 'dhaḥ" },
  shcu: { ref: '8.4.40', text: 'स्तोः श्चुना श्चुः', iast: 'stoḥ ścunā ścuḥ' },
  nasal: { ref: '8.4.45', text: 'यरोऽनुनासिकेऽनुनासिको वा', iast: "yaro 'nunāsike 'nunāsiko vā" },
  jash: { ref: '8.4.53', text: 'झलां जश् झशि', iast: 'jhalāṃ jaś jhaśi' },
  car: { ref: '8.4.55', text: 'खरि च', iast: 'khari ca' },
  torli: { ref: '8.4.60', text: 'तोर्लि', iast: 'tor li' },
} satisfies Record<string, Source>;

const YAN = rule('iK', 'yaṆ', { before: 'aC' });
const AYAV = rule('eC', 'ay av āy āv', { before: 'aC' });
const GUNA = rule('a', 'guṇa', { before: 'aC', fuse: true });
const VRDDHI = rule('a', 'vṛddhi', { before: 'eC', fuse: true });
const DIRGHA = rule('aK', 'dīrgha', { before: 'savarṇa', fuse: true });
const KUTVA = rule('cU', 'kU', { before: 'jhaL' });
const JASH_END = rule('jhaL', 'jaŚ', { end: true });
const DHA = rule('t', 'dh', { after: 'jhaṢ' });
const SHCU = rule('tU', 'cU', { before: 'cU' });
const NASAL = rule('yaR', 'ñaM', { end: true, before: 'ñaM' });
const JASH = rule('jhaL', 'jaŚ', { before: 'jhaŚ' });
const CAR = rule('jhaL', 'caR', { before: 'khaR' });
const TORLI = rule('tU', 'l', { before: 'l' });

export const CHAPTERS = ['', 'The codes', 'The quarrel', 'The tape'] as const;

export const LEVELS: readonly Level[] = [
  {
    chapter: 1, name: 'Before a vowel', mode: 'open', slots: 1, fields: [], names: [],
    brief: 'When iti meets ādi, people say ityādi. Write one rule: in place of i, before any vowel, put y. Name "any vowel" with a code: pick the first vowel on the board, a, then the marker that closes the vowels, C.',
    words: [w('iti+ādi', 'ityādi', 'and so on'), w('yadi+api', 'yadyapi', 'although'), w('prati+eka', 'pratyeka', 'each one'), w('ati+uttama', 'atyuttama', 'the very best'), w('dadhi+atra', 'dadhyatra', 'curds, here'), w('prati+dina', 'pratidina', 'daily')],
    hints: ['A code runs from a sound to a red marker and means every sound between.', 'All vowels: start at a in line 1, stop at C in line 4. That is aC.', 'In place of i, before aC, put y.'],
    solution: [rule('i', 'y', { before: 'aC' })], sources: [S.yan],
    note: 'The real rule covers four vowels in one breath. That is the next puzzle.',
  },
  {
    chapter: 1, name: 'Four at once', mode: 'open', slots: 1, fields: [], names: [],
    brief: 'u, ṛ and ḷ do what i does, each in its own way, and you still have one line. Code both sides: the machine swaps each sound for the nearest one in the mouth.',
    words: [w('iti+ādi', 'ityādi', 'and so on'), w('su+āgata', 'svāgata', 'welcome'), w('madhu+atra', 'madhvatra', 'honey, here'), w('pitṛ+ādeśa', 'pitrādeśa', "a father's order"), w('kartṛ+artha', 'kartrartha', 'for the doer'), w('ḷ+ākṛti', 'lākṛti', 'shaped like ḷ'), w('guru+kula', 'gurukula', "a teacher's school")],
    hints: ['i u ṛ ḷ sit side by side on the board. So do y v r l.', 'iK is i u ṛ ḷ. Which marker closes y v r l?', 'In place of iK, before aC, put yaṆ.'],
    solution: [YAN], sources: [S.yan],
    note: "This is Pāṇini's rule entire: three codes with case endings and nothing else. iK-aḥ, in place of iK. yaṆ. aC-i, before aC.",
  },
  {
    chapter: 1, name: 'Diphthongs', mode: 'open', slots: 1, fields: [], names: ['ay av āy āv'],
    brief: 'e, o, ai and au break in two before a vowel. No code on the board gives ay, av, āy, āv, so the rule has to list them. The list is on key 1.',
    words: [w('ne-ana', 'nayana', 'leading; the eye'), w('bho-ana', 'bhavana', 'a dwelling'), w('nai-aka', 'nāyaka', 'a leader'), w('gai-aka', 'gāyaka', 'a singer'), w('pau-aka', 'pāvaka', 'fire, the purifier'), w('po-itra', 'pavitra', 'pure'), w('ne-tra', 'netra', 'the eye')],
    hints: ['The four vowels are lines 3 and 4 of the board.', 'In place of eC, before aC, put the list.'],
    solution: [AYAV], sources: [S.ayav],
    note: 'Pāṇini does not say "before a vowel" here. He said it in the rule just above, and it carries down unsaid. Your machine does the same: a part repeated from the line above weighs nothing.',
  },
  {
    chapter: 2, name: 'Two become one', mode: 'open', slots: 1, fields: ['fuse'], names: ['guṇa'],
    brief: 'Now one sound takes the place of two. Switch on "both" and the replacement swallows the sound after it as well. Guṇa is the name for the grade a, e, o; ṛ gives ar.',
    words: [w('deva+indra', 'devendra', 'lord of the gods'), w('parama+īśvara', 'parameśvara', 'the highest lord'), w('sūrya+udaya', 'sūryodaya', 'sunrise'), w('gaṅgā+udaka', 'gaṅgodaka', 'Ganges water'), w('mahā+ṛṣi', 'maharṣi', 'a great seer'), w('rāja+putra', 'rājaputra', 'a prince')],
    hints: ['A single a in a rule also stands for ā.', 'In place of a, before a vowel, put guṇa, for both.'],
    solution: [GUNA], sources: [S.guna],
    note: 'Both sounds going at once comes from a heading, 6.1.84 "one in place of the earlier and the later", that covers this whole stretch of rules. Headings weigh nothing here either.',
  },
  {
    chapter: 2, name: 'The exception', mode: 'open', slots: 2, fields: ['fuse'], names: ['guṇa', 'vṛddhi'],
    brief: 'eka and eka make ekaika, not ekeka. Before e, o, ai and au the stronger grade, vṛddhi, wins. When two rules want the same place, the lower one gets it.',
    words: [w('deva+indra', 'devendra', 'lord of the gods'), w('sūrya+udaya', 'sūryodaya', 'sunrise'), w('eka+eka', 'ekaika', 'one by one'), w('tathā+eva', 'tathaiva', 'just so'), w('mahā+oṣadhi', 'mahauṣadhi', 'a great herb'), w('mahā+aiśvarya', 'mahaiśvarya', 'great power'), w('rāja+putra', 'rājaputra', 'a prince')],
    hints: ['Keep your guṇa rule and add a narrower one below it.', 'Second rule: in place of a, before eC, put vṛddhi, for both.', 'Lighter still: e o have a code of their own, and so do ai au.'],
    solution: [GUNA, VRDDHI], sources: [S.guna, S.vrddhi],
    note: 'The commentaries call 6.1.88 the apavāda, the exception, to 6.1.87. An exception beats its general rule wherever it stands. The machine only knows "lower wins", which here comes to the same thing.',
  },
  {
    chapter: 2, name: 'Like meets like', mode: 'open', slots: 2, fields: ['fuse'], names: ['guṇa', 'vṛddhi', 'dīrgha', 'savarṇa'],
    brief: 'i before a becomes y, but i before i just grows long. Savarṇa means "a like sound": the same vowel, short or long. Dīrgha means "the long one". Mind the order.',
    words: [w('dadhi+atra', 'dadhyatra', 'curds, here'), w('su+āgata', 'svāgata', 'welcome'), w('dadhi+indra', 'dadhīndra', 'lord of curds'), w('kavi+īśvara', 'kavīśvara', 'lord of poets'), w('madhu+udaka', 'madhūdaka', 'honey water'), w('hima+ālaya', 'himālaya', 'home of snow'), w('vidyā+ālaya', 'vidyālaya', 'a school')],
    hints: ['Your rule from "Four at once" is right about the first two words.', 'The simple vowels a i u ṛ ḷ have a code: aK.', 'Below it: in place of aK, before savarṇa, put dīrgha, for both.'],
    solution: [YAN, DIRGHA], sources: [S.yan, S.dirgha],
    note: 'Rule 1.4.2 says that in a conflict "the later" prevails. Tradition reads that as later in the book, which is what the machine does. In 2022 Rishi Rajpopat argued it means the right-hand part of the word instead, and scholars still disagree.',
  },
  {
    chapter: 2, name: 'The vowel book', mode: 'open', slots: 5, fields: ['fuse'], names: ['guṇa', 'vṛddhi', 'dīrgha', 'savarṇa', 'ay av āy āv'],
    brief: 'Everything so far, on one machine. Five lines, ten words, and each rule must keep out of the way of the others.',
    words: [w('iti+ādi', 'ityādi', 'and so on'), w('prati+eka', 'pratyeka', 'each one'), w('ne-ana', 'nayana', 'leading; the eye'), w('pau-aka', 'pāvaka', 'fire, the purifier'), w('deva+indra', 'devendra', 'lord of the gods'), w('mahā+ṛṣi', 'maharṣi', 'a great seer'), w('eka+eka', 'ekaika', 'one by one'), w('mahā+oṣadhi', 'mahauṣadhi', 'a great herb'), w('hima+ālaya', 'himālaya', 'home of snow'), w('kavi+īśvara', 'kavīśvara', 'lord of poets')],
    hints: ['You have written all five rules already. Order is what is left.', 'General rules first, exceptions below them, like sounds last.', 'iK, then eC, then a with guṇa, then a with vṛddhi, then aK with dīrgha. Keep aC in the first three so it carries.'],
    solution: [YAN, AYAV, GUNA, VRDDHI, DIRGHA], sources: [S.yan, S.ayav, S.guna, S.vrddhi, S.dirgha],
    note: 'These are the main vowel rules of the sixth chapter, in the order Pāṇini has them. The "before a vowel" of the first line carries through the next two.',
  },
  {
    chapter: 3, name: 'At the end of a word', mode: 'tape', slots: 1, fields: ['end'], names: [],
    brief: 'From here each rule runs once, top to bottom. A stop at the end of a word softens: vāk and īśa make vāgīśa. Switch on "word end", or you will soften far too much. (+ joins two words. - joins a suffix, which is not a word end.)',
    words: [w('vāk+īśa', 'vāgīśa', 'lord of speech'), w('jagat+īśa', 'jagadīśa', 'lord of the world'), w('ṣaṭ+ānana', 'ṣaḍānana', 'six-faced'), w('ap+ja', 'abja', 'water-born, a lotus'), w('dik+gaja', 'diggaja', 'elephant of a quarter'), w('sat+guru', 'sadguru', 'a true teacher'), w('śak-ya', 'śakya', 'possible')],
    hints: ['g d ḍ b (and j) are one line of the board.', 'jaŚ is j b g ḍ d. For the target, take in all the stops: jhaL will do.', 'In place of jhaL, at a word end, put jaŚ.'],
    solution: [JASH_END], sources: [S.jashEnd],
    note: 'The last three quarters of the grammar open with 8.2.1, "not in force for what came before": what these rules do is invisible to every earlier rule. So they run in strict order, like instructions on a tape.',
  },
  {
    chapter: 3, name: 'There and back', mode: 'tape', slots: 3, fields: ['end'], names: [], varga: true,
    brief: 'sat+jana gives sajjana, yet sat+carita gives saccarita. Key U names a whole row of stops: tU is t th d dh n, cU is c ch j jh ñ. The softening rule still runs on every word, so something must harden the sounds again.',
    words: [w('sat+guru', 'sadguru', 'a true teacher'), w('jagat+īśa', 'jagadīśa', 'lord of the world'), w('sat+jana', 'sajjana', 'a good person'), w('ut+jvala', 'ujjvala', 'blazing'), w('ut+cāraṇa', 'uccāraṇa', 'pronunciation'), w('sat+carita', 'saccarita', 'good conduct'), w('sat+kāra', 'satkāra', 'hospitality'), w('dik+pāla', 'dikpāla', 'guardian of a quarter')],
    hints: ['Line one is the rule you just wrote.', 'Line two moves the t row to the c row before the c row.', 'Line three hardens: in place of jhaL, before khaR, put caR.'],
    solution: [JASH_END, SHCU, CAR], sources: [S.jashEnd, S.shcu, S.car],
    note: 'dikpāla really does go k, g, k. Undoing your own work is shorter than stating the exception. The real 8.4.40 also turns s to ś, and works on either side of the palatal.',
  },
  {
    chapter: 3, name: 'Echoes', mode: 'tape', slots: 3, fields: ['end'], names: [], varga: true,
    brief: 'A consonant at a word end hums before a nasal: jagat+nātha is jagannātha. Before l, the t row becomes l. But ved-mi stays vedmi: a suffix is not a new word.',
    words: [w('jagat+īśa', 'jagadīśa', 'lord of the world'), w('jagat+nātha', 'jagannātha', 'protector of the world'), w('sat+mati', 'sanmati', 'a good mind'), w('vāk+maya', 'vāṅmaya', 'made of speech; literature'), w('ṣaṭ+mukha', 'ṣaṇmukha', 'six-faced'), w('ut+lekha', 'ullekha', 'a mention'), w('tat+līna', 'tallīna', 'absorbed in it'), w('ved-mi', 'vedmi', 'I know')],
    hints: ['The nasals are line 7 of the board: ñaM.', 'At a word end, before ñaM, put ñaM.', 'Then: in place of tU, before l, put l. And keep the softening rule for jagadīśa.'],
    solution: [JASH_END, NASAL, TORLI], sources: [S.jashEnd, S.nasal, S.torli],
    note: 'Pāṇini says anunāsika, "nasal", rather than ñaM, and calls the change optional: jagadnātha is allowed too. Before -maya it is not optional in ordinary speech.',
  },
  {
    chapter: 3, name: 'The breath moves', mode: 'tape', slots: 3, fields: ['after', 'end'], names: [], varga: true,
    brief: 'budh-ta makes buddha: the breath of dh jumps to the suffix. You need a rule that looks back. "After" is the new field on the left of the tape.',
    words: [w('budh-ta', 'buddha', 'awakened'), w('yudh-ta', 'yuddha', 'battle'), w('labh-ta', 'labdha', 'obtained'), w('bhed-tum', 'bhettum', 'to split'), w('ched-tum', 'chettum', 'to cut'), w('tap-ta', 'tapta', 'heated'), w('śak-ta', 'śakta', 'able')],
    hints: ['jh bh gh ḍh dh, the breathy voiced stops, are lines 8 and 9: jhaṢ.', 'First: after jhaṢ, in place of t, put dh.', 'Then soften jhaL before jhaŚ, and harden jhaL before khaR.'],
    solution: [DHA, JASH, CAR], sources: [S.dha, S.jash, S.car],
    note: 'Phonologists now call this Bartholomae\'s law, after a nineteenth-century scholar. The full rule covers th too, and excepts the root dhā.',
  },
  {
    chapter: 3, name: 'The last three quarters', mode: 'tape', slots: 6, fields: ['after', 'end'], names: [], varga: true,
    brief: 'yuj-ta is yukta, but sajjana must not turn into sagjana. The whole consonant tape: six lines, ten words, one order that works for all of them.',
    words: [w('yuj-ta', 'yukta', 'joined'), w('vac-tum', 'vaktum', 'to speak'), w('budh-ta', 'buddha', 'awakened'), w('labh-ta', 'labdha', 'obtained'), w('bhed-tum', 'bhettum', 'to split'), w('jagat+īśa', 'jagadīśa', 'lord of the world'), w('sat+jana', 'sajjana', 'a good person'), w('ut+jvala', 'ujjvala', 'blazing'), w('sat+carita', 'saccarita', 'good conduct'), w('dik+pāla', 'dikpāla', 'guardian of a quarter')],
    hints: ['One new rule: the c row goes to the k row before jhaL.', 'It must run before anything creates a new c or j, or it would eat those too.', 'cU to kU; word-end jaŚ; t to dh; tU to cU; jaŚ before jhaŚ; caR before khaR.'],
    solution: [KUTVA, JASH_END, DHA, SHCU, JASH, CAR], sources: [S.kutva, S.jashEnd, S.dha, S.shcu, S.jash, S.car],
    note: "This is Pāṇini's own order. The new j of sajjana is safe because 8.2.30 has already gone by and cannot see it.",
  },
];
