import type { VideogameRepository } from '../storage/repositories/VideogameRepository.js';
import type { ImportedGameAdder } from './ImportedGameAdder.js';
import type { WorkShelf } from './WorkShelf.js';

export function gameShelf(games: VideogameRepository, adder: ImportedGameAdder): WorkShelf {
  return {
    get: (id) => games.get(id),
    findByExternalId: (externalId) => games.findByIgdbId(Number(externalId)),
    update: (id, state) => games.update(id, state),
    add: (externalId, state) => adder.addImported(externalId, state),
  };
}
