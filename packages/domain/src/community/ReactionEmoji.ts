export const REACTION_EMOJIS = ['heart', 'laugh', 'fire', 'wow', 'sad', 'clap'] as const;

/** One of the fixed reactions, by the key it is stored under. */
export type ReactionEmoji = (typeof REACTION_EMOJIS)[number];
