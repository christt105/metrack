import type { MediaSummary } from '@metrack/domain';
import { AVATAR_TITLE_TYPES, sizedImageUrl } from '@metrack/domain';
import type { AvatarTitle } from './AvatarTitle';

/** The movies, series and games of a library listing, as titles of the avatar picker. */
export function libraryAvatarTitles(items: readonly MediaSummary[]): AvatarTitle[] {
  return items.flatMap((item) => {
    const type = AVATAR_TITLE_TYPES.find((candidate) => candidate === item.type);
    if (!type) return [];
    return [
      {
        key: `library-${type}-${item.id}`,
        type,
        libraryId: item.id,
        title: item.title,
        year: item.releaseDate?.slice(0, 4) ?? null,
        poster: item.cover === null ? null : sizedImageUrl(item.cover, 'thumb'),
      },
    ];
  });
}
