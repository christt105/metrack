import { markdownText, shortText } from '@metrack/domain';
import { allEntries } from './allEntries.js';
import { entryStatus } from './entryStatus.js';
import { formatInteger } from './formatInteger.js';
import { homeEntries } from './homeEntries.js';
import { imageSrc } from './imageSrc.js';
import type { Library } from './Library.js';
import type { PublicEntry } from './PublicEntry.js';
import type { PublicPreview } from './PublicPreview.js';
import type { ShareCard } from './ShareCard.js';
import { homePath } from './sitePaths.js';

export const PREVIEW_WIDTH = 1200;
export const PREVIEW_HEIGHT = 630;

function nameOf(library: Library): string {
  return library.profile.intro?.trim() || `@${library.handle}`;
}

export function previewPath(handle: string): string {
  return `${homePath(handle)}preview.png`;
}

export function profileShare(
  library: Library,
  origin: string,
  path: string,
  imageVersion?: string,
): ShareCard {
  const name = nameOf(library);
  const description =
    markdownText(library.profile.about ?? '').trim() ||
    library.profile.description?.trim() ||
    (library.messages.lang === 'es'
      ? `Películas, series y juegos de ${name} en Media Tracker.`
      : `${name}'s movies, series and games on Media Tracker.`);
  return {
    title:
      name.toLowerCase() === 'media tracker'
        ? `${name} (@${library.handle})`
        : `${name} · Media Tracker`,
    siteName: 'Media Tracker',
    description,
    url: `${origin}${path}`,
    image:
      imageVersion === undefined
        ? null
        : `${origin}${previewPath(library.handle)}?v=${encodeURIComponent(imageVersion)}`,
    width: PREVIEW_WIDTH,
    height: PREVIEW_HEIGHT,
    alt:
      library.messages.lang === 'es'
        ? `Tarjeta de Media Tracker de ${name}`
        : `Media Tracker card for ${name}`,
    wide: true,
  };
}

function activity(entry: PublicEntry): string {
  return entry.rewatches.reduce(
    (date, rewatch) => (rewatch > date ? rewatch : date),
    entry.finishedAt ?? entry.startedAt ?? '',
  );
}

export function publicPreview(library: Library): PublicPreview {
  const recent = (entries: PublicEntry[]): PublicEntry[] =>
    [...entries].sort((a, b) => activity(b).localeCompare(activity(a)) || b.id - a.id);
  const banners = recent(allEntries(library)).filter((entry) => entry.kind !== 'season');
  const covers = recent(homeEntries(library)).flatMap((entry) => {
    const src = imageSrc(entry.cover, library.handle, 'thumb');
    return src === null ? [] : [src];
  });
  const finished = (entries: PublicEntry[]): number =>
    entries.filter((entry) => entryStatus(entry) === 'finished').length;
  const series = new Set(
    library.seasons.flatMap((season) =>
      entryStatus(season) === 'finished' && season.seriesId !== null ? [season.seriesId] : [],
    ),
  ).size;
  const { messages } = library;
  const counts = [
    [finished(library.movies), 'movie'],
    [series, 'tv'],
    [finished(library.videogames), 'videogame'],
  ] as const;
  return {
    handle: library.handle,
    name: shortText(nameOf(library), 48),
    counts: counts
      .map(([total, kind]) => {
        const label = total === 1 ? messages.typeLabels[kind] : messages.typePlurals[kind];
        return `${formatInteger(total, messages)} ${label.toLocaleLowerCase(messages.lang)}`;
      })
      .join(' · '),
    banner:
      banners
        .map((entry) => imageSrc(entry.banner, library.handle, 'banner'))
        .find((src) => src !== null) ?? null,
    avatar: imageSrc(library.profile.avatar, library.handle, 'thumb'),
    covers: [...new Set(covers)].slice(0, 7),
  };
}
