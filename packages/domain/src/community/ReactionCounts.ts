import type { ReactionEmoji } from './ReactionEmoji.js';

/** How many people left each reaction; the ones nobody left are missing. */
export type ReactionCounts = Partial<Record<ReactionEmoji, number>>;
