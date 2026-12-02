import {
  availabilityWindowDays,
  matchSeasonsByAirDate,
  type Season,
  type SeasonSource,
} from '@metrack/domain';
import { emptySeason } from '../media/emptyEntities.js';
import type { SeriesRepository } from '../storage/repositories/SeriesRepository.js';
import type { SeasonRepository } from '../storage/repositories/SeasonRepository.js';
import type { ReconcileOrdering } from './ReconcileOrdering.js';
import type { ReconciledSeason } from './ReconciledSeason.js';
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
 * cleared when the source announces none.
 */
export async function reconcileSeasons(
  seriesId: number,
  release: SeriesRelease,
  today: string,
  ordering: ReconcileOrdering,
  repositories: {
    series: Pick<SeriesRepository, 'setNextEpisode'>;
    seasons: Pick<SeasonRepository, 'listByOrdering' | 'create' | 'updateCatalog'>;
  },
  now: () => Date = () => new Date(),
): Promise<ReconciledSeason[]> {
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

  for (const [index, s] of announced.entries()) {
    const match = local.find((l) => l.tmdbSeasonNumber === s.number);
    if (match) {
      result.push({
        season: await fillDate(seasons, match, s.airDate),
        airDate: s.airDate,
        created: false,
      });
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
    result.push({
      season: await seasons.updateCatalog(season.id, { tmdbSeasonNumber: provider.number }),
      airDate: provider.airDate,
      created: false,
    });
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
  }
  if (!ordering.updatesNextEpisode) return result;
  await series.setNextEpisode(
    seriesId,
    next === null
      ? null
      : {
          seasonNumber:
            result.find((r) => r.season.tmdbSeasonNumber === next.seasonNumber)?.season.number ??
            next.seasonNumber,
          episodeNumber: next.episodeNumber,
          airDate: next.airDate,
          name: next.name ?? null,
        },
    now().toISOString(),
  );
  return result;
}

async function fillDate(
  seasons: Pick<SeasonRepository, 'updateCatalog'>,
  season: Season,
  airDate: string,
): Promise<Season> {
  return season.firstAirDate === null
    ? await seasons.updateCatalog(season.id, { firstAirDate: airDate })
    : season;
}
