import { describe, expect, it } from 'vitest';
import type { ImageCandidate, ImageCandidateList } from '@metrack/domain';
import { buildImageSections } from '../src/logic/buildImageSections';
import { defaultLanguageFilter } from '../src/logic/defaultLanguageFilter';
import { filterCandidatesByLanguage } from '../src/logic/filterCandidatesByLanguage';
import { groupCandidatesByProvider } from '../src/logic/groupCandidatesByProvider';
import { languageChipKeys } from '../src/logic/languageChipKeys';
import { languageName } from '../src/logic/languageName';
import { NO_LANGUAGE } from '../src/logic/noLanguage';
import { toggleLanguage } from '../src/logic/toggleLanguage';

function candidate(provider: string, language: string | null, n = 1): ImageCandidate {
  return {
    provider,
    url: `https://img.test/${provider}${n}${language ?? ''}`,
    thumbUrl: '',
    width: null,
    height: null,
    score: null,
    language,
  };
}

describe('groupCandidatesByProvider', () => {
  it('orders known providers first and unknown ones last by name', () => {
    const groups = groupCandidatesByProvider([
      candidate('zeta', null),
      candidate('openlibrary', null),
      candidate('metrack', null),
      candidate('alpha', null),
      candidate('tvdb', null),
      candidate('steamgriddb', null),
      candidate('steam', null),
      candidate('tmdb', null, 1),
      candidate('tmdb', null, 2),
    ]);
    expect(groups.map((group) => group.provider)).toEqual([
      'tmdb',
      'tvdb',
      'steam',
      'steamgriddb',
      'openlibrary',
      'metrack',
      'alpha',
      'zeta',
    ]);
    expect(groups[0]!.candidates).toHaveLength(2);
  });
});

describe('filterCandidatesByLanguage', () => {
  const all = [candidate('tmdb', 'es'), candidate('tmdb', 'EN'), candidate('tmdb', null)];

  it('keeps everything for all', () => {
    expect(filterCandidatesByLanguage(all, 'all')).toHaveLength(3);
  });

  it('matches languages and the missing language', () => {
    expect(filterCandidatesByLanguage(all, ['en'])).toHaveLength(1);
    expect(filterCandidatesByLanguage(all, [NO_LANGUAGE])).toHaveLength(1);
    expect(filterCandidatesByLanguage(all, ['es', NO_LANGUAGE])).toHaveLength(2);
  });
});

describe('defaultLanguageFilter', () => {
  it('prefers the user language plus no language', () => {
    expect(defaultLanguageFilter([candidate('tmdb', 'es')], 'es')).toEqual(['es', NO_LANGUAGE]);
    expect(defaultLanguageFilter([candidate('tmdb', null)], 'es')).toEqual(['es', NO_LANGUAGE]);
  });

  it('falls back to all when nothing matches', () => {
    expect(defaultLanguageFilter([candidate('tmdb', 'ja')], 'es')).toBe('all');
    expect(defaultLanguageFilter([], 'es')).toBe('all');
  });
});

describe('toggleLanguage', () => {
  it('adds, removes and returns to all when empty', () => {
    expect(toggleLanguage('all', 'en')).toEqual(['en']);
    expect(toggleLanguage(['en'], 'es')).toEqual(['en', 'es']);
    expect(toggleLanguage(['en', 'es'], 'en')).toEqual(['es']);
    expect(toggleLanguage(['es'], 'es')).toBe('all');
  });
});

describe('languageChipKeys', () => {
  it('lists the user language, English and none without repeats', () => {
    expect(languageChipKeys('es')).toEqual(['es', 'en', NO_LANGUAGE]);
    expect(languageChipKeys('en')).toEqual(['en', NO_LANGUAGE]);
  });
});

describe('languageName', () => {
  it('uses the dictionary, then the platform, then the code', () => {
    expect(languageName('ES', { es: 'castellano' }, 'es')).toBe('castellano');
    expect(languageName('ja', {}, 'en')).toBe('Japanese');
    expect(languageName('not a code!', {}, 'en')).toBe('not a code!');
  });
});

describe('buildImageSections', () => {
  const list: ImageCandidateList = {
    candidates: [candidate('tvdb', 'es'), candidate('tmdb', 'ja'), candidate('tmdb', 'es')],
    failures: [{ provider: 'steamgriddb', error: 'down' }],
  };

  it('applies the filter to every section and keeps failures', () => {
    const sections = buildImageSections(list, ['es']);
    expect(sections.map((s) => [s.provider, s.candidates.length, s.failure])).toEqual([
      ['tmdb', 1, null],
      ['tvdb', 1, null],
      ['steamgriddb', 0, 'down'],
    ]);
  });

  it('puts the base game images of a DLC in their own sections after the rest', () => {
    const base = (provider: string, n: number) => ({
      ...candidate(provider, null, n),
      baseGame: true,
    });
    const sections = buildImageSections(
      {
        candidates: [base('steam', 3), candidate('igdb', null), base('igdb', 2), base('igdb', 4)],
        failures: [{ provider: 'steamgriddb', error: 'down' }],
      },
      'all',
    );
    expect(sections.map((s) => [s.provider, s.baseGame, s.candidates.length, s.failure])).toEqual([
      ['steamgriddb', false, 0, 'down'],
      ['igdb', false, 1, null],
      ['steam', true, 1, null],
      ['igdb', true, 2, null],
    ]);
  });

  it('has no section for a provider with nothing and no failure', () => {
    expect(buildImageSections({ candidates: [], failures: [] }, 'all')).toEqual([]);
  });
});
