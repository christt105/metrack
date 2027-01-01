import {
  importTitleKey,
  pickImportWork,
  spelledNumbersAsDigits,
  type Book,
  type ImportWorkCandidate,
  type ImportWorkMatch,
  type ImportWorkMatchRequest,
  type ImportWorkWanted,
  type Videogame,
} from '@metrack/domain';
import { HttpError } from '../http/HttpError.js';
import type { Logger } from '../notify/Logger.js';
import type { IgdbClient } from '../providers/igdb/IgdbClient.js';
import type { IgdbGame } from '../providers/igdb/IgdbGame.js';
import type { OpenLibraryClient } from '../providers/openlibrary/OpenLibraryClient.js';
import type { OpenLibraryWork } from '../providers/openlibrary/OpenLibraryWork.js';
import type { BookRepository } from '../storage/repositories/BookRepository.js';
import type { VideogameRepository } from '../storage/repositories/VideogameRepository.js';

const yearOfDay = (day: string | null): number | null =>
  day === null ? null : Number(day.slice(0, 4));

function libraryCandidate(
  entry: Videogame | Book,
  externalId: string | null,
  authors: string[],
): ImportWorkCandidate {
  const { id, title, releaseDate, status, startedAt, finishedAt, rating } = entry;
  return {
    externalId,
    entryId: id,
    titles: [title],
    year: yearOfDay(releaseDate),
    authors,
    library: { status, startedAt, finishedAt, rating },
  };
}

/** The library entries a history may mean: those that share its title, with or without the words of an edition. */
function related(
  wanted: ImportWorkWanted,
  candidates: ImportWorkCandidate[],
): ImportWorkCandidate[] {
  const title = importTitleKey(wanted.title);
  if (title === null) return [];
  return candidates.filter((candidate) =>
    candidate.titles.some((one) => {
      const key = importTitleKey(one);
      return key !== null && (key === title || key.startsWith(`${title} `));
    }),
  );
}

/**
 * Finds what a game or book of a history is, on IGDB or Open Library and in the user's library, and how sure that is
 * (see `pickImportWork`). Writes nothing.
 */
export class ImportWorkMatcher {
  constructor(
    private readonly games: VideogameRepository,
    private readonly books: BookRepository,
    private readonly openLibrary: OpenLibraryClient,
    private readonly igdb: IgdbClient | undefined,
    private readonly logger: Logger,
  ) {}

  get matchesGames(): boolean {
    return this.igdb !== undefined;
  }

  async match({ kind, title, year, author }: ImportWorkMatchRequest): Promise<ImportWorkMatch> {
    const wanted = { title, year, author };
    try {
      const candidates =
        kind === 'game' ? await this.gameCandidates(wanted) : await this.bookCandidates(wanted);
      const pick = pickImportWork(wanted, candidates);
      return { result: pick ? 'found' : 'not_found', pick };
    } catch (error) {
      this.logger.error(`Matching an imported ${kind} failed: ${String(error)}`);
      const busy = error instanceof HttpError && error.status === 429;
      return { result: busy ? 'busy' : 'unavailable', pick: null };
    }
  }

  private async gameCandidates(wanted: ImportWorkWanted): Promise<ImportWorkCandidate[]> {
    const igdb = this.igdb as IgdbClient;
    const library = await this.games.list();
    const byIgdb = new Map(
      library.flatMap((game) => (game.igdbId === null ? [] : [[game.igdbId, game] as const])),
    );
    const found = (game: IgdbGame): ImportWorkCandidate => {
      const entry = byIgdb.get(game.id);
      return {
        externalId: String(game.id),
        entryId: entry?.id ?? null,
        titles: [game.name ?? ''],
        year: game.first_release_date
          ? new Date(game.first_release_date * 1000).getUTCFullYear()
          : null,
        authors: [],
        library: entry ? libraryCandidate(entry, null, []).library : null,
      };
    };
    const search = async (title: string, year: number | null): Promise<ImportWorkCandidate[]> => {
      const games = await igdb.search(title, year);
      return games
        .sort((a, b) => Number(a.parent_game !== undefined) - Number(b.parent_game !== undefined))
        .map(found);
    };
    const own = related(
      wanted,
      library.map((game) =>
        libraryCandidate(game, game.igdbId === null ? null : String(game.igdbId), []),
      ),
    );
    const all = [...own, ...(await search(wanted.title, wanted.year))];
    if (pickImportWork(wanted, all)?.certainty === 'sure') return all;
    if (wanted.year !== null) all.push(...(await search(wanted.title, null)));
    const digits = spelledNumbersAsDigits(wanted.title);
    if (all.length === 0 && digits !== wanted.title) all.push(...(await search(digits, null)));
    return all;
  }

  private async bookCandidates(wanted: ImportWorkWanted): Promise<ImportWorkCandidate[]> {
    const library = await this.books.list();
    const byWork = new Map(
      library.flatMap((book) =>
        book.openLibraryId === null ? [] : [[book.openLibraryId, book] as const],
      ),
    );
    const own = related(
      wanted,
      library.map((book) => libraryCandidate(book, book.openLibraryId, book.authors)),
    );
    const query = [wanted.title, wanted.author].filter(Boolean).join(' ');
    const works = await this.openLibrary.search(query, null);
    return [...own, ...works.map((work) => this.bookCandidate(work, byWork))];
  }

  private bookCandidate(
    work: OpenLibraryWork,
    byWork: ReadonlyMap<string, Book>,
  ): ImportWorkCandidate {
    const externalId = work.key.replace(/^\/works\//, '');
    const entry = byWork.get(externalId);
    const edition = work.editions?.docs?.[0];
    const titles = [edition?.title, work.title].flatMap((title) => title?.trim() || []);
    return {
      externalId,
      entryId: entry?.id ?? null,
      titles: titles.length > 0 ? titles : [externalId],
      year: work.first_publish_year ?? null,
      authors: work.author_name ?? [],
      library: entry ? libraryCandidate(entry, externalId, []).library : null,
    };
  }
}
