import type { AvatarTitleType } from '@metrack/domain';

/** A title the avatar picker offers: one of the library, or a catalog search result. */
export type AvatarTitle = {
  key: string;
  type: AvatarTitleType;
  title: string;
  year: string | null;
  poster: string | null;
} & ({ libraryId: number } | { providerId: number });
