/**
 * The wires of one night at Chandanghat telegraph office, August 1992. Places,
 * people and events are invented.
 *
 * A telegram is a list of words. Each word is written here as it was sent, in
 * Hindi or in Roman capitals, with an English gloss from the desk glossary.
 * `other` is the gloss for the word's second reading, when the same seven bits
 * make sense both ways (छत "roof" and 9B): those are the words the plot turns on.
 */

export interface WireWord {
  /** As sent: Hindi, or ASCII. */
  text: string;
  gloss: string;
  /** What it means read the other way, for the few words that mean something both ways. */
  other?: string;
}

export interface Wire {
  id: string;
  from: string;
  to: string;
  time: string;
  words: WireWord[];
  /** The junk was typed as junk: the check was summed over seven-bit characters. */
  typedAsJunk?: boolean;
  /** Shown when the wire arrives. */
  arrive: string;
  /** Shown when it is filed. `up` tells whether a word (by its sent text) is read in Hindi. */
  filed: (up: (text: string) => boolean) => string;
  hints: readonly string[];
}

const w = (text: string, gloss: string, other?: string): WireWord => ({ text, gloss, other });
const STOP = () => w('।', '.');
const KAMAL = () => w('कमल', 'Kamal');
// The hinge words: two letters each, so the check cannot tell their readings apart.
const ROOF = () => w('छत', 'roof', 'bay 9B');
const ON = () => w('पर', 'on', 'head office');
const LETTER = () => w('खत', 'letter', 'bay 4B');
const DONT = () => w('मत', 'do not', 'lower berth');

export const WIRES: readonly Wire[] = [
  {
    id: 'mother', from: 'PIPLA', to: 'KAMAL, PORTER, NADIPAR', time: '19:55',
    words: [w('कल', 'tomorrow'), w('घर', 'home'), w('आना', 'come'), STOP(), w('माँ', 'mother')],
    arrive: 'Your first wire, and it is all symbols. Put the cursor on a word and press SPACE to raise the eighth bit of its letters.',
    filed: () => '"Come home tomorrow. Mother." It is for a porter at Nadipar, but the river is over the road tonight. It will have to wait.',
    hints: [
      'Every word here is Hindi. A is quicker than SPACE: it turns over every word that has a ? under it.',
      'ENTER files the wire once each word has a meaning and the sum matches the check.',
    ],
  },
  {
    id: 'inspector', from: 'BARKHEDA POLICE', to: 'ALL OFFICES', time: '22:10',
    words: [
      w('RELIEF', 'relief'), w('पेटी', 'box'), w('गाड़ी', 'train'), w('९', '9'), w('से', 'from'), w('उतरी', 'came off'), STOP(),
      w('कुली', 'porter'), KAMAL(), w('ले', 'take'), w('गया', 'went'), STOP(), w('दोनों', 'both'), w('लापता', 'missing'), STOP(),
      w('किसी', 'some'), w('तरह', 'way', 'box'), w('खोजो', 'find'), STOP(), w('JOSHI', '(a name)'),
    ],
    arrive: 'Some words in this one crossed the line undamaged. Roman letters never used the eighth bit, so they had nothing to lose.',
    filed: () => '"Relief box came off train 9. Porter Kamal took it away. Both missing. Find them somehow. Joshi." The flood relief cash is gone, and so is the porter.',
    hints: [
      'RELIEF and JOSHI are plain Roman. Leave their bits down.',
      'A word can make sense both ways. If the sum is wrong with no ? left, look for a word with one, three or five letters.',
      'BOX is also the Hindi word तरह, "way". Raise it.',
    ],
  },
  {
    id: 'kamal', from: 'NADIPAR', to: 'BARKHEDA POLICE', time: '20:40',
    words: [
      w('पेटी', 'box'), ROOF(), ON(), STOP(), w('पानी', 'water'), w('चढ़', 'rising'), w('रहा', '-ing'), w('है', 'is'), STOP(),
      LETTER(), w('MASTER', 'stn. master'), w('को', 'to'), w('दिया', 'gave'), STOP(), w('पेटी', 'box'), DONT(), w('खोलना', 'open'), STOP(), KAMAL(),
    ],
    arrive: 'From the missing porter himself, held up for hours. The police were sent it as it came off the line: "9B HO". They are searching bay 9B.',
    filed: (up) => up('छत') && up('पर') && up('खत') && up('मत')
      ? '"Box on roof. Water is rising. Gave letter to station master. Do not open box. Kamal." That is not how a thief writes.'
      : 'Filed. The sum matches, but a pair of letters raised together does not change the sum. Are you sure of every two-letter word?',
    hints: [
      'The check cannot settle a two-letter word. Raising two bits changes the sum by 80 twice, which comes back to where it started.',
      'So ask what fits. The goods shed at Nadipar is described in the notes (N). Does it have a bay 9B?',
      'Every word here is Hindi except MASTER.',
    ],
  },
  {
    id: 'confession', from: 'NADIPAR', to: 'BARKHEDA POLICE', time: '21:30', typedAsJunk: true,
    words: [
      w('पैसा', 'money'), w('मैंने', 'I'), w('लिया', 'took'), STOP(), w('मुझे', 'me'), DONT(), w('खोजना', 'search for'), STOP(), KAMAL(),
    ],
    arrive: 'A second wire signed by Kamal, fifty minutes after the first.',
    filed: () => '"I took the money. Do not search for me. Kamal." It reads perfectly, yet the check fits only with every bit DOWN. The sender\'s machine added up plain Roman symbols.',
    hints: [
      'Read it first. Turn over every word that has a ?.',
      'Every word makes sense and the sum is still wrong. The line cannot cause that, because the check is added up before the wire leaves.',
      'Do not file it. Press X to hold a wire that you do not believe.',
    ],
  },
  {
    id: 'master', from: 'TELIPURA', to: 'ALL OFFICES', time: '23:15',
    words: [
      w('नदीपार', 'Nadipar'), w('में', 'in'), w('बिजली', 'power'), w('९', '9'), w('बजे', "o'clock"), w('से', 'since'), w('बंद', 'off'), STOP(),
      w('तार', 'telegraph'), w('भी', 'also'), w('बंद', 'off'), STOP(), w('सब', 'all'), w('लोग', 'people'), ROOF(), ON(), STOP(),
      KAMAL(), w('का', "'s"), LETTER(), w('मेरे', 'my'), w('पास', 'keeping'), STOP(), w('नाव', 'boat'), w('से', 'by'), w('आया', 'came'), STOP(), w('MASTER', 'stn. master'),
    ],
    arrive: 'The Nadipar station master has reached Telipura, the next office up the river.',
    filed: (up) => up('छत') && up('पर') && up('खत')
      ? '"Power off in Nadipar since 9. Telegraph off too. Everyone is on the roof. Kamal\'s letter is with me. Came by boat. Master."'
      : 'Filed. The sum matches, but do the two-letter words fit what is around them? "All people bay 9B" is an odd thing to wire.',
    hints: [
      'Every word is Hindi except MASTER at the end.',
      'The two-letter words are the same ones Kamal used. Here the words around them settle the meaning.',
    ],
  },
  {
    id: 'linelog', from: 'BARKHEDA EXCHANGE', to: 'CHANDANGHAT', time: '23:50',
    words: [
      w('LOG', 'log'), w('2040', '20:40'), w('NADIPAR', 'Nadipar'), w('LINE', 'line'), w('STOP', '.'), w('2130', '21:30'), w('DESK', 'desk'), w('2', '2'), w('HERE', 'here'), w('STOP', '.'),
      w('DESK', 'desk'), w('2', '2'), w('KEYS', 'keyboard'), w('ROMAN', 'Roman'), w('ONLY', 'only'), w('STOP', '.'), w('आज', 'today'), w('रात', 'night'), w('DESK', 'desk'), w('2', '2'), w('वर्मा', '(a name)'),
    ],
    arrive: 'You asked the exchange how the two Nadipar wires reached the line. This is their log.',
    filed: () => '"2040: Nadipar line. 2130: desk 2, here. Desk 2 has a Roman keyboard only. Tonight at desk 2:" and a name, वर्मा, Verma. You can report now: press R.',
    hints: ['Mostly Roman. Only a few words near the end are Hindi.', 'Raise आज, रात and the last word. Leave the rest down.'],
  },
  {
    id: 'home', from: 'BARKHEDA POLICE', to: 'PIPLA', time: '05:20',
    words: [w('कल', 'tomorrow'), w('घर', 'home'), w('आ', 'come'), w('रहा', '-ing'), w('हूँ', 'I am'), STOP(), KAMAL()],
    arrive: 'One more wire before the day shift. This one is for Pipla, and it is a reply.',
    filed: () => '"I am coming home tomorrow. Kamal."',
    hints: ['Turn over every ?.'],
  },
];

/** Wires before the report; the last one arrives after it. */
export const EVIDENCE = WIRES.length - 1;

export interface ReportField {
  label: string;
  options: (up: (wire: string, text: string) => boolean) => readonly string[];
  answer: string;
}

/** The report to Inspector Joshi. Some choices are your own readings, so a misread wire leaves the right answer off the list. */
export const REPORT: readonly ReportField[] = [
  {
    label: 'The relief box is',
    options: (up) => ['with Kamal', 'still on train 9', up('kamal', 'छत') && up('kamal', 'पर') ? 'on the station roof' : 'in goods bay 9B'],
    answer: 'on the station roof',
  },
  {
    label: "Kamal's side of it is",
    options: (up) => ['only in his confession', up('kamal', 'खत') ? 'in a letter, with the master' : 'in goods bay 4B', 'not known'],
    answer: 'in a letter, with the master',
  },
  {
    label: 'Kamal asked that the box',
    options: (up) => ['go to head office', up('kamal', 'मत') ? 'not be opened' : 'go on a lower berth', 'be handed to Verma'],
    answer: 'not be opened',
  },
  {
    label: 'The 21:30 confession came from',
    options: () => ['Nadipar station', 'Telipura office', 'Barkheda exchange, desk 2', 'Chandanghat office'],
    answer: 'Barkheda exchange, desk 2',
  },
  {
    label: 'It was typed by',
    options: () => ['Kamal', 'the station master', 'Savita', 'Verma'],
    answer: 'Verma',
  },
];

export const NOTES: readonly string[] = [
  'NIGHT DESK, CHANDANGHAT                                   9 August 1992',
  '',
  'You have the desk until six. The Barkheda line is an old one and carries',
  'only seven bits of every character. A Hindi letter needs eight. The top',
  'bit falls off on the way and क arrives as 3. I have complained.',
  '',
  '1. Roman letters and numbers fit in seven bits, so they arrive intact.',
  '   Hindi letters arrive as symbols. Raise the bit to get them back.',
  '',
  '2. The glossary prints the meaning under any word it knows. If there is',
  '   a ? under a word, you are reading it the wrong way. A few words mean',
  '   something both ways. The glossary cannot help you there.',
  '',
  '3. CHECK is the sum of all the characters, added up by the sender\'s',
  '   machine BEFORE the line spoils them. Each bit you raise adds 80 (hex)',
  '   and only the last two digits are kept. So the check catches one wrong',
  '   letter, or three, but never two. Two cancel out.',
  '',
  '4. A wire you can read and still do not believe, you may HOLD.',
  '',
  'Nadipar station: train 9 stops at 19:40. The goods shed there is small,',
  'six bays, 1A to 6A. The next office up the river is Telipura.',
  '',
  '                                                     Savita, day desk',
];

export const ENDING: readonly string[] = [
  'Inspector Joshi went out to Nadipar by boat before dawn. The box was on the station roof, under a tarpaulin, with Kamal and forty people around it.',
  'Because of your report, nobody opened it until there were witnesses. The seal was whole and the money was short. It had been short when it left Barkheda, where Verma packed it. A missing porter was exactly what Verma needed.',
  'Verma knew how a Hindi wire looks after the line has spoiled it, and typed one out symbol by symbol. The words were right. The check gave it away.',
];
