import { describe, expect, it } from 'vitest';
import { MAL_MAX_MEGABYTES } from '../src/logic/import/MAL_MAX_MEGABYTES';
import { parseMalExport } from '../src/logic/import/parseMalExport';
import { readMalFile } from '../src/logic/import/readMalFile';
import { animeXml, gzipped, MAL_XML, malXml } from './malFixtures';

const LATEST = '2026-06-02';

describe('readMalFile', () => {
  it('reads the export as downloaded and unpacked', async () => {
    expect(await readMalFile(new Blob([gzipped(MAL_XML)]))).toBe(MAL_XML);
    expect(await readMalFile(new Blob([MAL_XML]))).toBe(MAL_XML);
  });

  it('refuses a small file that unpacks into a huge one', async () => {
    const bomb = gzipped(' '.repeat(MAL_MAX_MEGABYTES.unpacked * 1_000_000 + 1));
    expect(bomb.byteLength).toBeLessThan(100_000);
    await expect(readMalFile(new Blob([bomb]))).rejects.toMatchObject({ code: 'too_large' });
  });

  it('refuses a file that is too large before reading it', async () => {
    for (const [head, megabytes] of [
      [gzipped('x'), MAL_MAX_MEGABYTES.packed],
      ['<', MAL_MAX_MEGABYTES.unpacked],
    ] as const) {
      const file = new Blob([head]);
      Object.defineProperty(file, 'size', { value: megabytes * 1_000_000 + 1 });
      await expect(readMalFile(file)).rejects.toMatchObject({ code: 'too_large' });
    }
  });

  it('says when a file cannot be unpacked', async () => {
    const cut = gzipped(MAL_XML).slice(0, 60);
    await expect(readMalFile(new Blob([cut]))).rejects.toMatchObject({ code: 'unreadable' });
  });
});

describe('parseMalExport', () => {
  it('reads the anime of an export', () => {
    const { entries, extras } = parseMalExport(MAL_XML, LATEST);
    expect(entries).toHaveLength(7);
    expect(entries[3]).toEqual({
      malId: 14,
      title: 'Paper Moon Harbour',
      movie: true,
      total: 1,
      watched: 1,
      status: 'completed',
      score: 9,
      startedOn: null,
      finishedOn: '2022-03-04',
    });
    expect(extras).toEqual({ dates: 1, rewatched: 1, comments: 0, tags: 0 });
  });

  it('keeps the characters of a title', () => {
    const xml = malXml(animeXml({ series_title: 'Ampère & <Söhne> 星' }));
    expect(parseMalExport(xml, LATEST).entries[0]?.title).toBe('Ampère & <Söhne> 星');
  });

  it.each([
    ['<!DOCTYPE myanimelist><myanimelist></myanimelist>', 'unsafe'],
    ['<!doctype a [<!ENTITY b "c">]><myanimelist>&b;</myanimelist>', 'unsafe'],
    ['{"app":"Other"}', 'not_mal'],
    ['<other></other>', 'not_mal'],
    ['', 'not_mal'],
    ['<myanimelist><manga></manga></myanimelist>', 'manga'],
    ['<myanimelist><anime></anime></myanimelist>', 'invalid'],
  ])('refuses %s', (xml, code) => {
    expect(() => parseMalExport(xml, LATEST)).toThrow(expect.objectContaining({ code }));
  });
});
