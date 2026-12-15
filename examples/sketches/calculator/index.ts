import { gameCredits } from '../credits';
import type { Demo } from '../index';
import { backroad } from './backroad';
import { cipherlock } from './cipherlock';
import { CALC_SCREEN } from './shell';
import { digitSiege } from './digit-siege';
import { softfall } from './softfall';

/**
 * Calculator BASIC: games for Casio-style programmable calculators, written
 * in the calculators' own BASIC and run on an emulated machine with the same
 * small LCD, keys and slow speed. Each program is new; what it rebuilds and
 * how is in docs/calculator/README.md.
 */
export const CALCULATORS: Demo[] = [
  {
    id: 'digit-siege', section: 'calculator', title: 'Digit Siege', setup: digitSiege, screen: CALC_SCREEN,
    credits: gameCredits({ role: 'Reconstructed from', names: ['Casio MG-880 digit invader game'] }),
    blurb: 'One-line invaders on a 12-column pocket computer: digits march in from the right, you step your aim digit and fire at the nearest match. Shoot digits that add to ten and a saucer comes.',
    origin: { after: 'the MG-880 digit invader game', by: 'Casio (1980), on a game calculator', license: 'Proprietary firmware', url: 'https://www.engadget.com/2018/03/15/casio-revives-80s-musical-game-playing-calculator/', notes: 'digit-siege', doc: 'calculator', platform: 'PB-100 / FX-700P class' },
  },
  {
    id: 'cipherlock', section: 'calculator', title: 'Cipherlock', setup: cipherlock, screen: CALC_SCREEN,
    credits: gameCredits({ role: 'Reconstructed from', names: ['Hit and Blow (Bulls and Cows)'] }),
    blurb: 'Hit and blow number lock on a 20-column FX-702P style machine: four different digits, ten tries, and the LCD tells you hits and blows after each one.',
    origin: { after: 'Hit and Blow (Bulls and Cows)', by: 'a traditional pencil game, a program library favourite', license: 'Traditional, public domain', url: 'https://en.wikipedia.org/wiki/Bulls_and_cows', notes: 'cipherlock', doc: 'calculator', platform: 'FX-702P class' },
  },
  {
    id: 'softfall', section: 'calculator', title: 'Softfall', setup: softfall, screen: CALC_SCREEN,
    credits: gameCredits({ role: 'Reconstructed from', names: ['Lunar Lander (calculator game)'] }),
    blurb: 'Turn-based moon landing, the classic programmable calculator game: read height, speed and fuel off the LCD, type a burn, and touch down at 6 or slower.',
    origin: { after: 'Lunar Lander', by: 'Jim Storer (1969), then countless calculator versions', license: 'Genre; no code reused', url: 'https://en.wikipedia.org/wiki/Lunar_Lander_(video_game_genre)', notes: 'softfall', doc: 'calculator', platform: 'FX-702P class' },
  },
  {
    id: 'backroad', section: 'calculator', title: 'Backroad', setup: backroad, screen: CALC_SCREEN,
    credits: gameCredits({ role: 'Reconstructed from', names: ['graphing calculator racing games'] }),
    blurb: 'The classroom racer of the graphing calculators, in Casio BASIC: the text screen scrolls a new slice of road up each tick, Getkey steers, and the road keeps narrowing.',
    origin: { after: 'calculator racing games', by: 'students, fx-7000G (1985) onward', license: 'Genre; no code reused', url: 'https://en.wikipedia.org/wiki/Casio_BASIC', notes: 'backroad', doc: 'calculator', platform: 'fx-9860G class' },
  },
];
