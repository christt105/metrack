import { describe, expect, it } from 'vitest';
import { HardcoverImageProvider } from '../src/artwork/HardcoverImageProvider.js';
import type { ImageSubject } from '../src/artwork/ImageSubject.js';
import { emptyBook, emptyMovie } from '../src/media/emptyEntities.js';
import { HardcoverClient } from '../src/providers/hardcover/HardcoverClient.js';
import { hardcoverFetch } from './support/hardcoverFetch.js';

const ASSETS = 'https://assets.hardcover.app/editions';

function image(name: string, width = 338, height = 500) {
  return { url: `${ASSETS}/${name}.jpg`, width, height };
}

function edition(id: number, language: string | null, name: string | null) {
  return { id, language: language ? { code2: language } : null, image: name ? image(name) : null };
}

const RESPONSE = {
  data: {
    editions: [
      {
        ...edition(10, 'es', 'norma'),
        image: image('norma', 1357, 2066),
        book: {
          id: 5,
          image: image('viz'),
          editions: [
            edition(11, 'en', 'viz'),
            edition(10, 'es', 'norma'),
            edition(12, 'fr', 'ki-oon'),
            edition(13, 'es', 'panini'),
            edition(14, 'es', null),
          ],
        },
      },
    ],
  },
};

function subject(isbn: string | null): ImageSubject {
  return { type: 'book', entity: { ...emptyBook(), id: 1, isbn } };
}

function provider(body: unknown = RESPONSE, language = 'es') {
  const hardcover = hardcoverFetch({ body });
  return {
    hardcover,
    provider: new HardcoverImageProvider(
      new HardcoverClient(hardcover.fetch, { apiKey: 'tok' }),
      language,
    ),
  };
}

describe('HardcoverImageProvider', () => {
  it('supports book covers only', () => {
    const { provider: p } = provider();
    expect(p.supports('book', 'cover')).toBe(true);
    expect(p.supports('book', 'banner')).toBe(false);
    expect(p.supports('movie', 'cover')).toBe(false);
  });

  it('puts the edition of the ISBN first, then the configured language, the rest, and the book cover', async () => {
    const { provider: p } = provider();
    const candidates = await p.candidates(subject('9788467940657'));
    expect(candidates.map((c) => c.url.split('/').pop())).toEqual([
      'norma.jpg',
      'panini.jpg',
      'viz.jpg',
      'ki-oon.jpg',
    ]);
    expect(candidates[0]).toEqual({
      provider: 'hardcover',
      url: `${ASSETS}/norma.jpg`,
      thumbUrl: `${ASSETS}/norma.jpg`,
      width: 1357,
      height: 2066,
      score: null,
      language: 'es',
    });
    expect(candidates.map((c) => c.language)).toEqual(['es', 'es', 'en', 'fr']);
  });

  it('puts another language first when it is the configured one', async () => {
    const { provider: p } = provider(RESPONSE, 'fr');
    const candidates = await p.candidates(subject('9788467940657'));
    expect(candidates.map((c) => c.url.split('/').pop())).toEqual([
      'norma.jpg',
      'ki-oon.jpg',
      'viz.jpg',
      'panini.jpg',
    ]);
  });

  it('keeps the book cover, without a language, when no edition offers it', async () => {
    const { provider: p } = provider({
      data: {
        editions: [
          {
            id: 1,
            language: null,
            image: null,
            book: { id: 2, image: image('only'), editions: null },
          },
        ],
      },
    });
    const candidates = await p.candidates(subject('9788467940657'));
    expect(candidates.map((c) => [c.url, c.language])).toEqual([[`${ASSETS}/only.jpg`, null]]);
  });

  it('returns nothing without a request for a book without an ISBN or another kind of title', async () => {
    const { provider: p, hardcover } = provider();
    expect(await p.candidates(subject(null))).toEqual([]);
    expect(await p.candidates(subject(''))).toEqual([]);
    expect(await p.candidates({ type: 'movie', entity: { ...emptyMovie(), id: 1 } })).toEqual([]);
    expect(hardcover.calls).toHaveLength(0);
  });

  it('looks an ISBN-10 up by isbn_10', async () => {
    const { provider: p, hardcover } = provider({ data: { editions: [] } });
    expect(await p.candidates(subject('84-679-4065-X'))).toEqual([]);
    expect(hardcover.calls).toHaveLength(1);
    expect(hardcover.calls[0]!.query).toContain('isbn_10: {_in: ["846794065X"]}');
  });

  it('owns only https images of the Hardcover asset host', () => {
    const { provider: p } = provider();
    expect(p.owns(`${ASSETS}/a.jpg`)).toBe(true);
    expect(p.owns('http://assets.hardcover.app/a.jpg')).toBe(false);
    expect(p.owns('https://hardcover.app/a.jpg')).toBe(false);
    expect(p.owns('not a url')).toBe(false);
  });
});
