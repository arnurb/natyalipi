import type { RegionDef } from './world';

/**
 * The five scenarios, 1902 to 2024. Each is a region, a stretch of years, a
 * starting position and three sets of goals: bronze, silver and gold. A
 * medal is won the first week all of its goals hold.
 */

export type Metric = 'papers' | 'clients' | 'readers' | 'value' | 'fortune' | 'trust' | 'civic' | 'deserts' | 'beats' | 'takeovers' | 'control' | 'served';

export interface Goal {
  m: Metric;
  /** 'min' needs at least v, 'max' at most v. */
  op: 'min' | 'max';
  v: number;
}
export type Medal = 'bronze' | 'silver' | 'gold';
export const MEDALS: Medal[] = ['bronze', 'silver', 'gold'];

export const METRIC_NAME: Record<Metric, string> = {
  papers: 'Papers you own',
  clients: 'Client papers on your wire',
  readers: 'Readers of your papers',
  value: 'Company value',
  fortune: 'Your own fortune',
  trust: 'Trust',
  civic: 'Average civic health',
  deserts: 'News deserts in the region',
  beats: 'Beats on your wire',
  takeovers: 'Rival companies taken over',
  control: 'Your share of your company',
  served: 'Towns reading your copy',
};

export interface Scenario {
  id: string;
  name: string;
  start: number;
  end: number;
  region: RegionDef;
  brief: string;
  /** What this scenario is about, for the briefing's side note. */
  theme: string;
  cash: number;
  /** Share of the company you hold, in percent. */
  own: number;
  /** Which rival owners take part (indexes into OWNERS). */
  rivals: number[];
  /** Rival opening strength. */
  rivalK: number;
  /** Towns where you begin with a paper (city indexes). */
  papers: number[];
  goals: Record<Medal, Goal[]>;
}

const min = (m: Metric, v: number): Goal => ({ m, op: 'min', v });
const max = (m: Metric, v: number): Goal => ({ m, op: 'max', v });

export const SCENARIOS: Scenario[] = [
  {
    id: 'firstwire', name: 'The First Wire', start: 1902, end: 1914, cash: 210000, own: 60, rivals: [2], rivalK: 0.6, papers: [0],
    region: {
      seed: 11, coast: 'east', rugged: 0.35, river: true,
      cities: [['Tamsin', 'mill', 34], ['Greyport', 'port', 86], ['Halden', 'capital', 62], ['Corrie', 'farm', 14], ['Mossgate', 'college', 21], ['Pike Hollow', 'mining', 19], ['Saltby', 'resort', 15], ['Dunmarrow', 'mill', 27]],
      sites: [['capitol'], ['courthouse'], ['harbor'], ['ballpark'], ['university']],
    },
    brief: 'Your Morning Dispatch does well in one mill town, and a paper in one town can only cover so much. String a telegraph wire to where the news happens, and let one reporter\'s story run in every town on the line.',
    theme: 'Learn the trade: bureaus gather the news, wires carry it, papers sell it.',
    goals: { bronze: [min('beats', 3), min('papers', 2)], silver: [min('papers', 3), min('clients', 2), min('readers', 14000)], gold: [min('papers', 4), min('served', 8), min('readers', 24000), min('trust', 60)] },
  },
  {
    id: 'circulation', name: 'The Circulation War', start: 1922, end: 1936, cash: 340000, own: 52, rivals: [1, 2], rivalK: 1, papers: [1, 3],
    region: {
      seed: 23, coast: 'south', rugged: 0.5, river: true,
      cities: [['Calder City', 'capital', 118], ['Port Verity', 'port', 142], ['Ashlar', 'mill', 58], ['Oxbow', 'farm', 22], ['Minver', 'college', 30], ['Coalbrook', 'mining', 33], ['Larkspur', 'resort', 24], ['Tarn Hill', 'suburb', 29], ['Wickersham', 'mill', 41]],
      sites: [['capitol'], ['exchange'], ['courthouse'], ['ballpark'], ['theater'], ['harbor']],
    },
    brief: 'Colonel Barnaby Thrupp prints the loudest papers in the country and means to print the only ones. Photographs have reached the front page, and not all of them are honest.',
    theme: 'Hold your readers against a sensational rival without becoming one.',
    goals: { bronze: [min('readers', 60000), min('papers', 4)], silver: [min('readers', 80000), min('value', 1500000), min('trust', 50)], gold: [min('readers', 105000), min('value', 2500000), min('trust', 65)] },
  },
  {
    id: 'smoke', name: 'Smoke Signals', start: 1952, end: 1966, cash: 520000, own: 50, rivals: [0, 3], rivalK: 1, papers: [0, 4],
    region: {
      seed: 37, coast: 'none', rugged: 0.8, river: true,
      cities: [['Fairhaven', 'capital', 160], ['Leaf River', 'farm', 48], ['Burley', 'mill', 92], ['Stillwater', 'suburb', 66], ['Kingsgrant', 'college', 57], ['Ember Gap', 'mining', 38], ['Rosewick', 'farm', 29], ['Highmoor', 'resort', 25], ['Cutler', 'mill', 73]],
      sites: [['capitol'], ['university'], ['airfield'], ['exchange'], ['courthouse'], ['ballpark']],
    },
    brief: 'Tobacco built this valley, buys a quarter of its advertising, and has a new study it would like you to print. The university has forty that say otherwise. Television is in every parlor.',
    theme: 'Report settled science as settled while its loudest critics pay your bills.',
    goals: { bronze: [min('readers', 60000), min('beats', 5)], silver: [min('readers', 85000), min('trust', 60), min('clients', 2)], gold: [min('readers', 115000), min('trust', 75), min('civic', 60)] },
  },
  {
    id: 'merger', name: 'The Merger Years', start: 1982, end: 1996, cash: 1100000, own: 34, rivals: [0, 1, 3], rivalK: 1.25, papers: [0, 2, 6],
    region: {
      seed: 41, coast: 'west', rugged: 0.6, river: true,
      cities: [['Meridian Bay', 'port', 310], ['Solano Flats', 'suburb', 140], ['Granite City', 'capital', 205], ['Palisade', 'college', 88], ['Redmond Cut', 'mining', 44], ['Harvest', 'farm', 39], ['Coronet', 'suburb', 120], ['Windlass', 'resort', 52], ['Foundry', 'mill', 97], ['Sawtooth', 'mill', 61]],
      sites: [['exchange'], ['capitol'], ['ballpark'], ['theater'], ['university'], ['courthouse'], ['harbor']],
    },
    brief: 'You own a third of your own company, and Silas Merrow has been buying the rest of it on borrowed money. Eat or be eaten: the market is open, and every owner in the region is for sale.',
    theme: 'Keep control of your company, and take over someone else\'s.',
    goals: { bronze: [min('control', 45), min('papers', 5)], silver: [min('takeovers', 1), min('value', 6000000)], gold: [min('takeovers', 2), min('control', 51), min('fortune', 5000000)] },
  },
  {
    id: 'deserts', name: 'News Deserts', start: 2006, end: 2024, cash: 1500000, own: 55, rivals: [0, 3], rivalK: 1.1, papers: [0, 1, 4],
    region: {
      seed: 59, coast: 'east', rugged: 0.5, river: true,
      cities: [['Lockhart', 'capital', 230], ['Port Amity', 'port', 180], ['Cinderford', 'mill', 74], ['Vesper', 'farm', 21], ['Tollgate', 'suburb', 135], ['Hartwell', 'college', 82], ['Low Creek', 'mining', 26], ['Marram', 'resort', 33], ['Ferris', 'mill', 55], ['Plainview', 'farm', 18]],
      sites: [['capitol'], ['courthouse'], ['university'], ['ballpark'], ['theater'], ['exchange']],
    },
    brief: 'Readers have moved to their phones and the advertisers went with them. Every year another town loses its last reporter, and something goes quietly wrong there soon after. Keep the lights on in as many newsrooms as you can.',
    theme: 'Keep local news alive when the market says not to.',
    goals: { bronze: [max('deserts', 3), min('served', 7), min('papers', 5)], silver: [max('deserts', 1), min('civic', 46), min('served', 9)], gold: [max('deserts', 0), min('civic', 56), min('trust', 72), min('served', 10)] },
  },
];

/** Goals for the sandbox, scaled by how long it runs. */
export const SANDBOX_GOALS: Record<Medal, Goal[]> = {
  bronze: [min('papers', 4), min('beats', 4)],
  silver: [min('papers', 6), min('trust', 60), min('served', 8)],
  gold: [min('served', 10), min('trust', 72), min('civic', 62), min('takeovers', 1)],
};

export interface Owner {
  name: string;
  company: string;
  /** What its papers are called: "The Halden Ledger". */
  title: string;
  creed: string;
  /** Reporters it likes to keep per paper, sensation of its front pages, appetite for shares, appetite to expand. */
  staff: number;
  heat: number;
  raid: number;
  grow: number;
  cash: number;
  art: string[];
}

export const PLAYER_ART = [
  '    ______    ',
  '   /______\\   ',
  '  _|______|_  ',
  '   | o  o |   ',
  '   |  ..  |   ',
  '   |  --  |   ',
  '    \\____/    ',
  '  __/ \\/ \\__  ',
  ' /   |[]|   \\ ',
];

export const OWNERS: Owner[] = [
  {
    name: 'Augusta Vane', company: 'Vane Consolidated', title: 'Ledger', creed: 'One newsroom can fill forty papers.', staff: 1, heat: 0.15, raid: 0.35, grow: 0.9, cash: 1,
    art: ['    .-~~-.    ', '   ( (  ) )   ', '   /------\\   ', '   | -  - |   ', '  o|  ,,  |o  ', '   |  __  |   ', '    \\____/    ', '  .-"oooo"-.  ', ' /  \\    /  \\ '],
  },
  {
    name: 'Ines Calloway', company: 'Calloway Trust', title: 'Standard', creed: 'Spend it on reporters. The rest is typesetting.', staff: 4, heat: 0, raid: 0.15, grow: 0.55, cash: 1.1,
    art: ['    ,;;;;,    ', '   ;;;;;;;;   ', '  ;;/----\\;;  ', '  ;| @--@ |;  ', '  ;|  ..  |;  ', '   |  \\/  |   ', '    \\____/    ', '   _/|  |\\_   ', '  /  \\  /  \\  '],
  },
  {
    name: 'Col. Barnaby Thrupp', company: 'Thrupp Newspapers', title: 'Blaze', creed: 'If it bleeds, it leads. If it doesn\'t, poke it.', staff: 2, heat: 0.9, raid: 0.3, grow: 1.1, cash: 1,
    art: ['   ________   ', '  /  ____  \\  ', ' (__/____\\__) ', '   | O  O |   ', '   |  ()  |   ', '  <=======>   ', '    \\_WW_/    ', '  .*|:::: |*. ', ' / *|:::: |* \\'],
  },
  {
    name: 'Silas Merrow', company: 'Merrow Holdings', title: 'Register', creed: 'I never read them. I just buy them.', staff: 1, heat: 0.3, raid: 1, grow: 0.5, cash: 1.5,
    art: ['    ______    ', '   /======\\   ', '   |      |   ', '   |[#]-[#]   ', '   |  <   |   ', '   |  ==_~|   ', '    \\____/    ', '  _/\\ || /\\_  ', ' |  \\\\||//  | '],
  },
];
