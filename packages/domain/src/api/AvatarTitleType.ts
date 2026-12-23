export const AVATAR_TITLE_TYPES = ['movie', 'series', 'videogame'] as const;

export type AvatarTitleType = (typeof AVATAR_TITLE_TYPES)[number];
