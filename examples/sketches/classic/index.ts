import { gameCredits } from '../credits';
import type { Demo } from '../index';
import { craterline } from './craterline';
import { gatecrawl } from './gatecrawl';
import { lightwake } from './lightwake';
import { saltmark } from './saltmark';

/**
 * Classic Terminal Games: rational reconstructions of command-line games.
 * Each one rebuilds the original's rules and feel in the engine from how the
 * game plays and is documented, with new names, art and text; nothing is
 * copied from the original's code or assets. docs/classic/README.md keeps the
 * notes on what was reconstructed, what was inferred and what was changed.
 */
export const CLASSICS: Demo[] = [
  {
    id: 'craterline', section: 'classic', title: 'Craterline', setup: craterline,
    credits: gameCredits({ role: 'Reconstructed from', names: ['AsciiPatrol'] }),
    blurb: 'Moon-buggy side scroller: roll across a cratered plain under three parallax layers, jump craters and rocks, and fire forward and straight up at once. A lettered course from A to Z with a time bonus at every point.',
    origin: { after: 'AsciiPatrol', by: 'msokalski (2017), after the arcade moon-buggy genre', license: 'GPL-3.0-or-later', url: 'https://github.com/msokalski/ascii-patrol', notes: 'craterline' },
  },
  {
    id: 'lightwake', section: 'classic', title: 'Lightwake', setup: lightwake,
    credits: gameCredits({ role: 'Reconstructed from', names: ['SSHTron'] }),
    blurb: 'Light-cycle arena for four riders, you and up to one friend against bots. Every rider leaves a wall; touch any wall and your run ends, your wall crumbles and you drop back in. Points for staying alive and for every rider who hits yours.',
    origin: { after: 'SSHTron', by: 'Zach Latta', license: 'MIT', url: 'https://github.com/zachlatta/sshtron', notes: 'lightwake' },
  },
  {
    id: 'gatecrawl', section: 'classic', title: 'Gatecrawl', setup: gatecrawl,
    credits: gameCredits({ role: 'Reconstructed from', names: ['DRL'] }),
    blurb: 'Turn-based shooter roguelike: eight floors of a breached base, guns with magazines and three kinds of ammo, monsters that shoot back, a trait at every level, and a warden at the gate.',
    origin: { after: 'DRL (DoomRL)', by: 'Kornel Kisielewicz, ChaosForge', license: 'GPL-2.0-or-later code, CC BY-SA 4.0 art', url: 'https://drl.chaosforge.org/', notes: 'gatecrawl' },
  },
  {
    id: 'saltmark', section: 'classic', title: 'Saltmark', setup: saltmark,
    credits: gameCredits({ role: 'Reconstructed from', names: ['Frotz'] }),
    blurb: 'Text adventure in a classic interpreter screen: status line, > prompt, [MORE], undo, save and restore. The Saltmark light is dark, the tide is in, and a ship is ringing for it.',
    origin: { after: 'Frotz', by: 'Stefan Jokisch (1995), David Griffith and others', license: 'GPL-2.0-or-later', url: 'https://gitlab.com/DavidGriffith/frotz', notes: 'saltmark' },
  },
];
