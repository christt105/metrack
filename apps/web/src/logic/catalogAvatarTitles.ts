import type { SearchResult } from '@metrack/domain';
import { AVATAR_TITLE_TYPES, sizedImageUrl } from '@metrack/domain';
import type { AvatarTitle } from './AvatarTitle';

/** The search results with a usable provider id, leaving out the titles already listed from the library. */
export function catalogAvatarTitles(
  results: readonly SearchResult[],
  library: readonly AvatarTitle[],
): AvatarTitle[] {
  const listed = new Set(library.map((title) => title.key));
  return results.flatMap((result) => {
    const type = AVATAR_TITLE_TYPES.find((candidate) => candidate === result.type);
    const providerId = Number(result.externalId);
    if (!type || !Number.isSafeInteger(providerId) || providerId < 1) return [];
    if (result.existingId !== null && listed.has(`library-${type}-${result.existingId}`)) return [];
    return [
      {
        key: `${result.provider}-${type}-${providerId}`,
        type,
        providerId,
        title: result.title,
        year: result.year === null ? null : String(result.year),
        poster: result.posterUrl === null ? null : sizedImageUrl(result.posterUrl, 'thumb'),
      },
    ];
  });
}
