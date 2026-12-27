import type { WrappedSummary } from '@metrack/domain';
import { describe, expect, it } from 'vitest';
import { englishMessages, spanishMessages } from '../src/index.js';
import { ellipsize, fitSize, wrapLines } from '../src/wrapped-image/fitText.js';
import {
  buildWrappedImageContent,
  layoutWrappedImage,
  WRAPPED_IMAGE_FORMATS,
  type WrappedImageContent,
  type WrappedImageFormat,
  type WrappedImageLayout,
} from '../src/wrapped-image/index.js';
import type { WrappedImageMeasure } from '../src/wrapped-image/WrappedImageMeasure.js';
import { fullSummary, wrappedItem } from './wrappedFixture.js';

const t = englishMessages.wrapped.image;
const measure: WrappedImageMeasure = (text, style) =>
  Array.from(text).length * (style.size * 0.55 + style.letterSpacing);
const options = {
  name: 'Ana',
  address: 'metrack.example/u/ana',
  imageSrc: (ref: string | null) => (ref === null ? null : `https://img.example${ref}`),
};
const content = (summary: WrappedSummary = fullSummary()): WrappedImageContent =>
  buildWrappedImageContent(summary, t, options);
const FORMATS: WrappedImageFormat[] = ['story', 'post'];

function gamesOnly(): WrappedSummary {
  const summary = fullSummary();
  summary.series.binge = null;
  summary.best = [];
  summary.genres = [];
  summary.time.minutes = 0;
  summary.totals = {
    movies: 0,
    episodes: 0,
    seasonsFinished: 0,
    gamesFinished: 3,
    books: 0,
    reviews: 0,
    rewatches: 0,
  };
  summary.covers = [wrappedItem(30, 'videogame')];
  return summary;
}

function quiet(): WrappedSummary {
  const summary = gamesOnly();
  summary.games.gameOfYear = null;
  summary.games.genres = [];
  summary.calendar.bestMonth = null;
  summary.totals.gamesFinished = 0;
  summary.calendar.activeDays = 0;
  summary.covers = [];
  return summary;
}

function longTitles(): WrappedSummary {
  const summary = fullSummary();
  const words = 'An Extraordinarily Long Title That Keeps Going Supercalifragilisticexpialidocious';
  summary.series.binge!.item = wrappedItem(7, 'season', { title: `${words} ${words}` });
  summary.games.gameOfYear!.item = wrappedItem(30, 'videogame', {
    title: 'Pneumonoultramicroscopicsilicovolcanoconiosisthegamedeluxeedition',
  });
  summary.time.minutes = 123456789;
  summary.totals.episodes = 1234567;
  return summary;
}

function texts(layout: WrappedImageLayout) {
  return layout.ops.flatMap((op) => (op.kind === 'text' ? [op] : []));
}

function expectInside(layout: WrappedImageLayout): void {
  for (const op of texts(layout)) {
    const width = measure(op.text, op.style);
    const left = op.align === 'left' ? op.x : op.x - width;
    expect(left).toBeGreaterThanOrEqual(72 - 0.01);
    expect(left + width).toBeLessThanOrEqual(layout.width - 72 + 0.01);
    expect(op.y).toBeLessThanOrEqual(layout.height - 72);
    expect(op.y - op.style.size).toBeGreaterThanOrEqual(0);
  }
  for (const op of layout.ops) {
    if (op.kind === 'box' || (op.kind === 'picture' && op.radius > 0)) {
      expect(op.x + op.width).toBeLessThanOrEqual(layout.width - 72 + 0.01);
      expect(op.y + op.height).toBeLessThanOrEqual(layout.height - 72 + 0.01);
    }
  }
}

describe('buildWrappedImageContent', () => {
  it('writes the headline, the nonzero counts in order and every fact present', () => {
    const shown = content();
    expect(shown).toMatchObject({
      year: 2026,
      kicker: 'metrack · Wrapped 2026',
      title: "Ana's 2026",
      hours: '100 h',
      hoursLine: 'That is 4.2 days in a row',
      address: 'metrack.example/u/ana',
      period: '1 Jan 2026 to 31 Dec 2026',
      fileName: 'metrack-wrapped-2026',
      shareTitle: 'My 2026 in metrack',
    });
    expect(shown.counts.map((count) => count.label)).toEqual([
      'movies',
      'episodes',
      'seasons finished',
      'games finished',
      'book',
      'reviews',
    ]);
    expect(shown.counts[0]).toEqual({ value: '12', label: 'movies' });
    expect(shown.facts).toEqual([
      { label: 'Marathon of the year', value: 'Marathon Show S2' },
      { label: 'Game of the year', value: 'Big Game' },
      { label: 'Top genre', value: 'Drama' },
      { label: 'Biggest month', value: 'December' },
    ]);
  });

  it('keeps one slot per cover, empty when the picture cannot load', () => {
    const summary = fullSummary();
    summary.covers = [wrappedItem(1), wrappedItem(2, 'movie', { cover: null })];
    expect(content(summary).covers).toEqual([
      `https://img.example/api/images/${'d'.repeat(64)}`,
      null,
    ]);
  });

  it('takes the marathon banner, else the first best-of banner, else none', () => {
    const summary = fullSummary();
    expect(content(summary).banner).toBe(`https://img.example/api/images/${'c'.repeat(64)}`);
    summary.series.binge = null;
    summary.best[0]!.items[0]!.item = wrappedItem(1, 'movie', { banner: '/best.jpg' });
    expect(content(summary).banner).toBe('https://img.example/best.jpg');
    summary.best = [];
    expect(content(summary).banner).toBeNull();
  });

  it('tells a games-only year by its games', () => {
    const shown = content(gamesOnly());
    expect(shown.hours).toBeNull();
    expect(shown.hoursLine).toBeNull();
    expect(shown.counts).toEqual([
      { value: '3', label: 'games finished' },
      { value: '60', label: 'active days' },
    ]);
    expect(shown.facts).toEqual([
      { label: 'Game of the year', value: 'Big Game' },
      { label: 'Top genre', value: 'RPG' },
      { label: 'Biggest month', value: 'December' },
    ]);
  });

  it('leaves the day line out under a day and keeps an empty year empty', () => {
    const summary = quiet();
    summary.time.minutes = 45;
    const shown = content(summary);
    expect(shown.hours).toBe('45 min');
    expect(shown.hoursLine).toBeNull();
    expect(shown.counts).toEqual([]);
    expect(shown.facts).toEqual([]);
    expect(shown.covers).toEqual([]);
  });

  it('says so far in Spanish while the year is running', () => {
    const summary = { ...fullSummary(), inProgress: true };
    const shown = buildWrappedImageContent(summary, spanishMessages.wrapped.image, options);
    expect(shown.title).toBe('El 2026 de Ana hasta ahora');
  });

  it('writes Spanish with the Spanish texts', () => {
    const shown = buildWrappedImageContent(fullSummary(), spanishMessages.wrapped.image, options);
    expect(shown).toMatchObject({
      title: 'El 2026 de Ana',
      hoursLine: 'Son 4,2 días seguidos',
      period: 'Del 1 ene 2026 al 31 dic 2026',
    });
    expect(shown.facts[0]).toEqual({ label: 'Maratón del año', value: 'Marathon Show T2' });
  });
});

describe('layoutWrappedImage', () => {
  it('draws each format at its size, on the dark surface', () => {
    for (const format of FORMATS) {
      const layout = layoutWrappedImage(content(), format, measure);
      expect([layout.width, layout.height]).toEqual([
        WRAPPED_IMAGE_FORMATS[format].width,
        WRAPPED_IMAGE_FORMATS[format].height,
      ]);
      expect(layout.ops[0]).toEqual({ kind: 'fill', color: '#161c1a' });
    }
  });

  it('keeps everything inside the margins for every kind of year', () => {
    for (const summary of [fullSummary(), gamesOnly(), quiet(), longTitles()]) {
      for (const format of FORMATS)
        expectInside(layoutWrappedImage(content(summary), format, measure));
    }
  });

  it('shows the whole year in a story and keeps the post full by dropping the least important parts', () => {
    const story = texts(layoutWrappedImage(content(), 'story', measure)).map((op) => op.text);
    expect(story).toEqual(expect.arrayContaining(['reviews', 'BIGGEST MONTH']));
    const post = layoutWrappedImage(content(), 'post', measure);
    const postTexts = texts(post).map((op) => op.text);
    expect(postTexts).toContain('MARATHON OF THE YEAR');
    expect(postTexts).not.toContain('BIGGEST MONTH');
    const footer = texts(post).at(-1)!;
    expect(footer.text).toBe('1 Jan 2026 to 31 Dec 2026');
    expect(footer.y).toBeGreaterThan(post.height - 72 - 40);
  });

  it('pins the footer to the bottom of a nearly empty year', () => {
    for (const format of FORMATS) {
      const layout = layoutWrappedImage(content(quiet()), format, measure);
      const footer = texts(layout).at(-1)!;
      expect(footer.y).toBeGreaterThan(layout.height - 72 - 60);
    }
  });

  it('wraps long titles into two lines at most and cuts them with an ellipsis', () => {
    const layout = layoutWrappedImage(content(longTitles()), 'story', measure);
    const values = texts(layout).filter((op) => op.style.size >= 30 && op.style.size < 60);
    const cut = values.filter((op) => op.text.endsWith('…'));
    expect(cut.length).toBeGreaterThan(0);
    const marathon = texts(layout).filter(
      (op) => op.text.startsWith('An Extraordinarily') || op.text.startsWith('Going'),
    );
    expect(marathon.length).toBeLessThanOrEqual(2);
  });

  it('draws the banner faded into the surface, or a soft glow without one', () => {
    const withBanner = layoutWrappedImage(content(), 'story', measure).ops;
    expect(withBanner[1]).toMatchObject({ kind: 'picture', opacity: 0.55, y: 0, width: 1080 });
    expect(withBanner[2]).toMatchObject({ kind: 'fade', to: '#161c1a' });
    const without = layoutWrappedImage(content(gamesOnly()), 'post', measure).ops;
    expect(without[1]).toMatchObject({ kind: 'fade', from: 'rgba(159, 199, 184, 0.16)' });
    expect(without.filter((op) => op.kind === 'picture')).toHaveLength(1);
  });

  it('gives every cover slot a tile and a picture only when it has an address', () => {
    const summary = fullSummary();
    summary.series.binge = null;
    summary.best = [];
    summary.covers = [wrappedItem(1), wrappedItem(2, 'movie', { cover: null })];
    const ops = layoutWrappedImage(content(summary), 'story', measure).ops;
    expect(ops.filter((op) => op.kind === 'picture')).toHaveLength(1);
    const slots = ops.filter((op) => op.kind === 'box' && op.radius < 20);
    expect(slots).toHaveLength(2);
  });
});

describe('fitText', () => {
  const style = { size: 10, weight: 400 as const, letterSpacing: 0 };

  it('cuts a text with an ellipsis only when it does not fit', () => {
    expect(ellipsize('short', 100, style, measure)).toBe('short');
    const cut = ellipsize('a much longer text than fits', 60, style, measure);
    expect(cut.endsWith('…')).toBe(true);
    expect(measure(cut, style)).toBeLessThanOrEqual(60);
    expect(ellipsize('anything', 1, style, measure)).toBe('');
  });

  it('wraps at word boundaries into the lines allowed', () => {
    expect(wrapLines('one two three', 1000, 2, style, measure)).toEqual(['one two three']);
    expect(wrapLines('one two three four', 50, 2, style, measure)).toEqual([
      'one two',
      'three fo…',
    ]);
    const long = wrapLines('Supercalifragilistic word', 50, 2, style, measure);
    expect(long[0]!.endsWith('…')).toBe(true);
    expect(long).toHaveLength(2);
    expect(wrapLines('', 50, 2, style, measure)).toEqual([]);
  });

  it('shrinks a size until the text fits, never below the minimum', () => {
    expect(fitSize('12', 100, style, measure, 4)).toBe(10);
    expect(fitSize('1234567890', 27.5, style, measure, 4)).toBe(5);
    expect(fitSize('1234567890', 1, style, measure, 4)).toBe(4);
  });
});
