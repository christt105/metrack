import { describe, expect, it } from 'vitest';
import AboutPanel from '../src/components/AboutPanel.vue';
import { Locale } from '../src/i18n/Locale';
import { localeKey } from '../src/i18n/localeKey';
import { mountWithApi } from './mountWithApi';

describe('AboutPanel', () => {
  it('shows the version, the repository, the Ko-fi link, the TMDB notice with its logo and the other providers', async () => {
    const { wrapper } = await mountWithApi(AboutPanel, {}, { version: '1.2.3' });
    expect(wrapper.get('[data-test="about-version"]').text()).toBe('1.2.3');
    expect(wrapper.find('a[href="https://github.com/christt105/metrack"]').exists()).toBe(true);
    expect(wrapper.get('[data-test="about-support"]').attributes('href')).toBe(
      'https://ko-fi.com/christt105',
    );
    expect(wrapper.get('[data-test="tmdb-notice"]').text()).toBe(
      'This application uses TMDB and the TMDB APIs but is not endorsed, certified, or otherwise approved by TMDB.',
    );
    const logo = wrapper.get('[data-test="tmdb-logo"]');
    expect(logo.attributes('alt')).toBe('TMDB');
    expect(logo.element.closest('a')?.getAttribute('href')).toBe('https://www.themoviedb.org');
    const tvdb = wrapper.get('[data-test="tvdb-notice"]');
    expect(tvdb.text()).toBe(
      'Metadata provided by TheTVDB. Please consider adding missing information or subscribing.',
    );
    expect(tvdb.find('a[href="https://thetvdb.com"]').text()).toBe('TheTVDB');
    expect(tvdb.find('a[href="https://thetvdb.com/subscribe"]').exists()).toBe(true);
    const credits = wrapper.get('[data-test="credits"]');
    expect(credits.text()).toContain('Data and images from');
    for (const host of [
      'igdb.com',
      'openlibrary.org',
      'hardcover.app',
      'steampowered.com',
      'steamgriddb.com',
      'tvmaze.com',
    ]) {
      expect(credits.find(`a[href*="${host}"]`).exists()).toBe(true);
    }
  });

  it('keeps the TMDB notice in English in Spanish', async () => {
    const { wrapper } = await mountWithApi(
      AboutPanel,
      {},
      { version: null },
      { [localeKey as symbol]: new Locale(['es-ES']) },
    );
    expect(wrapper.text()).toContain('Acerca de metrack');
    expect(wrapper.get('[data-test="credits"]').text()).toContain('Datos e imágenes de');
    expect(wrapper.get('[data-test="tmdb-notice"]').text()).toContain('This application uses TMDB');
  });
});
