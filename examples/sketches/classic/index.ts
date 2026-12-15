import { gameCredits } from '../credits';
import type { Demo } from '../index';
import { ashfall } from './ashfall';
import { craterline } from './craterline';
import { deepholt } from './deepholt';
import { farhaul } from './farhaul';
import { gatecrawl } from './gatecrawl';
import { hollowmere } from './hollowmere';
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
  {
    id: 'ashfall', section: 'classic', title: 'Ashfall', setup: ashfall,
    credits: gameCredits({ role: 'Reconstructed from', names: ['Cataclysm: Dark Days Ahead'] }),
    blurb: 'Survival roguelike slice: one small town after the end. Search cupboards and fridges, craft spears, bandages, torches and barricades, keep hunger and thirst down, and live through three nights of the dead.',
    origin: { after: 'Cataclysm: Dark Days Ahead', by: 'Whales (2010), then the CleverRaven community', license: 'CC BY-SA 3.0', url: 'https://cataclysmdda.org/', notes: 'ashfall' },
  },
  {
    id: 'farhaul', section: 'classic', title: 'Farhaul', setup: farhaul,
    credits: gameCredits({ role: 'Reconstructed from', names: ['Ascii Sector'] }),
    blurb: 'Space trading and dogfights: jump between 24 sectors, buy low and sell high at farms, mines and labs, take contracts, refit the ship, and shoot it out with pirates in real time. Pay off the 20,000 credit loan.',
    origin: { after: 'Ascii Sector', by: 'Christian Knudsen (2007 on)', license: 'Freeware, closed source', url: 'https://www.asciisector.net/', notes: 'farhaul' },
  },
  {
    id: 'deepholt', section: 'classic', title: 'Deepholt', setup: deepholt,
    credits: gameCredits({ role: 'Reconstructed from', names: ['Dwarf Fortress'] }),
    blurb: 'Colony sim under a hill: mark rock to dig, trees to fell and fields to farm, place workshops and queue orders, and seven dwarves take the jobs themselves. Keep them fed and watered, and be ready for the raid on day 8.',
    origin: { after: 'Dwarf Fortress', by: 'Tarn and Zach Adams, Bay 12 Games (2006 on)', license: 'Proprietary, free of charge (classic version)', url: 'http://www.bay12games.com/dwarves/', notes: 'deepholt' },
  },
  {
    id: 'hollowmere', section: 'classic', title: 'Hollowmere', setup: hollowmere,
    credits: gameCredits({ role: 'Reconstructed from', names: ['Belegost'] }),
    blurb: 'A text adventure without typing, the Czech textovka way: pick a verb from the icon bar and a choice from its pop-up. Five things in your pack, a lantern burning down, and a door that shuts behind you. Bring the Dawnstone out from under the mountain.',
    origin: { after: 'Belegost (Czechoslovakia, 1989)', by: 'Miroslav Fídler, František Fuka and Tomáš Rylek (Golden Triangle), published by Cybexlab', license: 'Public domain per World of Spectrum ("Free (Public Domain)"); listed as freeware elsewhere', url: 'https://worldofspectrum.org/software?id=0006003', notes: 'hollowmere' },
  },
];
