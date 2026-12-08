import type { Series } from '@metrack/domain';
import type { ReviewSubject } from '../storage/repositories/ReviewSubject.js';
import type { ReviewTitle } from './ReviewTitle.js';
import type { ReviewTitleSources } from './ReviewTitleSources.js';

/** The subjects of the user in scope that still exist and are still pending review, each once, in the given order. */
export async function loadPendingTitles(
  sources: ReviewTitleSources,
  subjects: readonly ReviewSubject[],
): Promise<ReviewTitle[]> {
  const seen = new Set<string>();
  const series = new Map<number, Series | undefined>();
  const titles: ReviewTitle[] = [];
  for (const subject of subjects) {
    const key = `${subject.type}-${subject.id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    if (subject.type === 'season') {
      const season = await sources.seasons.get(subject.id);
      if (!season?.pendingReview) continue;
      if (!series.has(season.seriesId)) {
        series.set(season.seriesId, await sources.series.get(season.seriesId));
      }
      const parent = series.get(season.seriesId);
      if (!parent) continue;
      titles.push({
        subject,
        name: parent.title,
        season: season.number,
        cover: season.cover ?? parent.cover,
      });
      continue;
    }
    const repository =
      subject.type === 'movie'
        ? sources.movies
        : subject.type === 'videogame'
          ? sources.videogames
          : sources.books;
    const entity = await repository.get(subject.id);
    if (!entity?.pendingReview) continue;
    titles.push({ subject, name: entity.title, cover: entity.cover });
  }
  return titles;
}
