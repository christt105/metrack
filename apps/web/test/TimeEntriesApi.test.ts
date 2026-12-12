import { describe, expect, it } from 'vitest';
import { recorder } from './recordApi';

const empty = JSON.stringify({ entries: [], totalMinutes: null, unplacedMinutes: null });

describe('TimeEntriesApi', () => {
  it('lists the entries of a game and a book', async () => {
    const games = recorder(new Response(empty));
    await games.client.timeEntries.list('games', 3);
    const books = recorder(new Response(empty));
    await books.client.timeEntries.list('books', 4);
    expect(games.calls[0]?.url).toBe('/api/games/3/time-entries');
    expect(books.calls[0]?.url).toBe('/api/books/4/time-entries');
  });

  it('adds, changes and removes an entry', async () => {
    const add = recorder(new Response(empty));
    await add.client.timeEntries.add('games', 3, { date: '2024-05-01', minutes: 90 });
    const update = recorder(new Response(empty));
    await update.client.timeEntries.update('games', 3, 7, { minutes: 30 });
    const remove = recorder(new Response(empty));
    await remove.client.timeEntries.remove('games', 3, 7);
    expect(
      [add, update, remove].map(({ calls }) => [calls[0]?.init?.method, calls[0]?.url]),
    ).toEqual([
      ['POST', '/api/games/3/time-entries'],
      ['PATCH', '/api/games/3/time-entries/7'],
      ['DELETE', '/api/games/3/time-entries/7'],
    ]);
    expect(add.calls[0]?.init?.body).toBe('{"date":"2024-05-01","minutes":90}');
    expect(update.calls[0]?.init?.body).toBe('{"minutes":30}');
  });

  it('sets the undated minutes with a PUT', async () => {
    const put = recorder(new Response(empty));
    await put.client.timeEntries.setUndated('books', 4, { minutes: 120 });
    expect(put.calls[0]?.init?.method).toBe('PUT');
    expect(put.calls[0]?.url).toBe('/api/books/4/time-entries/undated');
    expect(put.calls[0]?.init?.body).toBe('{"minutes":120}');
  });
});
