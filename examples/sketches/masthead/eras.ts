import type { EdgeKind } from './world';

/**
 * Eras, technology and the media market over 1890 to 2035. Market curves
 * are keyframes interpolated by year. Money is in constant dollars, so a
 * fair cover price is about the same in every era and numbers compare.
 */

export type EraId = 'penny' | 'wire' | 'broadcast' | 'cable' | 'web' | 'feed' | 'synthetic';

export interface Era {
  id: EraId;
  name: string;
  from: number;
  /** What the night desk works from in this era. */
  desk: string;
  blurb: string;
}

export const ERAS: Era[] = [
  { id: 'penny', name: 'The Penny Press', from: 1890, desk: 'telegraph slips and tips from the street', blurb: 'Newsboys cry the morning edition. Hand presses, horse wagons and the rail mail. Sensation sells, and patent tonics buy the ads.' },
  { id: 'wire', name: 'Wire and Wireless', from: 1920, desk: 'the clattering teletype', blurb: 'Wire services feed every desk the same news. Trucks replace wagons. Radio brings the news into the parlor first.' },
  { id: 'broadcast', name: 'The Broadcast Age', from: 1950, desk: 'teletype and the TV in the corner', blurb: 'Television takes the evening. Suburbs boom, highways open, offset presses print in color. Department store ads fill the pages.' },
  { id: 'cable', name: 'Cable and Chains', from: 1980, desk: 'faxes and the 24-hour cable feed', blurb: 'News never sleeps on cable. Chains buy up family papers. Desktop computers set the type. Satellite printing makes a national paper possible.' },
  { id: 'web', name: 'The Web', from: 1995, desk: 'email tips and a dial-up wire', blurb: 'Readers go online and free classified sites take the want ads. A website costs little; making it pay is another matter.' },
  { id: 'feed', name: 'The Feed', from: 2008, desk: 'a trending dashboard and a phone full of alerts', blurb: 'Social feeds decide who sees what. Outrage travels; corrections do not. Platforms take the ad money, then change the rules.' },
  { id: 'synthetic', name: 'The Synthetic Age', from: 2022, desk: 'a firehose of posts, some written by machines', blurb: 'Machine-written filler floods the feeds. Trust is the only thing that cannot be faked, and readers pay for it directly.' },
];

export function eraAt(year: number): Era {
  let e = ERAS[0]!;
  for (const x of ERAS) if (year >= x.from) e = x;
  return e;
}

export function eraIndex(year: number): number {
  return ERAS.indexOf(eraAt(year));
}

type Keys = [number, number][];

function curve(keys: Keys, year: number): number {
  if (year <= keys[0]![0]) return keys[0]![1];
  for (let i = 1; i < keys.length; i++) {
    const [y1, v1] = keys[i]!;
    if (year <= y1) {
      const [y0, v0] = keys[i - 1]!;
      return v0 + ((v1 - v0) * (year - y0)) / (y1 - y0);
    }
  }
  return keys[keys.length - 1]![1];
}

/** Share of townsfolk who buy a printed daily paper. */
export const printReach = (y: number) => curve([[1890, 0.3], [1915, 0.4], [1930, 0.42], [1950, 0.4], [1970, 0.34], [1990, 0.26], [2005, 0.17], [2015, 0.075], [2035, 0.025]], y);
/** Share of townsfolk who read news online. */
export const digitalReach = (y: number) => curve([[1994, 0], [1998, 0.04], [2005, 0.18], [2012, 0.38], [2020, 0.55], [2035, 0.6]], y);
/** Print display ad market, relative. */
export const adIndex = (y: number) => curve([[1890, 0.75], [1920, 0.95], [1950, 1.2], [1975, 1.3], [1995, 1.25], [2005, 0.85], [2012, 0.45], [2020, 0.3], [2035, 0.22]], y);
/** Classified ads as extra print revenue, relative to display. Free sites erase them. */
export const classifieds = (y: number) => curve([[1890, 0.25], [1950, 0.45], [1990, 0.6], [1998, 0.55], [2008, 0.08], [2035, 0.02]], y);
/** Digital ad revenue per online reader per week, after the platforms' cut. */
export const digitalAdYield = (y: number) => curve([[1995, 0.09], [2005, 0.06], [2012, 0.035], [2020, 0.022], [2035, 0.015]], y);
/** How much sensation sells (adds to appeal per point of heat). */
export const heatPull = (y: number) => curve([[1890, 0.35], [1910, 0.3], [1930, 0.15], [1960, 0.06], [1990, 0.12], [2008, 0.25], [2016, 0.45], [2035, 0.4]], y);
/** How much readers mind a paper whose politics differ from theirs. */
export const polarization = (y: number) => curve([[1890, 0.55], [1930, 0.4], [1960, 0.25], [1990, 0.35], [2010, 0.6], [2035, 0.75]], y);
/** Newsprint and ink per printed copy. */
export const paperCost = (y: number) => curve([[1890, 0.1], [1920, 0.085], [1950, 0.075], [1975, 0.09], [1995, 0.11], [2010, 0.13], [2035, 0.16]], y);
/** A reporter's weekly wage. */
export const wage = (y: number) => curve([[1890, 450], [1920, 600], [1950, 850], [1980, 1050], [2000, 1200], [2035, 1350]], y);
/** Fair cover price per copy. */
export const fairPrice = (y: number) => curve([[1890, 0.25], [1950, 0.35], [2000, 0.6], [2035, 1]], y);
/** Fair print ad rate, dollars per 1000 copies of circulation per week. */
export const fairAdRate = (y: number) => curve([[1890, 1500], [1950, 1900], [2000, 2000], [2035, 2100]], y);
/** Fair digital subscription per month. */
export const fairSub = (y: number) => curve([[2000, 6], [2015, 10], [2035, 14]], y);
/** Readers who pay directly (paywall and memberships), as a share of online readers, before trust. */
export const payingShare = (y: number) => curve([[2000, 0.008], [2010, 0.018], [2018, 0.04], [2035, 0.06]], y);

// ---- Vehicles and presses -------------------------------------------------

export type VehicleId = 'wagon' | 'rail' | 'truck' | 'van';

export interface Vehicle {
  id: VehicleId;
  name: string;
  glyph: string;
  from: number;
  until: number;
  /** Miles per hour on roads (and rails). */
  mph: number;
  /** Extra speed on highways. */
  highway: number;
  /** Copies one vehicle carries each morning. */
  capacity: number;
  cost: number;
  /** Per week, per vehicle. */
  upkeep: number;
  edges: EdgeKind[];
}

export const VEHICLES: Record<VehicleId, Vehicle> = {
  wagon: { id: 'wagon', name: 'Horse wagon', glyph: 'w', from: 1890, until: 1938, mph: 9, highway: 1, capacity: 1500, cost: 3000, upkeep: 110, edges: ['road'] },
  rail: { id: 'rail', name: 'Rail bundles', glyph: 'R', from: 1890, until: 1972, mph: 24, highway: 1, capacity: 9000, cost: 8000, upkeep: 420, edges: ['rail'] },
  truck: { id: 'truck', name: 'Delivery truck', glyph: 't', from: 1914, until: 9999, mph: 18, highway: 1.6, capacity: 3500, cost: 9000, upkeep: 240, edges: ['road', 'highway'] },
  van: { id: 'van', name: 'Bulk van', glyph: 'V', from: 1952, until: 9999, mph: 30, highway: 1.6, capacity: 7000, cost: 18000, upkeep: 360, edges: ['road', 'highway'] },
};

export type PressId = 'flatbed' | 'rotary' | 'offset' | 'digital';

export interface Press {
  id: PressId;
  name: string;
  from: number;
  /** Copies per morning. */
  capacity: number;
  cost: number;
  upkeep: number;
  /** Multiplies newsprint and ink per copy. */
  inkK: number;
}

export const PRESSES: Record<PressId, Press> = {
  flatbed: { id: 'flatbed', name: 'Flatbed press', from: 1890, capacity: 5000, cost: 12000, upkeep: 100, inkK: 1.15 },
  rotary: { id: 'rotary', name: 'Rotary press', from: 1890, capacity: 22000, cost: 90000, upkeep: 700, inkK: 1 },
  offset: { id: 'offset', name: 'Offset web press', from: 1958, capacity: 70000, cost: 250000, upkeep: 1500, inkK: 0.82 },
  digital: { id: 'digital', name: 'Computer-to-plate line', from: 1992, capacity: 140000, cost: 420000, upkeep: 2200, inkK: 0.7 },
};
export const PRESS_ORDER: PressId[] = ['flatbed', 'rotary', 'offset', 'digital'];
/** A printing plant's building, before its press. */
export const PLANT_COST = 40000;
export const PLANT_UPKEEP = 100;
/** A one-reporter bureau in another town. */
export const BUREAU_COST = 10000;

/** Presses start at 3 AM; readers want the paper by breakfast. */
export const PRESS_HOUR = 3;
export const FRESH_HOUR = 7;

/** Reader appeal for a copy that arrives at `hour` (24h clock). */
export function freshness(hour: number): number {
  if (hour <= FRESH_HOUR) return 1;
  if (hour >= 11) return 0.35;
  return 1 - (0.65 * (hour - FRESH_HOUR)) / (11 - FRESH_HOUR);
}

// ---- Holdings: broadcast and digital products ------------------------------

export type HoldingId = 'radio' | 'tv' | 'satellite' | 'website' | 'paywall' | 'app' | 'newsletter' | 'podcast';

export interface Holding {
  id: HoldingId;
  name: string;
  from: number;
  cost: number;
  upkeep: number;
  needs?: HoldingId;
  blurb: string;
}

export const HOLDINGS: Record<HoldingId, Holding> = {
  radio: { id: 'radio', name: 'Radio station', from: 1922, cost: 150000, upkeep: 900, blurb: 'Read your headlines on the air. Ad money until TV arrives, and your brand in every parlor.' },
  tv: { id: 'tv', name: 'TV station', from: 1952, cost: 1500000, upkeep: 6000, blurb: 'Local evening news. Very profitable for decades, then less so.' },
  satellite: { id: 'satellite', name: 'Satellite edition', from: 1982, cost: 900000, upkeep: 5000, blurb: 'Send pages by satellite to contract printers: sell a print edition in every national market you enter.' },
  website: { id: 'website', name: 'Website', from: 1995, cost: 60000, upkeep: 1200, blurb: 'Every story online, read anywhere. Readers come; the ad money per reader is thin.' },
  paywall: { id: 'paywall', name: 'Paywall', from: 2003, cost: 40000, upkeep: 300, needs: 'website', blurb: 'Charge online readers. Fewer of them, but the loyal ones pay, more so the more they trust you.' },
  app: { id: 'app', name: 'Phone app', from: 2010, cost: 150000, upkeep: 1500, needs: 'website', blurb: 'Alerts on every lock screen: more online readers who come straight to you, not through a feed.' },
  newsletter: { id: 'newsletter', name: 'Newsletters', from: 2013, cost: 20000, upkeep: 400, needs: 'website', blurb: 'Morning briefings by email. Direct to readers; no platform in between.' },
  podcast: { id: 'podcast', name: 'Podcast', from: 2016, cost: 50000, upkeep: 900, needs: 'website', blurb: 'A daily show. Sponsorships, and your reporters become voices people know.' },
};
export const HOLDING_ORDER: HoldingId[] = ['radio', 'tv', 'satellite', 'website', 'paywall', 'app', 'newsletter', 'podcast'];

/** Weekly revenue of a broadcast holding, before upkeep, scaled by the paper's brand reach (0..1). */
export function broadcastIncome(id: HoldingId, year: number, reach: number): number {
  const k = 0.35 + 0.65 * reach;
  if (id === 'radio') return k * curve([[1922, 1200], [1935, 4200], [1950, 4600], [1960, 2200], [1990, 1600], [2035, 900]], year);
  if (id === 'tv') return k * curve([[1952, 6000], [1965, 22000], [1990, 26000], [2005, 18000], [2020, 9000], [2035, 6000]], year);
  if (id === 'podcast') return k * curve([[2016, 1500], [2022, 3200], [2035, 3500]], year);
  return 0;
}

// ---- National markets -----------------------------------------------------

export interface Market {
  name: string;
  /** Adult readers in the market, in thousands. */
  people: number;
  /** Strength of national rivals there. */
  rivals: number;
  /** Where it sits on the national map. */
  x: number;
  y: number;
}

export const MARKETS: Market[] = [
  { name: 'Northern Coast', people: 9000, rivals: 6, x: 58, y: 9 },
  { name: 'Lake Country', people: 7000, rivals: 4, x: 41, y: 10 },
  { name: 'Great Plains', people: 4000, rivals: 2, x: 30, y: 19 },
  { name: 'Gulf Shore', people: 6000, rivals: 3, x: 40, y: 30 },
  { name: 'High Desert', people: 3000, rivals: 2, x: 16, y: 25 },
  { name: 'Pacific Rim', people: 9500, rivals: 5, x: 6, y: 14 },
];
/** Entering a national market: distribution deals, a bureau and promotion. */
export const MARKET_ENTRY = 400000;
export const MARKET_UPKEEP = 4000;
