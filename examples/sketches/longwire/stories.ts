/**
 * What the budget meeting works from: stories filed on the chain's six
 * beats, by era, each with a plain, a sharp and a loud headline.
 *
 * {city} is a town the chain serves, {rival} a rival paper.
 */

export interface StoryDef {
  id: string;
  /** Index into BEATS. */
  beat: number;
  from: number;
  to: number;
  /** News value, 1 to 5. */
  weight: number;
  brief: string;
  /** Plain, sharp, loud. */
  heads: [string, string, string];
  /** What an error would look like, when the copy came second-hand and was wrong. */
  wrong: string;
}

const s = (id: string, beat: number, from: number, to: number, weight: number, brief: string, plain: string, sharp: string, loud: string, wrong: string): StoryDef => ({ id, beat, from, to, weight, brief, heads: [plain, sharp, loud], wrong });

export const STORIES: StoryDef[] = [
  // Any year
  s('levee', 0, 1900, 2030, 4, 'The levee above {city} was inspected last spring by a man who had died the winter before.', 'Levee Inspection Signed by Dead Man', 'The Late Inspector\'s Last Report', 'DROWNED BY RED TAPE!', 'He is alive, and has written to you.'),
  s('mayorcar', 0, 1912, 2030, 2, 'The mayor of {city} has billed the town for a very long car. He says it is for very long meetings.', '{city} Mayor Billed Town for Car', 'A Long Car for Long Meetings', 'JOYRIDE ON YOUR DIME!', 'It was the fire chief\'s car, and it was a fire engine.'),
  s('schoolbond', 0, 1900, 2030, 3, '{city} votes by nine ballots to fix the school roof. Buckets are on the third floor until then.', 'School Roof Bond Passes by Nine Votes', 'Nine Votes, Forty Buckets', 'CLASSROOMS CAVE IN!', 'It failed by nine. You held the tally sheet upside down.'),
  s('strike', 1, 1900, 1995, 4, 'Nine hundred walk out at the {city} works. The owners say sixty. Your reporter stood at the gate and counted.', '900 Walk Out at {city} Works', 'Owners Say 60 Walked Out. We Counted 900.', 'MOB AT THE GATES!', 'Your reporter counted some of them twice.'),
  s('cannery', 1, 1900, 1975, 3, 'The cannery at {city} will close after the season. It is the only employer with a whistle.', '{city} Cannery to Close After Season', 'The Last Whistle', 'GHOST TOWN!', 'It is closing for the season, as it does each year.'),
  s('ledger', 1, 1900, 2030, 4, 'The savings and loan in {city} kept two sets of books. The second one is neater.', 'Lender Kept Second Set of Books', 'The Neater Ledger Was the False One', 'CROOKS IN THE VAULT!', 'One was in pencil and one was in ink. That is all.'),
  s('poisonpen', 2, 1900, 1990, 3, 'Someone in {city} is mailing the town its own secrets, in green ink.', 'Anonymous Letters Trouble {city}', 'Secrets in Green Ink', 'WHO IS THE POISON PEN?', 'It was a book club.'),
  s('sheriff', 2, 1900, 2030, 5, 'Three prisoners at the {city} jail have died since spring. The sheriff has reported one.', 'Two Jail Deaths Went Unreported', 'Three Died. The Sheriff Reported One.', 'DEATH ROW, {city}!', 'The other two had been released, and are well.'),
  s('bridgetoll', 2, 1900, 2030, 3, 'The toll keeper at the {city} bridge has retired to a very large house.', 'Bridge Toll Takings Under Review', 'The Toll Keeper\'s Large House', 'HIGHWAYMAN!', 'He had married well.'),
  s('marathon', 3, 1900, 2030, 2, 'The winner of the {city} road race did part of it by trolley, say people who were on the trolley.', 'Race Winner Accused of Riding Trolley', 'First by a Mile, and a Trolley Stop', 'CHEAT!!', 'He rode it home, after.'),
  s('girlsteam', 3, 1905, 2030, 3, 'The {city} girls\' team beat the boys\' team, 41 to 12. The school will not schedule a rematch.', 'Girls\' Team Beats Boys, 41 to 12', '41 to 12, and No Rematch', 'BOYS WEEP!', 'It was 14 to 12.'),
  s('oldchamp', 3, 1900, 2030, 3, 'A champion of thirty years ago is sweeping the ballpark at {city}. Nobody had recognized him.', 'Former Champion Works as Ballpark Sweeper', 'The Champion With the Broom', 'FROM GLORY TO THE GUTTER!', 'He owns the ballpark. He likes sweeping.'),
  s('bones', 4, 1900, 2030, 3, 'A well digger near {city} hit a rib nine feet long. The university has sent a truck and a tent.', 'Well Digger Unearths Fossil Near {city}', 'A Rib Nine Feet Long', 'MONSTER UNDER {city}!', 'It was a boat.'),
  s('wells', 4, 1900, 2030, 5, 'Children on one street in {city} keep falling ill. A nurse has drawn a map, and the dots surround a well.', 'Nurse Links Illness to Street Well', 'The Dots Surround the Well', 'POISON!', 'The dots surround a school, and it was measles.'),
  s('eclipse', 4, 1900, 2030, 2, 'The sun will go out over {city} for two minutes on Thursday. Hens are expected to be confused.', 'Total Eclipse Over {city} on Thursday', 'Two Minutes of Night on Thursday', 'THE SUN GOES OUT!', 'Friday. You have ruined Thursday for a great many people.'),
  s('attic', 5, 1900, 2030, 3, 'A trunk in a {city} attic holds a forgotten composer\'s last symphony, and a very old sandwich.', 'Lost Symphony Found in {city} Attic', 'A Symphony and a Sandwich', 'MILLIONS IN THE ATTIC!', 'It was a well-known symphony, copied out by a student.'),
  s('statue', 5, 1900, 2030, 2, '{city} unveils a statue of its founder. It is a good likeness of somebody.', '{city} Unveils Founder\'s Statue', 'A Good Likeness of Somebody', 'MONSTROSITY!', 'The unveiling is on Saturday. Do not tell the sculptor.'),
  s('languages', 5, 1900, 2030, 3, 'A church in {city} holds its service in four languages, and lunch in all of them.', 'Church Offers Services in Four Languages', 'Four Languages, One Lunch', 'BABEL!', 'Three languages, and a very strong accent.'),
  // Politics
  s('reform', 0, 1900, 1930, 3, 'The statehouse passes a bill to let voters, not party bosses, pick candidates. Three bosses walked out.', 'Statehouse Passes Primary Election Bill', 'Bosses Walk Out as Primary Bill Passes', 'BOSSES ROUTED!', 'The bill had only cleared committee. The vote is next month.'),
  s('road', 0, 1908, 1940, 2, 'A road bond would pave the route past {city}. Its sponsor owns the gravel pit.', 'Road Bond Would Pave Route Past {city}', 'Road Bond Sponsor Owns the Gravel Pit', 'HIGHWAY ROBBERY!', 'The gravel pit belongs to a man with the same surname.'),
  s('ballots', 0, 1900, 2030, 4, 'A county near {city} finds 212 more ballots than voters. The clerk blames a tired adding machine.', 'County Finds 212 More Ballots Than Voters', '212 Extra Ballots, and One Tired Machine', 'ELECTION STOLEN!', 'It was the adding machine.'),
  s('relief', 0, 1930, 1941, 4, 'The legislature deadlocks on relief money while bread lines in {city} reach the river.', 'Relief Bill Stalls as Bread Lines Grow', 'Lawmakers Argue; {city} Queues for Bread', 'LET THEM STARVE!', 'The relief bill had passed an hour before your presses ran.'),
  s('oath', 0, 1949, 1960, 4, 'A senator says he holds a list of disloyal schoolteachers. He will not show it to anyone.', 'Senator Claims List of Teachers, Shows None', 'The List Nobody Has Seen', 'REDS IN THE CLASSROOM!', 'The senator says he never used the word "list".'),
  s('redistrict', 0, 1960, 2030, 3, 'The new district map runs one seat down the median of the highway for sixty miles.', 'New District Follows Highway for 60 Miles', 'A District One Lane Wide', 'MAP OF SHAME!', 'It was a draft map, one of eleven.'),
  s('deregulate', 0, 1980, 2000, 3, 'A bill would let one company own every paper, station and billboard in {city}.', 'Bill Would Lift Limits on Media Ownership', 'One Town, One Owner? Bill Says Yes', 'YOUR NEWS FOR SALE!', 'The bill keeps a cap of two outlets per town.'),
  s('emails', 0, 2004, 2030, 4, 'Records show the governor\'s staff did public business on private phones, then lost the phones.', 'Governor\'s Staff Used Private Phones', 'Public Business, Private Phones, No Records', 'COVER-UP!!', 'The records had been turned over the week before.'),
  s('quietvote', 0, 2006, 2030, 4, 'With no reporter in the room, a council near {city} doubled its own pay on a Tuesday night.', 'Council Doubled Its Pay at Unreported Meeting', 'Nobody Was Watching, So They Got a Raise', 'THEY ROBBED YOU!', 'The raise was 2 percent. The "double" was a typing error in the minutes.'),
  // Business
  s('trust', 1, 1900, 1915, 4, 'Three oil firms that set prices "independently" turn out to share one office and one telephone.', 'Three Oil Firms Found to Share One Office', 'Rivals With One Telephone', 'THE OCTOPUS UNMASKED!', 'They shared a building, as did forty other firms.'),
  s('motorworks', 1, 1908, 1930, 3, 'A motor works will open in {city} with 600 jobs, paying five dollars a day.', 'Motor Works to Open in {city} With 600 Jobs', 'Five Dollars a Day Comes to {city}', 'RICHES FOR ALL!', 'Sixty jobs. A zero slipped in on the telegraph.'),
  s('margin', 1, 1926, 1930, 4, 'Barbers and bellhops in {city} are buying shares with nine parts borrowed money.', 'Small Investors Buy Shares on 90% Credit', 'Everyone Is Rich, on Paper', 'GET RICH BY FRIDAY!', 'The figure was for one brokerage, not the whole town.'),
  s('bankholiday', 1, 1930, 1934, 5, 'Every bank in {city} will close for four days so inspectors can count what is left.', 'Banks to Close Four Days for Inspection', 'Doors Shut While They Count the Money', 'BANKS BUST! RUN!', 'Two banks close. The other five are open and very angry with you.'),
  s('chainstore', 1, 1950, 1985, 3, 'A shopping plaza with parking for 2,000 cars opens at the edge of {city}. Main Street has parking for 40.', 'Plaza With 2,000 Parking Places Opens', 'Main Street Has 40 Parking Places. The Plaza Has 2,000.', 'MAIN STREET IS DOOMED!', 'It opens next spring.'),
  s('junk', 1, 1980, 1995, 4, 'A raider buys the {city} works with its own borrowed money, then bills it for the loan.', 'Works Sold in Deal Financed by Its Own Debt', 'Bought With Its Own Money', 'PIRATES!', 'The deal fell through that same afternoon.'),
  s('dotcom', 1, 1995, 2002, 3, 'A firm in {city} that delivers single socks by van is valued above the railroad.', 'Sock Delivery Firm Valued Above Railroad', 'Worth More Than a Railroad: One Sock at a Time', 'THE NEW ECONOMY IS HERE!', 'The valuation came from the founder\'s mother.'),
  s('foreclose', 1, 2007, 2013, 4, 'One in nine houses on the west side of {city} now belongs to a bank.', 'One in Nine West Side Homes in Foreclosure', 'The Bank Next Door, and the One After That', 'HOMELESS BY CHRISTMAS!', 'One in nineteen. Bad enough, but not what you printed.'),
  s('warehouse', 1, 2010, 2030, 3, '{city} gave a warehouse company twelve years without taxes. It has hired 300 people and 900 robots.', 'Tax Deal Brought 300 Jobs and 900 Robots', '900 of the New Hires Are Robots', 'ROBOTS TOOK OUR JOBS!', 'The deal was for two years, not twelve.'),
  // Crime
  s('safecracker', 2, 1900, 1950, 3, 'A safecracker who oils the hinges on his way out has struck a fourth bank near {city}.', 'Fourth Bank Robbed by Same Method', 'The Burglar Who Oils the Hinges', 'PHANTOM STRIKES AGAIN!', 'The fourth bank had simply oiled its hinges.'),
  s('innocent', 2, 1900, 2030, 5, 'A man served eleven years for a robbery in {city}. The court now hears he was in hospital that night.', 'Court Hears New Evidence in Robbery Case', 'Eleven Years Inside; He Was in Hospital', 'JUSTICE BLIND, DEAF AND DUMB!', 'The hospital record was for his brother.'),
  s('speakeasy', 2, 1920, 1933, 3, 'Police raid a speakeasy in {city} and find the police band playing.', 'Raid Finds Police Band at Speakeasy', 'Officers Arrest the Band, Who Are Officers', 'COPS ON THE SAUCE!', 'It was the firemen\'s band.'),
  s('ransom', 2, 1925, 1940, 4, 'A banker\'s son is missing from {city}. The family begs papers not to print the ransom terms.', 'Banker\'s Son Missing; Police Ask for Help', 'Family Waits by the Telephone', 'RANSOM NOTE IN FULL!', 'The boy was at his aunt\'s.'),
  s('cartel', 2, 1950, 1980, 3, 'Every laundry in {city} pays the same man for "window insurance".', 'Laundries Paid for Protection, Court Told', 'The Price of an Unbroken Window', 'MOB RULES {city}!', 'It was window insurance.'),
  s('swindle', 2, 1980, 2030, 4, 'Two hundred retirees in {city} put savings into a fund that paid old investors with new ones\' money.', 'Retirees Lost Savings in Fund, Court Told', 'The Fund That Paid With Your Neighbor\'s Money', 'GRANNIES ROBBED!', 'The fund is slow, not crooked. Its lawyers are quick.'),
  s('ransomware', 2, 2014, 2030, 4, 'Somebody has locked every computer at {city} hospital and wants to be paid in digital coins.', 'Hospital Computers Locked in Ransom Attack', 'Hospital Goes Back to Pencils', 'PATIENTS HELD HOSTAGE!', 'A failed update, not an attack.'),
  s('jailbeds', 2, 1996, 2030, 4, 'A judge near {city} sent 400 teenagers to a private jail. He had shares in it.', 'Judge Held Shares in Jail He Sent Teens To', 'Judge, Jury and Shareholder', 'KIDS FOR CASH!', 'His wife\'s pension fund had shares in it, along with everything else.'),
  // Sports
  s('pennant', 3, 1900, 2030, 3, '{city} wins the pennant on a ball that hit a pigeon.', '{city} Takes Pennant on Freak Bounce', 'Pigeon 1, Shortstop 0', 'MIRACLE!!', 'The pennant race has a week to run.'),
  s('fixed', 3, 1905, 1930, 5, 'A gambler says three {city} players were paid to drop the big game.', 'Gambler Says Players Were Paid to Lose', 'Did {city} Drop It on Purpose?', 'SOLD OUT!', 'The gambler had lost his shirt on the game and wanted company.'),
  s('swimmer', 3, 1915, 1960, 3, 'A typist from {city} swims the strait two hours faster than any man has.', 'Typist Sets Strait Swimming Record', 'Two Hours Faster Than Any Man', 'MERMAID!', 'She had started from the nearer beach.'),
  s('colorline', 3, 1935, 1960, 5, 'The {city} club signs its first Black player. Two teammates ask to be traded; the manager says fine.', '{city} Signs Its First Black Player', 'Two Asked to Be Traded. "Fine," Said the Manager.', 'UPROAR AT THE BALLPARK!', 'He had signed for the club across the river.'),
  s('stadium', 3, 1965, 2030, 4, 'The team wants {city} to buy it a stadium, or it will move to a town that will.', 'Team Seeks Public Money for Stadium', 'Pay for the Stadium or Wave Goodbye', 'BLACKMAIL!', 'The team had offered to pay half. Page nine.'),
  s('steroids', 3, 1988, 2012, 4, 'The {city} slugger\'s hat has grown two sizes since spring. A trainer explains why.', 'Trainer Tells of Banned Drugs in Clubhouse', 'The Hat That Grew', 'JUICED!', 'He had changed his hair.'),
  s('concussion', 3, 2005, 2030, 5, 'Doctors who studied 90 retired players found damaged brains in most of them. The league disputes it.', 'Study Finds Brain Damage in Retired Players', 'What the Hits Cost, Forty Years On', 'THE KILLER GAME!', 'The study had 19 players. The 90 came from the press office.'),
  // Science
  s('xray', 4, 1900, 1925, 3, 'A professor sees the bones in his wife\'s hand. A shoe shop in {city} has already ordered a machine.', 'X-Ray Machine Demonstrated at University', 'Shoe Shop Orders a Ray Machine', 'HE SEES THROUGH CLOTHES!', 'The shoe shop ordered a sign, not a machine.'),
  s('flight', 4, 1903, 1935, 4, 'Two mechanics stayed in the air above {city} for 38 minutes and came down where they started.', 'Fliers Stay Aloft 38 Minutes', 'Up, Around and Back Again', 'MAN IS A BIRD!', '3.8 minutes. The wire dropped a point.'),
  s('mould', 4, 1928, 1950, 5, 'A mould that kills germs has saved a policeman\'s child in {city}. There is enough for four patients.', 'Mould Extract Cures Infection in Child', 'Enough for Four Patients, So Far', 'DEATH IS DEAD!', 'The child is better. The mould had nothing to do with it.'),
  s('moonshot', 4, 1957, 1972, 4, 'Engineers at the proving field strapped a camera to a rocket. The picture shows the whole valley, curved.', 'Rocket Camera Shows Curve of the Earth', 'Smile: The Whole Valley in One Picture', 'WE SEE ALL!', 'The curve was in the lens.'),
  s('ozone', 4, 1974, 1995, 4, 'The gas in hair spray is thinning the sky over the pole, chemists say, and they can measure it.', 'Spray Gas Thins Ozone Layer, Study Finds', 'What Hair Spray Is Doing to the Sky', 'THE SKY IS FALLING!', 'Right gas, wrong pole.'),
  s('genome', 4, 1990, 2010, 3, 'The university has read a whole human instruction book: three billion letters, most of them a mystery.', 'Scientists Read Human Genome', 'Three Billion Letters, Mostly a Mystery', 'THEY CAN CLONE YOU!', 'It was a yeast. An important yeast.'),
  s('heat', 4, 1988, 2030, 5, '{city} has had its nine hottest summers in the last eleven years. The river gauge agrees.', 'Nine Hottest {city} Summers Were in Last 11 Years', 'It Is Not Your Imagination: {city} Is Hotter', 'WE ARE ALL GOING TO COOK!', 'The thermometer had been moved next to an air conditioner.'),
  s('vaccine', 4, 1953, 2030, 4, 'A new vaccine cut hospital cases by nine in ten among 30,000 volunteers, some of them from {city}.', 'Vaccine Cut Severe Cases 90% in Trial', '30,000 Rolled Up a Sleeve. It Worked.', 'MIRACLE JAB!', 'It was the trial of 3,000. The larger one reports in spring.'),
  // Culture
  s('nickel', 5, 1902, 1925, 3, 'For five cents, {city} can now watch a train come out of a wall. A minister objects to the dark.', 'Moving Pictures Open in {city}', 'Five Cents to Be Run Over by a Train', 'SIN IN THE DARK!', 'The minister had asked where to buy a ticket.'),
  s('jazz', 5, 1918, 1940, 3, 'A dance hall in {city} runs jazz until four. The mayor\'s daughter plays the drums.', 'Jazz Draws Crowds to {city} Dance Hall', 'Mayor\'s Daughter on the Drums', 'WILD MUSIC CORRUPTS YOUTH!', 'It was the mayor\'s niece, and the clarinet.'),
  s('martians', 5, 1936, 1942, 4, 'A radio play about invaders was so good that some people in {city} telephoned the police. How many is unclear.', 'Radio Play Alarms Some Listeners', 'A Few Calls, One Very Good Play', 'MASS PANIC! MILLIONS FLEE!', 'Eleven calls, four of them asking what was on next.'),
  s('blacklist', 5, 1947, 1962, 4, 'An actress from {city} cannot get work and nobody will say why. Six colleagues say the same, off the record.', 'Actors Say They Are Barred From Work', 'Nobody Will Say Why She Can\'t Work', 'RED STAR!', 'She had retired.'),
  s('rockroll', 5, 1954, 1975, 3, 'A singer\'s hips are banned from {city} television. His voice may appear from the waist up.', 'Station to Film Singer From Waist Up', 'The Hips Will Not Be Broadcast', 'LOCK UP YOUR DAUGHTERS!', 'The cameraman had simply framed it badly.'),
  s('arcade', 5, 1980, 1995, 2, 'A twelve-year-old in {city} played one video game for nineteen hours on a single coin.', 'Boy Plays 19 Hours on One Coin', 'Nineteen Hours, One Quarter', 'ZOMBIE KIDS!', 'Nine hours and four coins.'),
  s('library', 5, 1960, 2030, 4, 'A list of 58 books to remove has reached every library near {city}. The list-writer has read two of them.', 'Group Asks Libraries to Remove 58 Books', '58 Books to Ban; Two of Them Read', 'FILTH ON THE SHELVES!', 'The group had asked for a separate shelf.'),
  s('streaming', 5, 2008, 2030, 3, 'A song recorded in a {city} garage has been played four hundred million times. It earned a used car.', 'Garage Song Reaches 400 Million Plays', '400 Million Plays, One Used Car', 'ROBBED BY ROBOTS!', 'Four hundred thousand. Still a used car.'),
  s('machineart', 5, 2021, 2030, 4, 'The mural that won the {city} prize was made by a machine. The judges learned it from the losing painter.', 'Prize Mural Was Machine-Made', 'The Losing Painter Noticed the Hands', 'THE MACHINES HAVE WON!', 'The artist used a projector, and thirty years of practice.'),
];
