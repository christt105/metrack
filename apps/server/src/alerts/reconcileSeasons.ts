import {
  availabilityWindowDays,
  matchSeasonsByAirDate,
  type NextEpisode,
  type Season,
  type SeasonSource,
} from '@metrack/domain';
import { emptySeason } from '../media/emptyEntities.js';
import { CatalogConflictError } from '../storage/CatalogConflictError.js';
import type { SeriesRepository } from '../storage/repositories/SeriesRepository.js';
import type { SeasonRepository } from '../storage/repositories/SeasonRepository.js';
import type { ReconcileOrdering } from './ReconcileOrdering.js';
import type { ReconciledSeason } from './ReconciledSeason.js';
import type { SeasonReconciliation } from './SeasonReconciliation.js';
import type { SeriesRelease } from './SeriesRelease.js';

const DAY_MS = 86_400_000;

function addDays(date: string, days: number): string {
  return new Date(Date.parse(date) + days * DAY_MS).toISOString().slice(0, 10);
}

/**
 * Links the seasons a source announces to the local seasons of one ordering of a series and creates the ones that
 * are new in that ordering. The other orderings are neither read nor written. A season is linked by its stored provider number first, then by the date of its first episode,
 * never by number alone, so a season that Jellyfin numbers differently is not duplicated. Only seasons
 * released recently or still to come are created, so seasons missing locally from long ago are left alone.
 * Seasons without a date are not announced yet and are ignored. When `ordering` says so, the next episode the
 * source announces is stored on the series, numbered by the local season it belongs to when there is one, and
 * cleared when the source announces none. The result says whether a season was created or linked, a premiere date
 * filled in or the next episode changed; storing when the next episode was checked does not count. A season whose
 * row changed since it was read is neither linked nor filled in, and that does not count as a change: the next
 * check does it.
 */
export async function reconcileSeasons(
  seriesId: number,
  release: SeriesRelease,
  today: string,
  ordering: ReconcileOrdering,
  repositories: {
    series: SeriesRepository;
    seasons: SeasonRepository;
  },
  now: () => Date = () => new Date(),
): Promise<SeasonReconciliation> {
  const { series, seasons } = repositories;
  const next = release.nextEpisode;
  const announced = release.seasons
    .filter(
      (s) =>
        s.number >= 1 && (release.numberOfSeasons === 0 || s.number <= release.numberOfSeasons),
    )
    .map((s) => ({
      ...s,
      airDate:
        s.airDate ??
        (next?.seasonNumber === s.number && next.episodeNumber === 1 ? next.airDate : null),
    }))
    .filter((s): s is typeof s & { airDate: string } => s.airDate !== null);

  const providerSeasons: SeasonSource[] = announced.map((s) => ({
    number: s.number,
    firstAirDate: s.airDate,
    episodeCount: s.episodeCount ?? 0,
    ...(s.name === null ? {} : { title: s.name }),
  }));
  const local = await seasons.listByOrdering(seriesId, ordering.episodeGroup);
  const result: ReconciledSeason[] = [];
  const unlinkedLocal: Season[] = [];
  const pending: number[] = [];
  const linked = new Set<number>();
  let changed = false;

  for (const [index, s] of announced.entries()) {
    const match = local.find((l) => l.tmdbSeasonNumber === s.number);
    if (match) {
      const { season, filled } = await fillDate(seasons, match, s.airDate);
      if (filled) changed = true;
      result.push({ season, airDate: s.airDate, created: false });
      linked.add(match.id);
    } else {
      pending.push(index);
    }
  }
  for (const l of local) {
    if (!linked.has(l.id) && l.tmdbSeasonNumber === null && l.firstAirDate !== null) {
      unlinkedLocal.push(l);
    }
  }

  const pairs = matchSeasonsByAirDate(
    unlinkedLocal.map((l) => ({
      number: l.id,
      firstAirDate: l.firstAirDate ?? '',
      episodeCount: l.episodeCount ?? 0,
    })),
    pending.flatMap((index) => {
      const source = providerSeasons[index];
      return source ? [{ ...source, number: index }] : [];
    }),
  );
  const matchedPending = new Set<number>();
  for (const { preferred, fallback } of pairs.matched) {
    const season = local.find((l) => l.id === preferred.number);
    const provider = announced[fallback.number];
    if (!season || !provider) continue;
    matchedPending.add(fallback.number);
    const linkedSeason = await unlessConflicting(() =>
      seasons.updateCatalog(season.id, { tmdbSeasonNumber: provider.number }, { expected: season }),
    );
    if (!linkedSeason) continue;
    changed = true;
    result.push({ season: linkedSeason, airDate: provider.airDate, created: false });
  }

  const cutoff = addDays(today, -availabilityWindowDays('season'));
  const taken = new Set(local.map((l) => l.number));
  for (const index of pending) {
    const provider = announced[index];
    const source = providerSeasons[index];
    if (!provider || !source || matchedPending.has(index) || provider.airDate < cutoff) continue;
    const number = taken.has(source.number) ? Math.max(0, ...taken) + 1 : source.number;
    taken.add(number);
    const created = await seasons.create({
      ...emptySeason(),
      seriesId,
      episodeGroup: ordering.episodeGroup,
      number,
      tmdbSeasonNumber: provider.number,
      title: source.title ?? provider.name,
      overview: provider.overview,
      firstAirDate: provider.airDate,
      episodeCount: provider.episodeCount,
    });
    result.push({ season: created, airDate: provider.airDate, created: true });
    changed = true;
  }
  if (!ordering.updatesNextEpisode) return { seasons: result, changed };
  const nextEpisode: NextEpisode | null =
    next === null
      ? null
      : {
          seasonNumber:
            result.find((r) => r.season.tmdbSeasonNumber === next.seasonNumber)?.season.number ??
            next.seasonNumber,
          episodeNumber: next.episodeNumber,
          airDate: next.airDate,
          name: next.name ?? null,
        };
  const stored = await series.get(seriesId);
  if (!stored || !sameNextEpisode(stored.nextEpisode, nextEpisode)) changed = true;
  await series.updateCatalog(seriesId, {
    nextEpisode,
    nextEpisodeCheckedAt: now().toISOString(),
  });
  return { seasons: result, changed };
}

function sameNextEpisode(a: NextEpisode | null, b: NextEpisode | null): boolean {
  if (a === null || b === null) return a === b;
  return (
    a.seasonNumber === b.seasonNumber &&
    a.episodeNumber === b.episodeNumber &&
    a.airDate === b.airDate &&
    a.name === b.name
  );
}

async function fillDate(
  seasons: SeasonRepository,
  season: Season,
  airDate: string,
): Promise<{ season: Season; filled: boolean }> {
  if (season.firstAirDate !== null) return { season, filled: false };
  const filled = await unlessConflicting(() =>
    seasons.updateCatalog(season.id, { firstAirDate: airDate }, { expected: season }),
  );
  return filled ? { season: filled, filled: true } : { season, filled: false };
}

async function unlessConflicting<T>(write: () => Promise<T>): Promise<T | undefined> {
  try {
    return await write();
  } catch (error) {
    if (error instanceof CatalogConflictError) return undefined;
    throw error;
  }
}
