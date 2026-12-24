import { describe, expect, it } from 'vitest';
import { en } from '../src/i18n/messages/en';
import { es } from '../src/i18n/messages/es';

describe('quick action labels', () => {
  it('say watched, played or read depending on the collection, in both languages', () => {
    expect(es.quick.watchedToday.games).toBe('Completado hoy');
    expect(es.quick.watchedToday.books).toBe('Leído hoy');
    expect(es.quick.watchedToday.movies).toBe('Visto hoy');
    expect(en.quick.watchedToday.games).toBe('Completed today');
    expect(en.quick.watchedToday.books).toBe('Read today');
    expect(en.quick.watchedDone.series).toBe('Marked as watched today');
    expect(es.quick.watchedDone.games).toBe('Marcado como completado hoy');
  });

  it('say the search result completes the title without claiming a date', () => {
    expect(es.search.quickDone).toEqual({ video: 'Visto', games: 'Completado', books: 'Leído' });
    expect(en.search.quickDone).toEqual({ video: 'Watched', games: 'Completed', books: 'Read' });
  });
});
