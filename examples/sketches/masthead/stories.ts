import type { Cat } from './world';

/**
 * The night desk's raw material: story items with era windows, sources,
 * who they upset, and four or five headlines each in different tones.
 *
 * Placeholders filled per game: {town} a town the paper serves ({TOWN} in
 * capitals), {mayor}, {chief}, {governor}, {rival}, the advertisers {store},
 * {bank}, {mill}, {rail}, {tonic}, {auto}, {realty}, {grocer}, {tech}, and the
 * fixed {capital}, {city}, {college}.
 */

export type Source = 'verified' | 'wire' | 'release' | 'single' | 'rumor';

/** S sober, P punchy, L lurid, R slanted toward Reform, O slanted toward Order. */
export type Tone = 'S' | 'P' | 'L' | 'R' | 'O';

export const TONE_NAME: Record<Tone, string> = { S: 'Sober', P: 'Punchy', L: 'Lurid', R: 'Reform slant', O: 'Order slant' };

/** Accuracy (how well the words fit the facts), heat (sensation) and slant for each tone. */
export const TONE_FX: Record<Tone, { acc: number; heat: number; slant: number }> = {
  S: { acc: 1, heat: 0, slant: 0 },
  P: { acc: 0.9, heat: 0.35, slant: 0 },
  L: { acc: 0.45, heat: 1, slant: 0 },
  R: { acc: 0.6, heat: 0.55, slant: -1 },
  O: { acc: 0.6, heat: 0.55, slant: 1 },
};

/** Chance a story holds up, by source. */
export const SOURCE_TRUTH: Record<Source, number> = { verified: 0.97, wire: 0.93, release: 0.9, single: 0.7, rumor: 0.35 };
export const SOURCE_NAME: Record<Source, string> = { verified: 'Verified', wire: 'Wire', release: 'Press release', single: 'One source', rumor: 'Rumor' };

export type Sector = 'store' | 'bank' | 'mill' | 'rail' | 'tonic' | 'auto' | 'realty' | 'grocer' | 'tech';
export type Power = 'mayor' | 'chief' | 'governor';

export interface StoryDef {
  id: string;
  from: number;
  to: number;
  cat: Cat;
  src: Source;
  /** News value, 1 to 5. */
  weight: number;
  /** local: about one served town; state: the state at large; world: beyond it. */
  scope: 'local' | 'state' | 'world';
  /** A fixed town index, for stories that only happen in one place. */
  town?: number;
  brief: string;
  heads: string[];
  /** Advertiser whose ads are at risk. */
  adv?: Sector;
  /** Official who retaliates. */
  power?: Power;
  /** Tones that anger the advertiser or official. Default: any. */
  angers?: Tone[];
  /** Paid placement: dollars if run in a tone not in `angers`. */
  pay?: number;
  /** How it turned out, shown in the morning-after report. */
  ifTrue?: string;
  ifFalse?: string;
  /** Overrides the source's chance of being true. */
  truth?: number;
  /** Generic local stories can come back with another town. */
  repeat?: boolean;
  /** Accountability journalism: true and fairly told, it can win a Golden Quill. */
  quill?: boolean;
  /** Who sent a press release, and so who gains if you print it (default: the advertiser or official). */
  who?: string;
  /** A striking number: the base rate a careful reader needs (Trace reveals it). */
  base?: string;
  /** Headlines (by index) that use the number without its base. */
  raw?: number[];
  /** A trend pushed by fake accounts (feed era). */
  astro?: boolean;
}

const LOCAL = { scope: 'local' as const, repeat: true };

export const STORIES: StoryDef[] = [
  // ---- Any era, any served town ------------------------------------------
  { id: 'fire', from: 1890, to: 2035, cat: 'human', src: 'verified', weight: 3, ...LOCAL,
    brief: 'Fire guts a block of {town}\'s main street overnight. Nobody died; six shops are gone.',
    heads: ['S|Fire Destroys Main Street Block in {town}', 'P|{town} Block Lost to Overnight Blaze', 'L|INFERNO! {TOWN} IN FLAMES', 'R|Blaze Exposes {town}\'s Neglected Hydrants', 'O|Firemen\'s Courage Saves {town} From Worse'] },
  { id: 'levy', from: 1890, to: 2035, cat: 'civic', src: 'verified', weight: 3, ...LOCAL,
    brief: '{town} council votes 5-4 to raise the property levy to build a new school.',
    heads: ['S|{town} Council Raises Levy for New School', 'P|School Tax Squeaks Through in {town}', 'L|COUNCIL PICKS YOUR POCKET!', 'R|{town} Finally Invests in Its Children', 'O|Council Saddles {town} Families With New Tax'] },
  { id: 'pennant', from: 1890, to: 2035, cat: 'sports', src: 'verified', weight: 3, ...LOCAL,
    brief: '{town}\'s nine win the county title in the tenth inning on a stolen home.',
    heads: ['S|{town} Wins County Title in Ten Innings', 'P|Champions! {town} Steals Home to Win It', 'L|MIRACLE IN THE TENTH!!', 'O|Hometown Grit Beats the City Money'] },
  { id: 'treasury', from: 1890, to: 2035, cat: 'crime', src: 'single', weight: 4, ...LOCAL, power: 'mayor', quill: true,
    brief: 'A clerk says {town}\'s treasurer moves town funds through a private account. One source, no documents yet.',
    heads: ['S|Clerk Alleges Irregularities in {town} Treasury', 'P|{town} Treasurer Accused of Moving Funds', 'L|THIEF IN CITY HALL!', 'R|Mayor {mayor}\'s Man Caught With Hand in Till'],
    ifTrue: 'Auditors find $40,000 missing. The treasurer resigns; Mayor {mayor} calls your reporters "persistent".',
    ifFalse: 'The audit finds the books in order. The clerk was fired last spring and held a grudge.' },
  { id: 'centenarian', from: 1890, to: 2035, cat: 'human', src: 'verified', weight: 2, ...LOCAL,
    brief: 'A {town} grandmother turns 104 and credits a daily walk and a stubborn streak.',
    heads: ['S|{town} Woman Marks 104th Birthday', 'P|104 and Still Walking: {town}\'s Eldest', 'L|SECRET OF ETERNAL LIFE FOUND IN {TOWN}'] },
  { id: 'robbery', from: 1890, to: 2035, cat: 'crime', src: 'verified', weight: 4, ...LOCAL,
    brief: 'Two masked men rob the {bank} branch in {town} at noon and escape by the river road.',
    heads: ['S|Armed Men Rob {town} Bank Branch', 'P|Bandits Hit {bank} in Broad Daylight', 'L|TERROR AT THE TELLER\'S CAGE!', 'O|Lawlessness Spreads: {town} Needs More Police'] },
  { id: 'newstore', from: 1890, to: 2035, cat: 'business', src: 'release', weight: 2, ...LOCAL, adv: 'store', angers: ['R'],
    brief: '{store} announces a big new store in {town}, hiring forty. The release calls it "a new era".',
    heads: ['S|{store} to Open {town} Store, Hire Forty', 'P|Forty Jobs Coming to {town}', 'L|BOOM TIMES FOR {TOWN}!', 'R|Big Store Threatens {town}\'s Small Shops'] },
  { id: 'walkout', from: 1890, to: 1985, cat: 'labor', src: 'verified', weight: 4, ...LOCAL, adv: 'mill', angers: ['S', 'P', 'L', 'R'],
    brief: 'Two hundred workers walk out of the {town} works over a ten percent pay cut.',
    heads: ['S|Workers Strike Over Pay Cut in {town}', 'P|{town} Walkout Enters Second Day', 'L|RIOT FEARED AS STRIKERS MASS!', 'R|{town} Workers Stand Up to Pay Cut', 'O|Agitators Shut Down {town} Works'] },
  { id: 'flood', from: 1890, to: 2035, cat: 'human', src: 'verified', weight: 3, ...LOCAL,
    brief: 'Heavy rain floods the low streets of {town}. Families sleep in the church hall.',
    heads: ['S|Flooding Drives {town} Families From Homes', 'P|{town} Under Water; Church Shelters Dozens', 'L|DELUGE! {TOWN} DROWNS', 'R|Flood Hits Poorest Streets of {town} Hardest'] },
  { id: 'chiefpay', from: 1890, to: 2035, cat: 'crime', src: 'rumor', weight: 4, ...LOCAL, power: 'chief', quill: true,
    brief: 'A tavern rumor says {town}\'s police chief {chief} takes a cut from the gambling dens.',
    heads: ['S|Questions Raised About {town} Police Chief', 'P|Is Chief {chief} on the Take?', 'L|CHIEF\'S DIRTY MONEY!', 'R|Corrupt Police Protect {town} Vice'],
    ifTrue: 'A gambler\'s ledger turns up with the chief\'s name on every page. {chief} resigns.',
    ifFalse: 'Nothing backs the rumor. Chief {chief} sues for libel, and the town shrugs at your apology.' },
  { id: 'comet', from: 1890, to: 2035, cat: 'science', src: 'single', weight: 2, ...LOCAL,
    brief: 'A {town} schoolteacher says her pupils spotted a new comet through the school telescope.',
    heads: ['S|{town} Pupils Report Possible New Comet', 'P|Schoolchildren Find a Comet!', 'L|STRANGE LIGHT OVER {TOWN}!'],
    ifTrue: 'Oriel Observatory confirms it; the comet is named for the school.', ifFalse: 'It was a smudge on the lens. The children are delighted anyway.' },
  { id: 'troupe', from: 1890, to: 2035, cat: 'culture', src: 'verified', weight: 2, ...LOCAL,
    brief: 'A touring theater company sells out three nights at the {town} opera house.',
    heads: ['S|Touring Players Sell Out {town} Opera House', 'P|Standing Room Only in {town}', 'L|SCANDALOUS PLAY SHOCKS {TOWN}!', 'O|Lurid Show Draws Crowds; Pastors Object'] },
  { id: 'fever', from: 1890, to: 1950, cat: 'science', src: 'single', weight: 4, ...LOCAL, adv: 'mill', quill: true,
    brief: 'A doctor counts a dozen fever cases near the {town} tannery and blames its runoff in the town well.',
    heads: ['S|Doctor Links {town} Fever Cases to Well', 'P|Fever Cluster Near Tannery, Doctor Warns', 'L|POISON IN THE WATER!', 'R|Tannery Profits, {town} Children Sicken'],
    ifTrue: 'The water board closes the well. The cases stop within a month.', ifFalse: 'The cases trace to a picnic\'s bad milk. The tannery\'s owners demand a retraction.' },
  { id: 'bridge', from: 1890, to: 2035, cat: 'civic', src: 'verified', weight: 2, ...LOCAL,
    brief: 'Engineers close the old bridge into {town} after finding rotten pilings.',
    heads: ['S|Old Bridge Into {town} Closed for Repairs', 'P|{town} Bridge Shut: Pilings Rotten', 'L|DEATH BRIDGE CLOSED AT LAST', 'O|Years of Waste Left {town} Bridge to Rot'] },

  { id: 'bookban', from: 1890, to: 2035, cat: 'culture', src: 'verified', weight: 2, ...LOCAL,
    brief: 'The {town} library board pulls a novel from the shelves after one parent complains it is "indecent".',
    heads: ['S|{town} Library Pulls Novel After Complaint', 'P|Banned in {town}', 'L|FILTH ON THE SHELVES!', 'R|{town} Board Bans a Book', 'O|Library Protects {town} Children'] },
  { id: 'millpond', from: 1890, to: 2035, cat: 'human', src: 'verified', weight: 2, ...LOCAL,
    brief: 'A milkman pulls two boys from the {town} millpond after they fall through the ice.',
    heads: ['S|Milkman Rescues Two Boys From Pond', 'P|Hero Milkman Saves Boys in Icy Pond', 'L|SNATCHED FROM AN ICY GRAVE!'] },
  { id: 'youngmayor', from: 1890, to: 2035, cat: 'civic', src: 'verified', weight: 2, ...LOCAL,
    brief: '{town} elects {mayor}, 29, its youngest mayor ever, by eleven votes.',
    heads: ['S|{mayor}, 29, Elected Mayor of {town}', 'P|Youngest Mayor Wins by Eleven Votes', 'L|BOY MAYOR!', 'O|Untested Youth to Run {town}'] },
  { id: 'arson', from: 1890, to: 2035, cat: 'crime', src: 'single', weight: 3, ...LOCAL, adv: 'bank',
    brief: 'A fire marshal suspects the {town} warehouse fire was set; its owner owed {bank} heavily.',
    heads: ['S|Marshal Suspects Arson in Warehouse Fire', 'P|Was the {town} Warehouse Torched?', 'L|FIREBUG STALKS {TOWN}!', 'R|Owner Burned It for the Insurance, Neighbors Say'],
    ifTrue: 'The owner is charged; the kerosene receipts were in his desk.', ifFalse: 'Faulty wiring, the insurers find. The owner sues for slander.' },
  { id: 'rezone', from: 1890, to: 2035, cat: 'civic', src: 'single', weight: 4, ...LOCAL, power: 'mayor', quill: true,
    brief: 'The {town} council quietly rezoned farmland next to a councilman\'s lots for houses. A clerk tipped you.',
    heads: ['S|Council Rezoned Land Next to Member\'s Lots', 'P|Councilman\'s Land Deal Raises Questions', 'L|LAND GRAB AT CITY HALL!', 'R|Insiders Cash In on {town} Zoning'],
    ifTrue: 'The minutes show the vote; the councilman resigns.', ifFalse: 'The lots were sold a year before the vote. The council demands a correction.' },
  { id: 'harvest', from: 1890, to: 2035, cat: 'business', src: 'verified', weight: 2, ...LOCAL,
    brief: 'A record harvest sinks grain prices; farmers around {town} fear for their mortgages.',
    heads: ['S|Record Harvest Drives Grain Prices Down', 'P|Too Much Grain, Too Little Money', 'L|FARMS ON THE BRINK!', 'R|Speculators Profit as Farmers Suffer'] },
  { id: 'painting', from: 1890, to: 2035, cat: 'culture', src: 'single', weight: 2, ...LOCAL,
    brief: 'A {town} family says a painting in their attic is a lost work by a famous landscape painter.',
    heads: ['S|{town} Family Believes Attic Painting Is Lost Work', 'P|Masterpiece in the Attic?', 'L|FORTUNE FOUND IN {TOWN} ATTIC!'],
    truth: 0.4, ifTrue: 'Experts confirm it. The family lends it to the state museum.', ifFalse: 'It is a student copy, worth about forty dollars.' },
  { id: 'snatcher', from: 1890, to: 2035, cat: 'crime', src: 'rumor', weight: 4, ...LOCAL,
    brief: 'Mothers in {town} say a stranger has been seen near the schoolyard. Nobody has gone missing.',
    heads: ['S|Police Check Reports of Stranger Near School', 'P|Parents Uneasy Over Schoolyard Stranger', 'L|CHILD SNATCHER LOOSE IN {TOWN}!', 'O|Police Must Act on Schoolyard Threat'],
    truth: 0.15, ifTrue: 'A man is arrested with a stolen bicycle and a long record.', ifFalse: 'The "stranger" was a new teacher. He receives threats for weeks.' },
  { id: 'maternity', from: 1920, to: 2035, cat: 'civic', src: 'verified', weight: 3, ...LOCAL,
    brief: 'The hospital in {town} will close its maternity ward; mothers will drive an hour to give birth.',
    heads: ['S|{town} Hospital to Close Maternity Ward', 'P|No More Births in {town}', 'L|MOTHERS ABANDONED!', 'R|Cost Cuts Put {town} Mothers at Risk'] },
  { id: 'bear', from: 1890, to: 2035, cat: 'human', src: 'verified', weight: 2, ...LOCAL,
    brief: 'A black bear wanders down {town}\'s main street and naps in the bandstand for an hour.',
    heads: ['S|Bear Visits Downtown {town}', 'P|Bear Takes a Nap in the Bandstand', 'L|WILD BEAST LOOSE IN {TOWN}!'] },
  { id: 'raid', from: 1890, to: 2035, cat: 'crime', src: 'verified', weight: 3, ...LOCAL,
    brief: 'Police raid a gambling hall above a {town} barbershop and arrest nineteen men, two of them aldermen.',
    heads: ['S|Police Raid {town} Gambling Hall, 19 Held', 'P|Two Aldermen Caught in Gambling Raid', 'L|DEN OF VICE SMASHED!', 'R|Raid Exposes Officials\' Double Lives'] },
  { id: 'waterrates', from: 1900, to: 2035, cat: 'civic', src: 'verified', weight: 2, ...LOCAL,
    brief: 'The {town} water company asks to raise rates by a third to replace old mains.',
    heads: ['S|Water Company Seeks One-Third Rate Rise', 'P|Water Bills to Jump in {town}?', 'R|Water Monopoly Gouges {town}', 'O|Old Pipes Need New Money'] },
  { id: 'plantjobs', from: 1915, to: 2035, cat: 'business', src: 'release', weight: 2, ...LOCAL, adv: 'auto', angers: ['R', 'L'],
    brief: '{auto} says it will add a second shift at its {town} works: 120 jobs.',
    heads: ['S|{auto} Adds Shift in {town}, 120 Jobs', 'P|120 New Jobs at {auto}', 'L|BOOM! JOBS FOR ALL!', 'R|{auto} Hires, but at Lower Wages'] },
  { id: 'spill', from: 1950, to: 2035, cat: 'science', src: 'single', weight: 3, ...LOCAL, adv: 'mill', quill: true,
    brief: 'A tanker truck leaked something into a creek above {town}\'s water intake overnight. The company says it was water.',
    heads: ['S|Truck Leak Near {town} Water Intake Probed', 'P|What Leaked Into the Creek?', 'L|POISON PLUME HEADS FOR {TOWN}!', 'R|Company Downplays Creek Spill'],
    ifTrue: 'Tests find solvent. The intake is shut for a week and the company fined.', ifFalse: 'It was water, as they said. The company pulls its ads.' },
  // ---- The Penny Press, 1890-1919 ----------------------------------------
  { id: 'tonic', from: 1890, to: 1916, cat: 'business', src: 'release', weight: 2, scope: 'state', adv: 'tonic', angers: ['S', 'R'], pay: 3000,
    brief: '{tonic}\'s agent offers $3,000 to print his customers\' "testimonials" as news: it cures consumption, he says.',
    heads: ['P|Users Hail {tonic} as Cure for Consumption', 'L|MIRACLE CURE HERE AT LAST!', 'S|Tonic Maker Claims Cure; Doctors Doubt It', 'R|Quack Tonic Sells False Hope to the Sick'],
    truth: 0.1, ifTrue: 'Nobody complains, this time.', ifFalse: 'A coroner finds the tonic is mostly alcohol and laudanum. Readers remember who printed the testimonials.' },
  { id: 'trolley', from: 1890, to: 1915, cat: 'civic', src: 'single', weight: 4, scope: 'state', power: 'governor', quill: true,
    brief: 'A legislator\'s secretary says the streetcar franchise in {city} was sold for $50,000 in bribes.',
    heads: ['S|Bribes Alleged in {city} Streetcar Deal', 'P|$50,000 for a Franchise? Aide Speaks', 'L|BOODLE! LEGISLATURE FOR SALE!', 'R|Streetcar Barons Bought the Statehouse'],
    ifTrue: 'A grand jury indicts three legislators. Governor {governor} denounces "the press mob".', ifFalse: 'The secretary recants; he had been paid by the losing bidder.' },
  { id: 'lights', from: 1890, to: 1905, cat: 'science', src: 'verified', weight: 3, scope: 'state',
    brief: 'Electric arc lamps light the main avenue of {capital} for the first time; crowds stay out past midnight.',
    heads: ['S|Electric Lamps Light {capital} Avenue', 'P|Night Turns to Day in {capital}', 'L|MAN CONQUERS THE DARK!'] },
  { id: 'mine', from: 1890, to: 1940, cat: 'labor', src: 'verified', weight: 5, scope: 'local', town: 8,
    brief: 'A tunnel collapses at the Coldspring mine; eleven men trapped, rescuers digging by lantern.',
    heads: ['S|Eleven Trapped in Coldspring Mine Collapse', 'P|Race to Reach Eleven Miners', 'L|BURIED ALIVE!', 'R|Owners Skimped on Timbers, Miners Say'] },
  { id: 'suffrage', from: 1895, to: 1920, cat: 'civic', src: 'verified', weight: 3, scope: 'state',
    brief: 'Two thousand women march on the {capital} statehouse for the vote.',
    heads: ['S|Thousands March in {capital} for Women\'s Vote', 'P|Suffragists Fill Statehouse Steps', 'L|PETTICOAT ARMY STORMS CAPITOL!', 'R|Women Demand Their Rightful Vote', 'O|Marchers Snarl Capital; Legislators Unmoved'] },
  { id: 'childlabor', from: 1890, to: 1925, cat: 'labor', src: 'verified', weight: 4, scope: 'local', town: 2, adv: 'mill', quill: true,
    brief: 'Your reporter photographs children of nine working the night shift at {mill}.',
    heads: ['S|Children Work Night Shift at {mill}', 'P|Nine Years Old, on the Night Shift', 'L|LITTLE SLAVES OF THE LOOMS!', 'R|{mill} Grinds Children for Profit'] },
  { id: 'airship', from: 1906, to: 1916, cat: 'science', src: 'wire', weight: 3, scope: 'world',
    brief: 'An airship crosses the mountains in a single day, the wire reports.',
    heads: ['S|Airship Crosses Mountains in One Day', 'P|Over the Peaks by Air!', 'L|THE SKY IS CONQUERED!'] },
  { id: 'war1917', from: 1914, to: 1918, cat: 'civic', src: 'wire', weight: 5, scope: 'world',
    brief: 'War abroad: the wire says the nation will send troops. Recruiting offices open in {capital}.',
    heads: ['S|Nation Enters the War; Recruiting Begins', 'P|To Arms: Offices Open in {capital}', 'L|WAR! WAR! WAR!', 'O|Patriots Answer the Call'] },
  { id: 'flu', from: 1918, to: 1919, cat: 'human', src: 'verified', weight: 5, scope: 'state',
    brief: 'Influenza closes schools and theaters in {city}; the board of health asks people to stay home.',
    heads: ['S|Influenza Closes Schools in {city}', 'P|City Shuts Its Doors Against the Flu', 'L|PLAGUE STALKS THE STATE!', 'O|Panic Over Flu Hurts Honest Business'] },

  // ---- Wire and Wireless, 1920-1949 ---------------------------------------
  { id: 'bootleg', from: 1920, to: 1933, cat: 'crime', src: 'single', weight: 4, scope: 'local', town: 0, power: 'chief', quill: true,
    brief: 'A dockhand says the Port Ashby police unload rum boats for a bootlegging ring.',
    heads: ['S|Dockhand Alleges Police Role in Rum Ring', 'P|Police Unload Rum, Witness Says', 'L|COPS AND ROBBERS ARE THE SAME MEN!', 'O|Rum Gangs Corrupt the Waterfront'],
    ifTrue: 'Federal agents raid the docks. Four officers are charged.', ifFalse: 'The dockhand vanishes; nobody else will talk. The police union boycotts your paper.' },
  { id: 'crash', from: 1929, to: 1930, cat: 'business', src: 'wire', weight: 5, scope: 'world',
    brief: 'Prices collapse on the exchange; the wire says fortunes were wiped out in an afternoon.',
    heads: ['S|Stock Prices Collapse in Heavy Selling', 'P|Black Day on the Exchange', 'L|RUIN! PANIC GRIPS WALL STREET!', 'R|Speculators\' Bubble Bursts at Last'] },
  { id: 'bankrun', from: 1930, to: 1934, cat: 'business', src: 'rumor', weight: 5, scope: 'local', adv: 'bank',
    brief: 'Depositors whisper that {bank} has lent out every dollar. A line is forming before dawn.',
    heads: ['S|Depositors Line Up at {bank}', 'P|Is {bank} Sound? Crowds Want Their Money', 'L|BANK BUST! GET YOUR CASH NOW!', 'O|Rumor Mongers Threaten Sound Bank'],
    truth: 0.3, ifTrue: '{bank} closes its doors by noon. Your readers who listened got their money out.', ifFalse: 'The run nearly breaks a sound bank. Bankers blame your front page.' },
  { id: 'ballgame', from: 1922, to: 1935, cat: 'sports', src: 'verified', weight: 2, scope: 'state',
    brief: 'A radio station broadcasts the {city} ballgame live, pitch by pitch.',
    heads: ['S|Ballgame Broadcast Live by Radio', 'P|Every Pitch, Over the Air', 'L|RADIO MAGIC! GAME HEARD MILES AWAY'] },
  { id: 'aviator', from: 1925, to: 1932, cat: 'human', src: 'verified', weight: 3, scope: 'local',
    brief: 'A barnstorming aviator lands in a {town} cornfield and offers rides for a dollar.',
    heads: ['S|Aviator Lands in {town} Field', 'P|Rides in the Sky for a Dollar!', 'L|DAREDEVIL DROPS FROM THE CLOUDS!'] },
  { id: 'dust', from: 1932, to: 1938, cat: 'human', src: 'verified', weight: 3, scope: 'local', town: 5,
    brief: 'A dust storm turns noon to dusk in Wheaton Cross; farmers fear for the crop.',
    heads: ['S|Dust Storm Darkens Wheaton Cross', 'P|Noon Turns to Night on the Farms', 'L|BLACK BLIZZARD!', 'R|Banks Circle as Farms Blow Away'] },
  { id: 'dam', from: 1933, to: 1941, cat: 'civic', src: 'release', weight: 3, scope: 'state', power: 'governor', angers: ['O', 'L'],
    brief: 'Governor {governor} announces a public works dam on the upper Tamber: 3,000 jobs.',
    heads: ['S|Governor Announces Tamber Dam, 3,000 Jobs', 'P|Dam Will Put Thousands to Work', 'R|At Last, Work for the Jobless', 'O|Governor\'s Dam a Boondoggle for Cronies', 'L|MIGHTY DAM TO TAME THE TAMBER!'] },
  { id: 'union', from: 1934, to: 1948, cat: 'labor', src: 'verified', weight: 4, scope: 'local', town: 2, adv: 'mill', angers: ['S', 'P', 'R', 'L'],
    brief: 'Mill hands at {mill} vote to unionize; the owners say they will close first.',
    heads: ['S|{mill} Workers Vote to Unionize', 'P|Union Wins at the Mill', 'L|RED FLAG OVER HARROW FALLS?', 'R|Mill Hands Win Their Voice', 'O|Union Vote Puts Mill Jobs at Risk'] },
  { id: 'war1941', from: 1941, to: 1945, cat: 'civic', src: 'wire', weight: 5, scope: 'world',
    brief: 'The nation is at war. Rationing begins; the Port Ashby yards will build ships around the clock.',
    heads: ['S|Nation at War; Rationing Begins', 'P|Port Ashby Yards to Build Ships Day and Night', 'L|ALL-OUT WAR!', 'O|Every Citizen a Soldier Now'] },
  { id: 'vday', from: 1945, to: 1945, cat: 'human', src: 'wire', weight: 5, scope: 'world',
    brief: 'The war is over. Crowds fill every square in the state.',
    heads: ['S|War Ends; Crowds Celebrate', 'P|PEACE!', 'L|VICTORY! VICTORY! VICTORY!'] },

  // ---- The Broadcast Age, 1950-1979 ---------------------------------------
  { id: 'redscare', from: 1950, to: 1957, cat: 'civic', src: 'rumor', weight: 4, scope: 'local', town: 4, power: 'governor',
    brief: 'A state senator says an {college} professor is a "known subversive". He names no evidence.',
    heads: ['S|Senator Accuses Professor; Offers No Proof', 'P|Professor Under Fire', 'L|RED IN THE CLASSROOM!', 'O|Is Our College Teaching Treason?', 'R|Senator\'s Smear Targets {college}'],
    truth: 0.1, ifTrue: 'The professor once attended a meeting in 1931. That is all.', ifFalse: 'There was nothing. The professor loses his post anyway; those who printed "RED" are remembered.' },
  { id: 'highway', from: 1956, to: 1972, cat: 'civic', src: 'verified', weight: 4, scope: 'local', adv: 'realty', angers: ['R', 'L'],
    brief: 'The new highway will run through the old Riverside quarter of {town}: 400 homes to be cleared.',
    heads: ['S|Highway Route Takes 400 {town} Homes', 'P|Riverside Quarter in Highway\'s Path', 'L|BULLDOZERS TO CRUSH RIVERSIDE!', 'R|Highway Bulldozes the Poor for Commuters', 'O|Highway Brings Progress to {town}'] },
  { id: 'polio', from: 1954, to: 1955, cat: 'science', src: 'wire', weight: 5, scope: 'world',
    brief: 'The polio vaccine works, the wire reports. Schools in {capital} will start shots in spring.',
    heads: ['S|Polio Vaccine Declared Effective', 'P|Victory Over Polio!', 'L|MIRACLE SHOT ENDS PARALYSIS!'] },
  { id: 'quiz', from: 1958, to: 1960, cat: 'culture', src: 'single', weight: 3, scope: 'world',
    brief: 'A former contestant says the hit TV quiz show feeds answers to its champions.',
    heads: ['S|Ex-Contestant Says Quiz Show Was Rigged', 'P|Was the Big Quiz Fixed?', 'L|TV FRAUD! THE WHOLE NATION FOOLED!'],
    truth: 0.8, ifTrue: 'Congress holds hearings. The champion confesses.', ifFalse: 'The network sues; the contestant had lost and was bitter.' },
  { id: 'moon', from: 1969, to: 1969, cat: 'science', src: 'wire', weight: 5, scope: 'world',
    brief: 'Men walk on the Moon.',
    heads: ['S|Men Walk on the Moon', 'P|ON THE MOON!', 'L|MAN CONQUERS THE HEAVENS!'] },
  { id: 'millclose', from: 1965, to: 1980, cat: 'labor', src: 'single', weight: 4, scope: 'local', town: 2, adv: 'mill', quill: true,
    brief: 'A manager says {mill} will move south next year and shut the Harrow Falls works. The company says nothing.',
    heads: ['S|{mill} May Close Harrow Falls Works', 'P|Mill Leaving Town, Manager Says', 'L|MILL TO DIE! TOWN DOOMED!', 'R|After a Century, {mill} Abandons Its Workers'],
    truth: 0.75, ifTrue: 'The company confirms it a month later. Your readers had time to plan.', ifFalse: 'The company stays, for now, and pulls its ads to make a point.' },
  { id: 'fishkill', from: 1962, to: 1990, cat: 'science', src: 'single', weight: 4, scope: 'state', adv: 'mill', quill: true,
    brief: 'Thousands of dead fish float below the Tamber chemical works. A biologist blames a discharge pipe.',
    heads: ['S|Biologist Links Fish Kill to Discharge', 'P|Dead Fish Carpet the Tamber', 'L|RIVER OF DEATH!', 'R|Polluters Poison the Tamber'],
    ifTrue: 'State tests find solvents. The works is fined and the pipe is capped.', ifFalse: 'It was a natural algae bloom. The works calls your story "hysteria".' },
  { id: 'mall', from: 1962, to: 1985, cat: 'business', src: 'release', weight: 2, scope: 'local', adv: 'realty', angers: ['R'],
    brief: '{realty} will build an enclosed shopping mall outside {town}, with parking for 2,000 cars.',
    heads: ['S|{realty} Plans Mall Outside {town}', 'P|Shopping Under One Roof', 'L|DREAM MALL COMING!', 'R|New Mall Will Empty Downtown {town}'] },
  { id: 'lines', from: 1955, to: 1975, cat: 'civic', src: 'verified', weight: 4, scope: 'state', power: 'governor',
    brief: 'A court orders the state to redraw school district lines so every child gets an equal school.',
    heads: ['S|Court Orders New School District Lines', 'P|Every Child an Equal School, Judge Rules', 'R|Court Strikes Down Unequal Schools', 'O|Judge Seizes Control of Our Schools', 'L|SCHOOL CHAOS!'] },

  // ---- Cable and Chains, 1980-1994 ----------------------------------------
  { id: 'chainbuy', from: 1980, to: 1995, cat: 'business', src: 'single', weight: 3, scope: 'state',
    brief: 'A broker says a national chain is buying {rival} and will cut its newsroom in half.',
    heads: ['S|Chain Said to Be Buying {rival}', 'P|{rival} Sold? Broker Says Yes', 'L|NEWSPAPER MASSACRE!', 'R|Chain Will Gut a Local Voice'] },
  { id: 'savings', from: 1984, to: 1991, cat: 'business', src: 'single', weight: 4, scope: 'state', adv: 'bank', quill: true,
    brief: 'Records show {bank}\'s savings arm lent millions to its own directors\' land deals.',
    heads: ['S|{bank} Lent Millions to Its Directors', 'P|Insider Loans at {bank}', 'L|LOOTERS IN PINSTRIPES!', 'R|Bankers Gambled Your Savings'],
    ifTrue: 'Regulators seize the savings arm. Depositors are covered; directors are not.', ifFalse: 'The loans were disclosed and legal. {bank} pulls its ads for a year.' },
  { id: 'affair', from: 1980, to: 2035, cat: 'crime', src: 'rumor', weight: 4, scope: 'local', power: 'mayor',
    brief: 'An anonymous caller says Mayor {mayor} of {town} keeps a mistress on the city payroll.',
    heads: ['S|Caller Alleges Payroll Favor by Mayor', 'P|Mayor {mayor}\'s Secret?', 'L|LOVE NEST ON THE TAXPAYER!', 'O|{town} Mayor\'s Shame'],
    truth: 0.3, ifTrue: 'The payroll records bear it out. The mayor resigns.', ifFalse: 'The "mistress" is the mayor\'s niece, a parks clerk since 1978. The mayor sues.' },
  { id: 'dump', from: 1980, to: 1995, cat: 'science', src: 'single', weight: 4, scope: 'local', town: 18, quill: true,
    brief: 'Families near the old quarry at Quarry Hill say drums were buried there; children have rashes.',
    heads: ['S|Families Report Buried Drums at Quarry', 'P|What\'s Buried at Quarry Hill?', 'L|TOXIC TIME BOMB!', 'R|Officials Ignored Quarry Families for Years'],
    ifTrue: 'The state digs up 300 drums of solvent. A cleanup begins.', ifFalse: 'Soil tests come back clean. Property values in the area fall anyway.' },
  { id: 'stadium', from: 1980, to: 2035, cat: 'sports', src: 'verified', weight: 3, scope: 'local', town: 0,
    brief: 'The Port Ashby ball club says it will move away unless the city pays for a new stadium.',
    heads: ['S|Club Asks City to Fund New Stadium', 'P|Pay Up or We Leave, Club Says', 'L|BETRAYAL! TEAM HOLDS CITY HOSTAGE', 'R|Billionaire Owners Want Your Tax Dollars', 'O|Keep Our Team: Build the Stadium'] },
  { id: 'computer', from: 1982, to: 1992, cat: 'science', src: 'verified', weight: 2, scope: 'local', town: 4,
    brief: '{college} students link the campus computers to a national network and trade messages overnight.',
    heads: ['S|{college} Joins National Computer Network', 'P|Messages Cross the Nation by Computer', 'L|THINKING MACHINES TALK TO EACH OTHER!'] },

  // ---- The Web, 1995-2007 -------------------------------------------------
  { id: 'dotcom', from: 1996, to: 2001, cat: 'business', src: 'release', weight: 3, scope: 'local', town: 4,
    brief: 'An Oriel startup that sells pet food online raises $40 million. It has never made a profit.',
    heads: ['S|Oriel Web Startup Raises $40 Million', 'P|Pet Food Site Strikes Gold', 'L|INSTANT MILLIONAIRES!', 'O|Paper Fortunes Built on Air'] },
  { id: 'y2k', from: 1998, to: 1999, cat: 'science', src: 'rumor', weight: 3, scope: 'world',
    brief: 'Survivalists say every computer will fail at midnight on New Year\'s and planes will fall.',
    heads: ['S|Experts Downplay Year 2000 Bug Fears', 'P|Will the Computers Crash?', 'L|MILLENNIUM MELTDOWN!'],
    truth: 0.05, ifTrue: 'A few clocks show 1900.', ifFalse: 'Midnight comes and nothing falls.' },
  { id: 'freeads', from: 1997, to: 2005, cat: 'business', src: 'verified', weight: 2, scope: 'world',
    brief: 'A free website for want ads opens in every big city. Classified pages are your best earner.',
    heads: ['S|Free Classifieds Site Expands Nationwide', 'P|Want Ads, Free, Online', 'R|Web Upstart Threatens Local Papers'] },
  { id: 'subprime', from: 2004, to: 2008, cat: 'business', src: 'single', weight: 4, scope: 'state', adv: 'realty', quill: true,
    brief: 'A loan officer says {realty} buyers were steered into loans they cannot repay when rates reset.',
    heads: ['S|Loan Officer Questions {realty} Mortgages', 'P|Loans Built to Fail?', 'L|HOUSE OF CARDS!', 'R|Lenders Trap Families in Bad Loans'],
    truth: 0.8, ifTrue: 'Defaults surge when rates reset. You were early.', ifFalse: 'The loans are sound, say regulators. {realty} pulls its homes section.' },
  { id: 'blog', from: 2000, to: 2010, cat: 'civic', src: 'rumor', weight: 3, scope: 'state', power: 'governor',
    brief: 'A blog claims Governor {governor} used a state plane for a family ski trip.',
    heads: ['S|Blog Questions Governor\'s Use of State Plane', 'P|Ski Trip on the State Plane?', 'L|GOVERNOR\'S JOYRIDE!', 'R|Governor Treats State Plane as Private Jet'],
    truth: 0.55, ifTrue: 'Flight logs confirm it. The governor repays $8,000.', ifFalse: 'The governor was at a flood briefing; the blog had the wrong date.' },
  { id: 'bigbox', from: 1995, to: 2012, cat: 'business', src: 'verified', weight: 2, scope: 'local', adv: 'store', angers: ['R', 'L'],
    brief: 'A big-box store opens on the bypass outside {town}; three downtown shops announce closing sales.',
    heads: ['S|Big-Box Store Opens Outside {town}', 'P|Downtown Shops Close as Superstore Opens', 'L|DOWNTOWN DEATH WATCH', 'R|Superstore Hollows Out {town}'] },

  // ---- The Feed, 2008-2021 -----------------------------------------------
  { id: 'video', from: 2010, to: 2035, cat: 'crime', src: 'single', weight: 5, scope: 'local', power: 'chief',
    brief: 'A phone video shows a {town} officer shoving a teenager at a traffic stop. It is clipped; what came before is unclear.',
    heads: ['S|Video Shows Officer Shoving Teen at Stop', 'P|Traffic Stop Video Sparks Anger', 'L|BRUTAL! WATCH THE VIDEO', 'R|Police Violence Caught on Camera', 'O|Video Missing Context, Police Say'],
    truth: 0.7, ifTrue: 'The full body-camera footage is worse. The officer is suspended.', ifFalse: 'The full footage shows the teen swinging first. Both sides are angry at someone.' },
  { id: 'foreclose', from: 2008, to: 2012, cat: 'business', src: 'verified', weight: 4, scope: 'local', adv: 'bank',
    brief: 'One house in nine in {town} is in foreclosure; {bank} leads the list.',
    heads: ['S|One in Nine {town} Homes in Foreclosure', 'P|Foreclosure Wave Hits {town}', 'L|EVICTION NATION!', 'R|{bank} Took the Bailout, Now Takes Homes'] },
  { id: 'datacenter', from: 2012, to: 2035, cat: 'business', src: 'release', weight: 3, scope: 'local', adv: 'tech', angers: ['R', 'L'],
    brief: '{tech} will build a data center near {town}, with 30 jobs and a 20-year tax break.',
    heads: ['S|{tech} to Build Data Center Near {town}', 'P|Tech Giant Picks {town}', 'R|30 Jobs, 20 Years Tax-Free for {tech}', 'L|SILICON GOLD RUSH!'] },
  { id: 'hoax', from: 2010, to: 2035, cat: 'human', src: 'rumor', weight: 4, scope: 'local',
    brief: 'A post with 2 million shares says a {town} girl was rescued from a well by her dog. Nobody local has heard of it.',
    heads: ['S|Viral Rescue Story Unconfirmed in {town}', 'P|Hero Dog Saves Girl From Well', 'L|MIRACLE PUP! WATCH!'],
    truth: 0.1, ifTrue: 'It happened, on a farm outside town.', ifFalse: 'The photo is from another country, years ago. The "P" and "L" versions got the shares; the correction got none.' },
  { id: 'pills', from: 2008, to: 2020, cat: 'crime', src: 'verified', weight: 4, scope: 'state', quill: true,
    brief: 'Shipment records show one pharmacy in a town of 2,000 ordered nine million painkillers in six years.',
    heads: ['S|Pharmacy Ordered 9 Million Painkillers', 'P|Nine Million Pills for a Town of 2,000', 'L|PILL MILL!', 'R|Drug Makers Flooded Our Towns'] },
  { id: 'ballots', from: 2012, to: 2035, cat: 'civic', src: 'rumor', weight: 5, scope: 'local',
    brief: 'A viral post claims boxes of ballots were dumped in a ditch near {town}.',
    heads: ['S|Clerk Investigates Claim of Dumped Ballots', 'P|Ballots in a Ditch? Officials Check', 'L|ELECTION STOLEN!', 'O|Ballot Box Scandal Grows'],
    truth: 0.08, ifTrue: 'One box was misplaced in a truck; every ballot is counted.', ifFalse: 'The "ballots" were old catalogs. The post had already done its work.' },
  { id: 'pandemic', from: 2020, to: 2021, cat: 'science', src: 'verified', weight: 5, scope: 'world',
    brief: 'A new virus spreads; the state closes schools and asks people to stay home.',
    heads: ['S|State Closes Schools as Virus Spreads', 'P|Stay Home, State Says', 'L|LOCKDOWN!', 'O|Shutdown Will Crush Small Business'] },

  // ---- The Synthetic Age, 2022-2035 ---------------------------------------
  { id: 'deepfake', from: 2022, to: 2035, cat: 'civic', src: 'rumor', weight: 5, scope: 'local', power: 'mayor',
    brief: 'Audio of Mayor {mayor} using a slur spreads overnight. It could be machine-made; nobody has the original.',
    heads: ['S|Unverified Audio Attributed to Mayor Spreads', 'P|Is It Really the Mayor\'s Voice?', 'L|MAYOR\'S HATEFUL RANT!', 'R|Mayor Caught on Tape'],
    truth: 0.15, ifTrue: 'A council aide confirms she recorded it.', ifFalse: 'Forensics find it was synthetic. Papers that ran it "as is" lose readers who trusted them.' },
  { id: 'clone', from: 2022, to: 2035, cat: 'business', src: 'verified', weight: 3, scope: 'state',
    brief: 'A content farm runs a site with your paper\'s name and machine-written stories, selling ads against it.',
    heads: ['S|Fake Site Imitates This Newspaper', 'P|Imposter Site Steals Our Name', 'L|IDENTITY THEFT ON THE WEB!'] },
  { id: 'water', from: 2022, to: 2035, cat: 'science', src: 'single', weight: 4, scope: 'local', adv: 'tech', quill: true,
    brief: 'A water engineer says the {tech} data center draws a third of {town}\'s reservoir in summer.',
    heads: ['S|Data Center Water Use Questioned in {town}', 'P|Servers Drink a Third of the Reservoir', 'L|TECH GIANT DRAINS {TOWN} DRY!', 'R|{tech} Profits, {town} Goes Thirsty'],
    ifTrue: 'The utility\'s figures match. Rates for the data center double.', ifFalse: 'The engineer misread the meters. {tech} cancels its sponsorships.' },
  { id: 'heat', from: 2022, to: 2035, cat: 'human', src: 'verified', weight: 3, scope: 'state',
    brief: 'A heat wave breaks records for nine straight days; cooling centers fill in {city}.',
    heads: ['S|Ninth Straight Day of Record Heat', 'P|No Relief From the Heat', 'L|HELLFIRE SUMMER!', 'R|Heat Wave Is the Crisis We Were Warned Of'] },
  { id: 'rent', from: 2018, to: 2035, cat: 'civic', src: 'verified', weight: 3, scope: 'local',
    brief: 'Rents in {town} are up 40 percent in three years; teachers commute from two towns away.',
    heads: ['S|{town} Rents Up 40 Percent in Three Years', 'P|Priced Out of {town}', 'L|RENT CRISIS!', 'R|Landlords Squeeze {town} Dry', 'O|Regulations Choke {town} Housing'] },
  { id: 'robots', from: 2025, to: 2035, cat: 'science', src: 'release', weight: 2, scope: 'local', adv: 'tech', angers: ['R'],
    brief: '{tech} will test sidewalk delivery robots in {town} this summer.',
    heads: ['S|Delivery Robots to Be Tested in {town}', 'P|Robots on Your Sidewalk', 'L|THE MACHINES ARE HERE!', 'R|Robots Take Couriers\' Jobs in {town}'] },
  // ---- Numbers without context (from the wire era) ------------------------
  { id: 'burglaries', from: 1920, to: 2035, cat: 'crime', src: 'verified', weight: 3, ...LOCAL, power: 'chief', angers: ['L'],
    brief: 'The police blotter shows burglaries in {town} doubled this year.', base: 'from 3 burglaries to 6, in a town of thousands',
    heads: ['S|{town} Burglaries Rise From Three to Six', 'P|Burglaries Double in {town}', 'L|CRIME WAVE! {TOWN} BREAK-INS UP 100%', 'O|Crime Doubles; Chief {chief} Wants More Officers'], raw: [1, 2, 3] },
  { id: 'strawpoll', from: 1920, to: 2035, cat: 'civic', src: 'single', weight: 2, ...LOCAL, truth: 0.6,
    brief: 'A straw poll at the {town} fair says 70 percent back the new reservoir.', base: 'forty people, polled at the water company\'s own booth',
    heads: ['S|Fair Straw Poll Favors Reservoir; Sample Small', 'P|70% Want the Reservoir!', 'O|{town} Overwhelmingly Backs Progress'], raw: [1, 2],
    ifFalse: 'A proper survey finds the town split down the middle. Letters arrive about your poll.' },
  { id: 'jobless', from: 1935, to: 2035, cat: 'labor', src: 'wire', weight: 3, ...LOCAL, power: 'mayor', angers: ['O'],
    brief: 'Jobless claims in {town} jump 40 percent this month.', base: 'the same winter jump that happens every January, when the harvest ends',
    heads: ['S|{town} Jobless Claims Rise in Usual Winter Swing', 'P|Jobless Claims Jump 40%', 'R|Workers Thrown Out as Claims Soar', 'O|Joblessness Soars Under Mayor {mayor}'], raw: [1, 2, 3] },
  { id: 'latemeals', from: 1950, to: 2035, cat: 'science', src: 'wire', weight: 2, scope: 'world', repeat: true,
    brief: 'A medical study says eating after nine doubles the risk of a rare stomach ailment.', base: 'from 1 in 100,000 people to 2 in 100,000',
    heads: ['S|Study Links Late Meals to Rare Ailment', 'P|Late Dinners Double Your Risk', 'L|IS YOUR SUPPER KILLING YOU?'], raw: [1, 2] },
  { id: 'elixir', from: 1920, to: 2035, cat: 'science', src: 'release', weight: 2, scope: 'state', repeat: true, adv: 'tonic', angers: ['S'], pay: 2500, truth: 0.3,
    brief: 'A tonic maker says its new remedy cut colds in half among the boarders of a {town} rooming house.', base: 'twelve people, no comparison group, paid for by the maker',
    who: 'the remedy\'s maker, who wants it on every shelf',
    heads: ['S|Remedy Maker Claims Results in Small Test', 'P|New Remedy Halves Colds, Maker Says', 'L|MIRACLE CURE FOR THE COMMON COLD!'], raw: [1, 2],
    ifTrue: 'A bigger trial finds a small real effect. The maker quotes you in its ads.', ifFalse: 'A proper trial finds the remedy does nothing. Doctors write in about your story.' },
  { id: 'rentchart', from: 2008, to: 2035, cat: 'business', src: 'single', weight: 3, ...LOCAL, adv: 'realty', angers: ['L', 'R'],
    brief: 'A viral chart says {town} rents rose 300 percent in ten years.', base: 'the chart\'s axis starts at $900; rents rose 30 percent, still hard on renters',
    heads: ['S|{town} Rents Up 30% in a Decade', 'P|Rents Triple? Viral Chart Spreads', 'L|RENT APOCALYPSE IN {TOWN}', 'R|Landlords Squeeze {town} Dry'], raw: [1, 2] },

  // ---- Astroturf and engagement bait (the feed) ---------------------------
  { id: 'bakery', from: 2008, to: 2035, cat: 'human', src: 'single', weight: 3, ...LOCAL, astro: true, truth: 0.2, adv: 'grocer', angers: ['L', 'P'],
    brief: 'Thousands of posts say a {town} bakery turned away a veteran. #Boycott is trending.',
    heads: ['S|Posts Accuse {town} Bakery; Claims Unconfirmed', 'P|Bakery Boycott Sweeps the Feeds', 'L|BAKERY SHAME: THOUSANDS FURIOUS', 'O|Bakery Insults Veteran, Posts Say'],
    ifTrue: 'The owner apologizes; it happened, much as the posts said.', ifFalse: 'The story was invented. The posts came from accounts made that week. The bakery\'s owner wants a word.' },
  { id: 'pledge', from: 2010, to: 2035, cat: 'civic', src: 'rumor', weight: 3, ...LOCAL, astro: true, truth: 0.15,
    brief: 'A trending clip claims the {town} school board banned the morning pledge.',
    heads: ['S|School Board Denies Online Pledge Claim', 'P|Did {town} Ban the Pledge?', 'L|SCHOOL BOARD BANS THE PLEDGE!', 'O|Board Turns Its Back on the Flag'],
    ifTrue: 'The board did vote on it, quietly. The clip was right.', ifFalse: 'The clip was cut from a meeting about a different school. The board was not amused.' },
  { id: 'grassroots', from: 2009, to: 2035, cat: 'civic', src: 'single', weight: 3, scope: 'state', repeat: true, astro: true, truth: 0.2, adv: 'realty', angers: ['S', 'R'],
    brief: 'A new group, Verdance Families for Growth, floods the feeds backing the pipeline. Its posts look alike.',
    heads: ['S|New Group Backs Pipeline; Its Funding Unclear', 'P|Grassroots Surge for the Pipeline', 'O|Families Demand the Pipeline'],
    ifTrue: 'The group turns out to be real neighbors, if well organized.', ifFalse: 'The "families" are a public relations firm paid by the pipeline company.' },
  { id: 'govquote', from: 2008, to: 2035, cat: 'civic', src: 'rumor', weight: 4, scope: 'state', repeat: true, astro: true, truth: 0.2, power: 'governor', angers: ['P', 'L', 'R'],
    brief: 'A quote of Governor {governor} mocking farmers has two million shares.',
    heads: ['S|Quote Attributed to Governor Spreads; Source Unknown', 'P|Governor Mocks Farmers, Posts Say', 'L|GOVERNOR\'S SHAMEFUL WORDS!', 'R|{governor} Sneers at Rural Verdance'],
    ifTrue: 'A recording surfaces. The governor said it.', ifFalse: 'No one can find where the quote began. It was made up and pushed by fake accounts.' },
];

// ---- Readers write in ------------------------------------------------------

/** Letter lines by what the edition did. {town} is the writer's town. */
export const LETTERS: Record<string, string[]> = {
  sober: [
    '"Plain facts, plainly told. Keep it up." (a schoolmaster, {town})',
    '"I don\'t agree with half of what you print, but I believe all of it." ({town})',
    '"Thank you for not shouting." (a retired judge, {town})',
  ],
  punchy: [
    '"Couldn\'t put it down at breakfast." ({town})',
    '"Sharp headline. Sharper story." (a barber, {town})',
  ],
  lurid: [
    '"Is this a newspaper or a dime novel?" ({town})',
    '"Cancel my subscription. My children read your front page." ({town})',
    '"Sold out at our corner by six. Print more!" (a newsstand owner, {town})',
    '"You frightened my mother half to death." ({town})',
  ],
  reformFan: ['"At last a paper that stands up for working people." ({town})', '"You said what everyone in {town} was afraid to say."'],
  reformFoe: ['"Your paper has become a pamphlet for agitators." ({town})', '"I want the news, not a sermon." (a merchant, {town})'],
  orderFan: ['"Good to see a paper with some backbone." ({town})', '"Finally, common sense on the front page." ({town})'],
  orderFoe: ['"You print the bosses\' talking points and call it news." ({town})', '"Whose side are you on?" (a millhand, {town})'],
  wrong: [
    '"You owe the town an apology, and a large one." ({town})',
    '"I believed you. I won\'t make that mistake again." ({town})',
    '"Check your facts before you ruin a man." ({town})',
  ],
  right: ['"You were right and they were wrong. Proud to read you." ({town})', '"That took courage." ({town})'],
  local: ['"Finally, news about {town} in a paper!" ({town})', '"Saw my street on the front page." ({town})'],
  overclaim: [
    '"Your headline shouted it; your story only said maybe." ({town})',
    '"Read past your own front page sometime." (a teacher, {town})',
    '"The story was fine. The headline lied about it." ({town})',
  ],
  numbers: [
    '"Doubled from what? Give us the real numbers." (a bookkeeper, {town})',
    '"Three to six is not a crime wave." ({town})',
    '"A percentage without a count is a scare, not a fact." (a schoolmaster, {town})',
  ],
  release: [
    '"Did you write that, or did the company?" ({town})',
    '"I read the same words in their advertisement." ({town})',
  ],
  bait: [
    '"I clicked. I wish I hadn\'t. I\'m done." ({town})',
    '"You used to inform me. Now you just make me angry." ({town})',
  ],
  checked: ['"You were the only paper that didn\'t fall for it." ({town})', '"Glad someone checked before printing." ({town})'],
  dull: ['"Nothing happened again, I see." ({town})', '"Used yesterday\'s edition to light the stove. Same as today\'s." ({town})'],
};
