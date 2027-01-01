import type { BookRepository } from '../storage/repositories/BookRepository.js';
import type { ImportedBookAdder } from './ImportedBookAdder.js';
import type { WorkShelf } from './WorkShelf.js';

export function bookShelf(books: BookRepository, adder: ImportedBookAdder): WorkShelf {
  return {
    get: (id) => books.get(id),
    findByExternalId: (externalId) => books.findByOpenLibraryId(externalId),
    update: (id, state) => books.update(id, state),
    add: (externalId, state) => adder.addImported(externalId, state),
  };
}
