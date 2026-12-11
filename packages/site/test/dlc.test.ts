import { describe, expect, it } from 'vitest';
import { buildLibrary, renderDetail, renderFeed, renderHome } from '../src/index.js';
import { game, input } from './support.js';

const library = buildLibrary(
  input({
    videogames: [
      game({
        id: 1,
        title: 'Hollow Knight: Silksong',
        status: 'completed',
        finishedAt: '2025-10-01',
      }),
      game({
        id: 2,
        title: 'Sea of Sorrow',
        parentId: 1,
        gameType: 'dlc',
        status: 'completed',
        finishedAt: '2026-12-10',
        releaseDate: '2026-12-01',
        cover: 'https://images.igdb.com/igdb/image/upload/t_cover_big/sea.jpg',
      }),
      game({ id: 3, title: 'Second DLC', parentId: 1, releaseDate: '2026-06-01' }),
    ],
  }),
);

describe('public DLC', () => {
  it('lists the DLC on the page of the base game, oldest first', () => {
    const html = renderDetail(library, 'videogame', 1) as string;
    const section = html.slice(html.indexOf('<h2 class="section-title">DLC</h2>'));
    expect(section).not.toBe(html);
    expect(section.indexOf('Second DLC')).toBeLessThan(section.indexOf('Sea of Sorrow'));
    expect(section).toContain('href="/u/ana/videogame/2"');
  });

  it('shows the base game on the page of a DLC', () => {
    const html = renderDetail(library, 'videogame', 2) as string;
    expect(html).toContain('<h2 class="section-title">Juego base</h2>');
    expect(html).toContain('Hollow Knight: Silksong');
    expect(html).not.toContain('<h2 class="section-title">DLC</h2>');
  });

  it('keeps the DLC as a game of its own in the list and the feed, with its cover and date', () => {
    const home = renderHome(library);
    const card = home.split('<article class="card"').find((part) => part.includes('Sea of Sorrow'));
    expect(card).toContain('sea.jpg');
    expect(card).toContain('10 dic 2026');
    expect(renderFeed(library, 'https://example.com')).toContain('Sea of Sorrow');
  });
});
