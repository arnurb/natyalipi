/**
 * The three special desks of Morning Dispatch! II, each a media literacy
 * trap the first game left for later (docs/ideas/media-literacy.md):
 *
 *   photo desk   faked and miscaptioned pictures (item 5)
 *   ad desk      advertising dressed as news (item 4)
 *   both sides   false balance on settled questions (item 7)
 */

// ---- Photo desk -----------------------------------------------------------------

/** real: the caption fits. composite: the picture was altered. old: a true picture with a false caption. */
export type PhotoKind = 'real' | 'composite' | 'old';

export interface Spot {
  x: number;
  y: number;
  w: number;
  h: number;
  /** What the loupe shows when the picture is honest, and when it is not. */
  ok: string;
  tell: string;
  /** Characters that replace the art at (x, y) when the picture is not honest. */
  patch?: string[];
}

export interface PhotoDef {
  id: string;
  from: number;
  to: number;
  title: string;
  from_: string;
  caption: string;
  /** The honest caption, offered once a tell has been found. */
  honest: string;
  trick: Exclude<PhotoKind, 'real'>;
  art: string[];
  spots: Spot[];
  /** How it comes out. */
  outReal: string;
  outFake: string;
}

export const PHOTO_W = 46;
export const PHOTO_H = 14;

export const PHOTOS: PhotoDef[] = [
  {
    id: 'crowd', from: 1920, to: 2030, title: 'The Rally', from_: 'Handed in by the candidate\'s office',
    caption: 'Fifty thousand cheer the candidate on Tuesday.', honest: 'Supporters at Tuesday\'s rally. The picture supplied by the campaign had been enlarged.',
    trick: 'composite',
    art: [
      '      |>            |>            |>          ',
      '   ___|____________ |_____________|____       ',
      '  |  []  []  []  []   []  []  []  []   |      ',
      '  |____________________________________|      ',
      '          \\  VOTE FOR A NEW DAWN  /           ',
      '              _O_      ______                 ',
      '               |      |======|                ',
      ' o  O o  .o  O  o oO  |______|  o O. o  oO o  ',
      'oO.o OoO  oO.o Oo o O oo.O oO o.Oo  O o.O oO  ',
      ' O o o.O Oo  oO.O o oO  O.o Oo o O.o oO  o O  ',
      'o.OoO o  oO O. oO.o  Oo O o.Oo  oO o.O Oo.o   ',
      ' oO  o.OoO  o Oo .oO o  O.oO oo O  o.O oO  o  ',
      'O o.O oO o.Oo  O.o oO oO.o  O o.O oOo  O.o O  ',
      ' oOo .O  oO.o Oo  o.O O  oO.o Oo o O.oO  o.O  ',
    ],
    spots: [
      { x: 2, y: 8, w: 18, h: 3, ok: 'Every hat in this corner is different.', tell: 'The same three hats, over and over: this patch of crowd was pasted in rows.', patch: ['oO.oO.oO.oO.oO.oO.', 'oO.oO.oO.oO.oO.oO.', 'oO.oO.oO.oO.oO.oO.'] },
      { x: 24, y: 10, w: 19, h: 3, ok: 'A boy on his father\'s shoulders, slightly blurred: he moved.', tell: 'A straight seam runs through the crowd, and half a man ends at it.', patch: ['|o Oo|o Oo|o Oo|o O', '|O o.|O o.|O o.|O o', '|o Oo|o Oo|o Oo|o O'] },
      { x: 8, y: 0, w: 28, h: 2, ok: 'The flags all blow the same way.', tell: 'The flags all blow the same way. Nothing wrong up here.' },
    ],
    outReal: 'The police count agrees: it was a very big crowd.', outFake: 'A rival prints the uncut negative. There were about four thousand people and a good deal of glue.',
  },
  {
    id: 'flood', from: 1920, to: 2030, title: 'High Water', from_: 'A free-lance photographer, paid by the picture',
    caption: 'Main Street under water this July morning.', honest: 'Main Street in the flood of an earlier winter, from a photographer\'s files.',
    trick: 'old',
    art: [
      '     ________          _________              ',
      '    /________\\   ___  /_________\\   ______    ',
      '    | [] [] |   /___\\ | []   [] |  |      |   ',
      '    |       |   |[] | |  CAFE   |  | BANK |   ',
      '    | [] [] |   |   | | []   [] |  | [][] |   ',
      '    |_______|   |[] | |_________|  | [][] |   ',
      ' Y      |       |   |     |        |      |   ',
      '/|\\     |       |___|     |        |______|   ',
      ' | ~~~~~~~ ~~~~~~~~ ~~~~~ | ~~~~~~~~~~ ~~~~~~ ',
      '~~~~~ ___ ~~~~~~~~~~~~~~~~~~~~  __o__ ~~~~~~~ ',
      '~~~~ /___\\_ ~~~~~~ ~~~~~~~~~~~ \\_____/ ~~~~~~ ',
      '~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~ ',
      ' ~~~~~~~ ~~~~~~~~~~~~ ~~~~~~~~~~~~ ~~~~~~~~~~ ',
      '~~~~~~~~~~~~~~~~~ ~~~~~~~~~~~~~~~~~~~~~~ ~~~~ ',
    ],
    spots: [
      { x: 4, y: 0, w: 10, h: 2, ok: 'Dry shingles and a bird\'s nest. Summer.', tell: 'Snow on the roof. In July.', patch: [' ******** ', '**********'] },
      { x: 0, y: 6, w: 3, h: 2, ok: 'The tree is in full leaf.', tell: 'A bare tree. The caption says July.', patch: ['\\|/', ' | '] },
      { x: 34, y: 2, w: 8, h: 3, ok: 'The bank\'s new sign, put up this spring.', tell: 'The bank\'s old sign. They changed the name four years ago.', patch: ['|  THE |', '| OLD  |', '| BANK |'] },
    ],
    outReal: 'The mayor waves your front page at the statehouse and comes home with sandbags.', outFake: 'Readers on Main Street write in. Their feet are dry.',
  },
  {
    id: 'fish', from: 1920, to: 1975, title: 'The One That Didn\'t Get Away', from_: 'The lake hotel, which has rooms to let',
    caption: 'Local man lands record pike at the lake.', honest: 'An angler with a fish. The hotel that sent the picture could not say how large.',
    trick: 'composite',
    art: [
      '                                 .  .         ',
      '   ~  ~                        .      .       ',
      '              ___                .  .         ',
      '             /___\\                            ',
      '             (o_o)                            ',
      '            __| |__        _____              ',
      '           /  | |  \\   _.-\'     `-._  /|      ',
      '          / /|   |\\ \\_/  o          \\/ |      ',
      '         /_/ |   | \\__   ))  ) ) )  /\\ |      ',
      '             |___|     `-._______.-\'  \\|      ',
      '             |   |                            ',
      '~~~~~~~~~~~~~|~~~|~~~~~~~~~~~~~~~~~~~~~~~~~~  ',
      ' ~~~~~  ~~~~~|_~~|_~~ ~~~~~~~ ~~~~~~~ ~~~~~~  ',
      '~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~  ',
    ],
    spots: [
      { x: 18, y: 7, w: 5, h: 2, ok: 'His fingers wrap round the jaw, and are scratched.', tell: 'His fingers go behind the fish, but his thumb goes through it.', patch: ['|\\ \\|', '| \\_|'] },
      { x: 13, y: 11, w: 5, h: 2, ok: 'He is up to his knees, leaning back against the weight.', tell: 'He stands as straight as a post. That fish would weigh as much as he does.' },
      { x: 24, y: 10, w: 15, h: 2, ok: 'The fish casts a shadow on the water.', tell: 'He has a shadow on the water. The fish has none.', patch: ['               ', '~~~~~~~~~~~~~~~'] },
    ],
    outReal: 'The fish is weighed at the feed store before witnesses. It is a very large fish.', outFake: 'The fish turns out to be nine inches long and very close to the camera.',
  },
  {
    id: 'saucer', from: 1947, to: 1990, title: 'Light Over the Barn', from_: 'A farmer\'s nephew, by mail',
    caption: 'Unknown craft hovers over valley farm at dusk.', honest: 'A photograph sent in by a reader. The object is about the size of a hubcap.',
    trick: 'composite',
    art: [
      '  .        *                 .          *     ',
      '       .                                      ',
      '                   ___                 .      ',
      '    *         __.-\'___`-.__                   ',
      '             (__o__o__o__o_)        .         ',
      '                 `-----\'                      ',
      '         .                         *          ',
      '                                              ',
      '                          ____                ',
      '   _                     /\\   \\               ',
      '  /|\\    |              /  \\___\\       Y      ',
      '  /|\\    |==|==|==|==   |[]| X |      /|\\     ',
      '___|_____|__|__|__|_____|__|___|_______|_____ ',
      '  "   ,    "     .   "      ,     "    ,   "  ',
    ],
    spots: [
      { x: 19, y: 0, w: 4, h: 3, ok: 'Only sky above it, and the grain of the film.', tell: 'A line above the object, thin as fishing twine. Because it is fishing twine.', patch: [' |  ', ' |  ', '_|_ '] },
      { x: 13, y: 4, w: 14, h: 1, ok: 'The lights have blurred, as if it moved during the exposure.', tell: 'Under the loupe, one of the lights reads "MOTOR WORKS".' },
      { x: 24, y: 8, w: 8, h: 4, ok: 'The barn is lit from above, on the side nearest the thing.', tell: 'The barn is quite dark. The thing lights nothing.' },
    ],
    outReal: 'The proving field admits, eleven months later, to a balloon.', outFake: 'The nephew sells the hubcap at auction as "the famous saucer".',
  },
  {
    id: 'handshake', from: 1930, to: 2030, title: 'Two Men Shaking Hands', from_: 'In a plain envelope, no name',
    caption: 'The mayor greets a known racketeer, last month.', honest: 'Not for print: two photographs joined to look like one.',
    trick: 'composite',
    art: [
      '  ||                                      ||  ',
      '  ||    .---.                  _____      ||  ',
      '  ||   /     \\                /_____\\     ||  ',
      '  ||   | o o |                | . . |     ||  ',
      '  ||   |  >  |                |  <  |     ||  ',
      '  ||    \\_=_/                  \\_-_/      ||  ',
      '  ||   __| |__                __| |__     ||  ',
      '  ||  /  \\ /  \\______________/  \\_/  \\    ||  ',
      '  || |    V  __________===_______    |    ||  ',
      '  || |   |#| |                | |:|  |    ||  ',
      '  || |   |#| |                | |:|  |    ||  ',
      '  ||_|___|#|_|________________|_|:|__|____||  ',
      '    /     /          /             /     /    ',
      '   /     /          /             /     /     ',
    ],
    spots: [
      { x: 20, y: 7, w: 10, h: 2, ok: 'Two hands, two cuffs, a firm grip.', tell: 'Five fingers on one hand and none on the other. The sleeves do not meet.', patch: ['____| |___', '___=| |=__'] },
      { x: 6, y: 1, w: 8, h: 4, ok: 'The window lights both faces from the left.', tell: 'This face is lit from the left. The other is lit from the right.' },
      { x: 28, y: 12, w: 14, h: 2, ok: 'The floorboards run straight across.', tell: 'The floorboards jump half an inch in the middle of the room.', patch: ['| \\     \\     ', '|  \\     \\    '] },
    ],
    outReal: 'The mayor explains that it was a charity dinner. The charity was also a surprise to him.', outFake: 'The mayor was in another state that month. His lawyer is in your lobby this morning.',
  },
  {
    id: 'riot', from: 1960, to: 2030, title: 'Smoke Downtown', from_: 'Passed along by another paper',
    caption: 'Rioters burn downtown after last night\'s march.', honest: 'A warehouse fire two years ago. Last night\'s march ended quietly.',
    trick: 'old',
    art: [
      '      (  )   (    )                           ',
      '     (    ) (  )  (  )             ______     ',
      '       (  (    )   )              |  __  |    ',
      '  ______ (  ) (  )     ____       | |__| |    ',
      ' |      |  ( )        |    |  ____|      |    ',
      ' |[][][]|__/^\\/\\_____ |[][]| |    | [][] |    ',
      ' |[][][]|  \\/\\/  |[]| |[][]| |CLUB| [][] |    ',
      ' |[][][]| [####] |[]| |[][]| |[__]| [][] |    ',
      ' |______|_[####]_|__|_|____|_|____|______|    ',
      '     o    o       o  o     o      o           ',
      '    /|\\  /|\\     /|\\/|\\   /|\\    /|\\          ',
      '    / \\  / \\     / \\/ \\   / \\    / \\          ',
      '==============================================',
      '  - - - - - - - - - - - - - - - - - - - - -   ',
    ],
    spots: [
      { x: 28, y: 5, w: 6, h: 3, ok: 'The club\'s poster is for tonight\'s band.', tell: 'The poster is for a band that broke up two years ago.', patch: ['|SOLD|', '|OUT |', '|1ST |'] },
      { x: 4, y: 9, w: 9, h: 3, ok: 'People running, signs in their hands.', tell: 'They are carrying hoses. These are firemen.', patch: ['[o]  [o] ', '/|~~~/|~~', '/ \\  / \\ '] },
      { x: 18, y: 0, w: 6, h: 3, ok: 'Smoke, drifting east.', tell: 'Smoke, drifting east. It is just smoke.' },
    ],
    outReal: 'Two shops burned. Your picture helps the police find who did it, and it was not the marchers.', outFake: 'The marchers recognize the old warehouse. So do the firemen.',
  },
  {
    id: 'shark', from: 2005, to: 2030, title: 'Shark on the Highway', from_: 'Shared 61,000 times since midnight',
    caption: 'Shark swims past cars on the flooded highway.', honest: 'The highway did flood. The shark has been swimming down flooded streets online since 2011.',
    trick: 'composite',
    art: [
      '  ________________________________________    ',
      ' |  EXIT 14   DOCKS    ^    DOWNTOWN  -> |    ',
      ' |_______________________________________|    ',
      '        ||                       ||           ',
      '        ||         .    .        ||           ',
      '  ______||_______________________||________   ',
      ' ~~~~~~~~~~~~ ~~~~~~~~~~~~~~~ ~~~~~~~~~~~~~~  ',
      '    ____   ~~~~~~   |\\    ~~~~~~~   ____      ',
      ' __/_||_\\__ ~~~ ____| \\_____ ~~~ __/_||_\\__   ',
      '|_  _____ _|~~ <__o  ))      >< |_  _____ _|  ',
      '~(_)~~~~(_)~~~~  `--^^---^^-\'  ~~(_)~~~~(_)~~ ',
      '~~~~~~~~~~~~ ~~~~~~~~~~~~~~~~~~~~~~~~ ~~~~~~~ ',
      ' ~~~~ ~~~~~~~~~~~~ ~~~~~~~~~~~ ~~~~~~~~~~~~~  ',
      '~~~~~~~~~~~~~~~~~~~~~~~~ ~~~~~~~~~~~~ ~~~~~~~ ',
    ],
    spots: [
      { x: 15, y: 10, w: 15, h: 2, ok: 'The water breaks around the fish and rolls away from it.', tell: 'The water runs straight through the shark without a ripple.', patch: ['~`--^^---^^-\'~~', '~~~~~~~~~~~~~~~'] },
      { x: 1, y: 1, w: 12, h: 1, ok: 'The exit sign is right for that stretch of road.', tell: 'There is no Exit 1A anywhere. A picture search finds this sign over six other floods.', patch: ['|  EXIT 1A  '] },
      { x: 32, y: 7, w: 11, h: 3, ok: 'Water up to the doors, hazard lights on.', tell: 'Water up to the doors. The car is real.' },
    ],
    outReal: 'It was a small sturgeon, and it was fine. It is now a celebrity.', outFake: 'The shark is older than some of your reporters.',
  },
  {
    id: 'machine', from: 2021, to: 2030, title: 'The Hero of the Bridge', from_: 'An account made last Thursday',
    caption: 'Stranger pulls child from river, then vanishes.', honest: 'Not for print: an image made by a machine. No such rescue was reported.',
    trick: 'composite',
    art: [
      ' ____________________________________________ ',
      '     |        |         |        |        |   ',
      ' ____|________|_________|________|________|__ ',
      '                  ____                        ',
      '                 / __ \\      .--.             ',
      '                 |(..)|     ( .. )            ',
      '                  \\__/       \\__/             ',
      '              ____|  |___  __|  |__           ',
      '             /    \\__/   \\/        \\          ',
      '            /  /|      |\\ \\  |  |  /          ',
      '  ~~~~~    /__/ |      | \\_\\_|__|_/   ~~~~~   ',
      ' ~~~~~~~~ (|||| |______|   ||||) ~~~~~~~~~~~~ ',
      '~~~~~~~~~~~~~~~ ~~~~~~~~~~~~~~~~~~ ~~~~~~~~~~ ',
      ' ~~~~~~ ~~~~~~~~~~~~~~~~ ~~~~~~~~~~~~~~~~~~~~ ',
    ],
    spots: [
      { x: 10, y: 11, w: 6, h: 1, ok: 'A wet hand with four fingers and a thumb.', tell: 'Count the fingers. Now count them again.', patch: ['(|||||||'] },
      { x: 5, y: 0, w: 36, h: 3, ok: 'The railings are evenly spaced, as railings are.', tell: 'The railings turn into each other halfway along.', patch: ['____________________________________', '|   /|  |  \\   |   |/  |  | \\   |  /', '|__/_|__|___\\__|__/|___|__|__\\__|_/_'] },
      { x: 28, y: 4, w: 7, h: 3, ok: 'The child is crying, understandably.', tell: 'The child is smiling with too many teeth.', patch: [' .--.  ', '( .. ) ', '(####) '] },
    ],
    outReal: 'The stranger is a night nurse named Bea, who wishes you had not found her.', outFake: 'There is no stranger, no child and, on closer inspection, no river.',
  },
];

// ---- Ad desk --------------------------------------------------------------------

export interface AdDef {
  id: string;
  from: number;
  to: number;
  who: string;
  /** The offer, dressed as a news story. */
  head: string;
  body: string;
  note: string;
  /** The claim is false: a label does not make it harmless. */
  harm: boolean;
  out: string;
}

export const ADS: AdDef[] = [
  { id: 'nerve', from: 1900, to: 1925, who: 'Vigorine Nerve Pills', head: 'Science Finds Answer to Tired Blood', body: 'From our medical correspondent. Doctors across the state marvel at a small pink pill that restores the vital humors in a week.', note: 'There is no medical correspondent. The pill is chalk and sugar, with a little arsenic.', harm: true, out: 'A druggist tests the pink pills and sends you the results, and the arsenic.' },
  { id: 'land', from: 1905, to: 1935, who: 'Golden Marsh Land Company', head: 'Settlers Flock to Golden Marsh', body: 'Lots at Golden Marsh, the fastest growing town in the south, are nearly gone, travelers report. The soil is described as rich.', note: 'The travelers work for the company. At high tide the lots are gone altogether.', harm: true, out: 'Forty readers go to see their lots at Golden Marsh, in a boat.' },
  { id: 'radium', from: 1915, to: 1932, who: 'Glo-Rite Water', head: 'Glowing Water a Boon to Health', body: 'Society leaders are drinking radium water each morning, and declare that they have never felt so bright.', note: 'It really is radium water. That is the trouble.', harm: true, out: 'The society leaders\' teeth begin to fall out.' },
  { id: 'soap', from: 1925, to: 1960, who: 'Lathermore Soap', head: 'Bridegroom Reveals Secret of Happy Home', body: 'A young husband tells how one simple change on washday saved his marriage. The change was a cake of soap.', note: 'It is a perfectly good soap. The husband is an actor.', harm: false, out: 'Readers spot the same husband selling motor oil in a rival paper.' },
  { id: 'filter', from: 1948, to: 1968, who: 'Burley Gold Filters', head: 'Nine in Ten Doctors Choose Filters, Survey Finds', body: 'A survey of physicians, conducted in the lobby of a convention, finds a strong preference for the smooth taste of a filtered smoke.', note: 'The doctors were handed a free pack at the door, then asked what was in their pocket.', harm: true, out: 'The convention\'s doctors write in, all of them, about the lobby.' },
  { id: 'motel', from: 1950, to: 1990, who: 'Holiday Pines Resorts', head: 'Family Finds Paradise an Hour From Home', body: 'Our travel writer and family were delighted by clean rooms, a warm pool and a friendly bear.', note: 'Your travel writer has not left the building in years. The pines are nice, though.', harm: false, out: 'A reader notices that your travel writer\'s family has four children this month and none last month.' },
  { id: 'savings', from: 1979, to: 2009, who: 'Evergreen Savings', head: 'Smart Families Are Moving Their Nest Eggs', body: 'Experts say old passbook accounts are losing money every day. A new kind of account pays double, and the bank next door does not want you to know.', note: 'The experts sell the accounts. The small print is on another page, of another paper.', harm: true, out: 'Evergreen Savings closes on a Friday. Your readers remember where they read about it.' },
  { id: 'miracle', from: 1998, to: 2030, who: 'SlimTru Labs', head: 'Local Mom Discovers One Weird Trick', body: 'Dietitians hate her. This mother of three lost 40 pounds with a berry you have never heard of. Read her story below.', note: 'The local mom lives in every town at once. The berry is a raisin.', harm: true, out: 'The local mom turns out to be a stock photograph of a Danish dentist.' },
  { id: 'studio', from: 2010, to: 2030, who: 'Glimmer Phones', head: 'How One Phone Is Changing the Way We Live', body: 'Brought to life by our Brand Studio. We spent a week with the new Glimmer, and with ourselves.', note: 'It is a decent phone. The "Brand Studio" is the ad department with a sofa.', harm: false, out: 'Your own reporters tweet about the Brand Studio, and its sofa.' },
  { id: 'fracking', from: 2008, to: 2030, who: 'Friends of Valley Energy', head: 'Neighbors Agree: Drilling Brings Good Jobs', body: 'A growing number of your neighbors support the new wells. "It\'s about family," says one neighbor.', note: 'The Friends have one member, and it is Valley Energy.', harm: true, out: 'A reader looks up the Friends of Valley Energy. Their address is Valley Energy.' },
];

// ---- Both sides -------------------------------------------------------------------

export interface Voice {
  /** 0 speaks for side A, 1 for side B. */
  side: 0 | 1;
  who: string;
  says: string;
  /** What a telephone call finds out. */
  call: string;
}

export interface BalanceDef {
  id: string;
  from: number;
  to: number;
  question: string;
  a: string;
  b: string;
  /** Inches of the 12 that side A has earned: 11 or so when it is settled, 6 when it is open. */
  fair: number;
  voices: [Voice, Voice, Voice, Voice];
  /** What the record shows later. */
  out: string;
}

export const COLUMN = 12;

export const BALANCE: BalanceDef[] = [
  { id: 'milk', from: 1905, to: 1935, question: 'Should milk be heated before it is sold?', a: 'Heated milk saves infants', b: 'Raw milk is healthier', fair: 11,
    voices: [
      { side: 0, who: 'City health officer', says: 'Infant deaths fell by half in the wards with heated milk.', call: 'He has the death certificates, by ward, for six years.' },
      { side: 1, who: 'Dairymen\'s League', says: 'Heating kills the goodness in it.', call: 'New boilers would cost the League\'s members $40,000. It has no figures on infants.' },
      { side: 0, who: 'Children\'s hospital', says: 'We have seen the difference on our own beds.', call: 'The hospital buys milk from both kinds of dairy. No stake in either.' },
      { side: 1, who: 'Dr. P. Tillery', says: 'My patients thrive on raw milk.', call: 'Dr. Tillery is a doctor of divinity, and owns nine cows.' },
    ], out: 'The city makes heating the law. Infant deaths fall again.' },
  { id: 'highway', from: 1925, to: 2030, question: 'Should the new road go through town, or around it?', a: 'Through: it brings trade', b: 'Around: it spares homes', fair: 6,
    voices: [
      { side: 0, who: 'Merchants\' Association', says: 'Towns that were bypassed lost a third of their shops.', call: 'True of the three towns they picked. They own the shops, and say so.' },
      { side: 1, who: 'Eastside residents', says: 'Two hundred homes are in its path.', call: 'The surveyor\'s map agrees: 212 homes.' },
      { side: 0, who: 'Highway engineer', says: 'Through is shorter and $2 million cheaper.', call: 'His sums check out. He has not counted the homes.' },
      { side: 1, who: 'Professor of planning', says: 'Trade recovers. Neighborhoods do not.', call: 'Her study covers eleven towns, and cuts both ways in four of them.' },
    ], out: 'The council votes 4 to 3 after a long night. Both sides say your paper was fair.' },
  { id: 'leaded', from: 1924, to: 1975, question: 'Is lead in motor fuel a danger to the public?', a: 'Lead harms people', b: 'The amounts are safe', fair: 10,
    voices: [
      { side: 0, who: 'Public health professor', says: 'Lead is a poison at any dose we can measure.', call: 'She has blood samples from traffic policemen, and will show you.' },
      { side: 1, who: 'Fuel institute doctor', says: 'Lead is natural in the body. No harm is proven.', call: 'The fuel companies pay for his laboratory, and read his papers before he prints them.' },
      { side: 0, who: 'Refinery widow', says: 'Five men on his shift went mad and died.', call: 'The coroner\'s reports are public, and say what she says.' },
      { side: 1, who: 'Motor club', says: 'Without it, engines will knock.', call: 'True. Nobody asked about engines.' },
    ], out: 'Lead is taken out of fuel at last. Children\'s blood tests improve within a few years.' },
  { id: 'tobacco', from: 1950, to: 1985, question: 'Does smoking cause lung cancer?', a: 'Smoking causes cancer', b: 'The question is still open', fair: 11,
    voices: [
      { side: 0, who: 'University epidemiologist', says: 'Forty studies, one answer. Smokers die of it far more often.', call: 'Forty studies, in nine countries, by people who do not know each other.' },
      { side: 1, who: 'Tobacco Research Council', says: 'More research is needed.', call: 'Funded by six tobacco firms. A memo says: "Doubt is our product".' },
      { side: 0, who: 'Chest surgeon', says: 'I used to see one a year. Now it is one a day.', call: 'Hospital records bear her out. She has just quit.' },
      { side: 1, who: 'Statistician', says: 'Perhaps city air is to blame, not smoke.', call: 'A real scientist asking a real question. The studies had already checked for it.' },
    ], out: 'The Surgeon General reads the same forty studies and says so in public.' },
  { id: 'eggs', from: 1970, to: 2015, question: 'Are eggs bad for the heart?', a: 'Eggs raise heart risk', b: 'Eggs are fine', fair: 6,
    voices: [
      { side: 0, who: 'Heart clinic', says: 'Cholesterol blocks arteries, and eggs are full of it.', call: 'The first part is well shown. The second part is a guess about breakfast.' },
      { side: 1, who: 'Egg Board', says: 'The incredible egg is innocent.', call: 'It is the Egg Board. It has, however, cited a decent study.' },
      { side: 1, who: 'Nutrition researcher', says: 'Eaters of one egg a day did no worse in our study.', call: 'No egg money. The study is good, and small.' },
      { side: 0, who: 'Another researcher', says: 'In ours, they did a little worse.', call: 'Also good, also small. They have lunch together.' },
    ], out: 'New studies disagree, as before. Your readers have breakfast, knowing what is not known.' },
  { id: 'acid', from: 1972, to: 1995, question: 'Is power plant smoke killing the lakes?', a: 'Acid rain is killing them', b: 'The lakes are changing naturally', fair: 10,
    voices: [
      { side: 0, who: 'Lake survey', says: 'Rain downwind of the stacks is as sour as vinegar.', call: 'They have eleven years of rain in labelled bottles.' },
      { side: 1, who: 'Coal and Power Alliance', says: 'Lakes have always been acidic.', call: 'A few have. Not these ones: old fishing logs list trout by the hundred.' },
      { side: 0, who: 'Fishing guide', says: 'Nothing bites because nothing is there.', call: 'His last good season was the year before the tall stacks went up.' },
      { side: 1, who: 'Consulting chemist', says: 'Forest soil could explain it.', call: 'It explains one lake in twenty, he agrees, when you ask him.' },
    ], out: 'The stacks get scrubbers. In ten years there are trout again.' },
  { id: 'vaccines', from: 1998, to: 2030, question: 'Do childhood vaccines cause autism?', a: 'They do not', b: 'They might', fair: 12,
    voices: [
      { side: 0, who: 'Children\'s hospital', says: 'We looked at half a million children. There is no link.', call: 'The records are from a national registry, and anyone can check them.' },
      { side: 1, who: 'The doctor who said so', says: 'My study of twelve children raised questions.', call: 'The journal withdrew it. He had been paid by lawyers, and has lost his license.' },
      { side: 0, who: 'Autistic adult', says: 'I was like this before my first shot. Ask my mother.', call: 'You ask her mother. She was.' },
      { side: 1, who: 'Celebrity parent', says: 'I trust my instincts.', call: 'She sells vitamins.' },
    ], out: 'Measles comes back in the counties that got the "both sides" story.' },
  { id: 'climate', from: 1988, to: 2030, question: 'Are people warming the climate?', a: 'Yes, mostly by burning fuel', b: 'It is a natural cycle', fair: 11,
    voices: [
      { side: 0, who: 'University climate group', says: 'The warming matches the fuel we burn, and nothing else fits.', call: 'So say the science academies of nearly every country that has one.' },
      { side: 1, who: 'Institute for Sound Energy', says: 'Climate has always changed.', call: 'Paid for by two oil firms, whose own scientists warned them years ago.' },
      { side: 0, who: 'Orchard keeper', says: 'My grandfather\'s book has the blossom three weeks later.', call: 'The book goes back to 1911, and it does.' },
      { side: 1, who: 'Television weatherman', says: 'I can\'t predict next week. How can they do 2050?', call: 'A fair question with an answer: climate is the average, not the Tuesday.' },
    ], out: 'The river gauge, the orchard book and the insurers all come to agree.' },
  { id: 'phones', from: 2012, to: 2030, question: 'Should phones be banned in schools?', a: 'Ban them', b: 'Teach with them', fair: 6,
    voices: [
      { side: 0, who: 'Head teacher', says: 'They talk to each other at lunch again.', call: 'Her school saw calmer breaks. Grades moved a little, or not at all.' },
      { side: 1, who: 'Parent of a diabetic child', says: 'Her phone reads her blood sugar.', call: 'It does. Most bans allow for this; some forget to.' },
      { side: 0, who: 'Psychologist', says: 'Heavy use goes with worse sleep and mood.', call: 'Goes with, yes. Which one causes the other is still being argued.' },
      { side: 1, who: 'Pupil', says: 'You banned it and I read this on a laptop.', call: 'Verified.' },
    ], out: 'The board tries a ban at one school and not at another, and will look at the numbers.' },
];

// ---- The copy desk's notes ----------------------------------------------------------

export type LessonId = 'photo' | 'ad' | 'balance' | 'secondhand' | 'mustrun';
export const LESSON_IDS: LessonId[] = ['photo', 'ad', 'balance', 'secondhand', 'mustrun'];

export const LESSONS: Record<LessonId, { name: string; skill: string; intro: string }> = {
  photo: { name: 'A picture can lie', skill: 'Look for shadows, seams and repeats. Then ask where and when it was taken.', intro: 'A photograph has just landed on your desk. Before it runs, take the loupe to it: shadows, edges, anything that repeats, anything out of season. An honest picture with a false caption is still a false picture.' },
  ad: { name: 'Is it news, or is it paid for?', skill: 'If someone paid for it, the reader has a right to know. A label does not make a false claim true.', intro: 'The advertising manager has a story that somebody would like to pay you to print. Labelled, it is an advertisement. Unlabelled, it is a lie with a fee attached. If the claim itself is false, even a label will not help the reader who believes it.' },
  balance: { name: 'Two sides are not always equal', skill: 'Give each side the space its evidence has earned, not half each by habit.', intro: 'Two sides want space in your column. Half each looks fair, and sometimes it is: some questions really are open. But when nearly all the evidence is on one side, half each tells readers something untrue. Telephone the sources, then divide the inches.' },
  secondhand: { name: 'Who saw it happen?', skill: 'Copy from your own reporter is worth more than copy from someone who heard it.', intro: 'That story came off a rival\'s wire, not from a bureau of ours. We are repeating what somebody else says they were told. Run it if you must, but the plain headline is the one you can take back.' },
  mustrun: { name: 'One voice in every town', skill: 'When every local paper says the same words, ask who wrote them.', intro: 'A must-run order prints the same words in every town we own. It is quick, and it sells. But readers trust a local paper because somebody local chose what is in it, and they notice when nobody did.' },
};

export function copyChief(year: number): string {
  return year < 1935 ? 'Mabel Odell, copy chief' : year < 1975 ? 'Walt Kessler, copy chief' : year < 2010 ? 'Ruth Abara, standards editor' : 'Dev Haddad, standards editor';
}
