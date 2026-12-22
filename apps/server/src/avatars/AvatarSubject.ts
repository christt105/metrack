import type { AvatarTitleType } from '@metrack/domain';

/** The title avatars are wanted for, by its TMDB id (movies and series) or its IGDB id (games). */
export interface AvatarSubject {
  type: AvatarTitleType;
  externalId: number;
}
