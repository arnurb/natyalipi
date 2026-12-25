import { bricksmith, pong, wickrun } from './arcade';
import { ashfall, craterline, deepholt, gatecrawl, hollowmere, lightwake } from './classics';
import type { AnyWatchable } from './entry';
import { farhaul } from './farhaul';

export type { AnyWatchable, GameView, Watchable } from './entry';

/** Every game whose bots can be recorded and watched. To add one, see "Replays" in docs/README.md. */
export const WATCHABLE: AnyWatchable[] = [gatecrawl, ashfall, farhaul, deepholt, craterline, lightwake, hollowmere, wickrun, bricksmith, pong];

export const findWatchable = (id: string): AnyWatchable | undefined => WATCHABLE.find((w) => w.game.id === id);
