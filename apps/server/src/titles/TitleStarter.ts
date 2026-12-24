import type { Collection, EntityRef, MediaType } from '@metrack/domain';
import { ApiError } from '../api/ApiError.js';
import { isIsoDate } from '../media/isIsoDate.js';
import type { MediaEditor } from '../media/MediaEditor.js';
import type { SeasonRepository } from '../storage/repositories/SeasonRepository.js';
import type { TitleStart } from './TitleStart.js';

const COLLECTIONS: Partial<Record<MediaType, Collection>> = {
  movie: 'movies',
  videogame: 'games',
  book: 'books',
};

/** Puts the tracking of a title just added: on the title itself, or on the first season of a series that is not started. */
export class TitleStarter {
  constructor(
    private readonly editor: MediaEditor,
    private readonly seasons: Pick<SeasonRepository, 'listBySeries'>,
  ) {}

  /** Refuses dates that would make the edit fail, so a title is not added and then left untracked. */
  check(start: TitleStart): void {
    for (const date of [start.startedAt, start.finishedAt]) {
      if (date !== undefined && date !== null && !isIsoDate(date)) {
        throw ApiError.badRequest('invalid_date', `Not a valid date: ${date}`);
      }
    }
    if (
      start.startedAt !== undefined &&
      typeof start.finishedAt === 'string' &&
      start.finishedAt < start.startedAt
    ) {
      throw ApiError.badRequest('invalid_dates', 'finishedAt cannot be before startedAt');
    }
  }

  async start(ref: EntityRef, start: TitleStart): Promise<void> {
    if (start.status === 'planned') return;
    const patch = {
      status: start.status,
      ...(start.startedAt === undefined ? {} : { startedAt: start.startedAt }),
      ...(start.finishedAt === undefined ? {} : { finishedAt: start.finishedAt }),
    };
    const collection = COLLECTIONS[ref.type];
    if (collection) {
      await this.editor.patch(collection, ref.id, patch);
      return;
    }
    const first = (await this.seasons.listBySeries(ref.id))
      .filter((season) => season.status === 'planned')
      .sort((a, b) => a.number - b.number)[0];
    if (first) await this.editor.patch('seasons', first.id, patch);
  }
}
