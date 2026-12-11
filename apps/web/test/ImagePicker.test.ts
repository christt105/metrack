import { fakeApi } from './fakeApi';
import { flushPromises } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';
import type { User } from '@metrack/domain';
import ImagePicker from '../src/components/ImagePicker.vue';
import { Session } from '../src/auth/Session';
import { sessionKey } from '../src/auth/sessionKey';
import { mountWithApi } from './mountWithApi';

function sessionOf(role: User['role']): Session {
  const session = new Session(fakeApi({}));
  session.signedIn({ id: 2, name: 'U', email: null, role });
  return session;
}

const props = { collection: 'movies', id: 7, kind: 'cover' } as const;
const candidates = { candidates: [], failures: [] };

describe('ImagePicker', () => {
  it('offers a trusted user an upload or any address as their own cover', async () => {
    const api = {
      images: {
        imageCandidates: vi.fn().mockResolvedValue(candidates),
        uploadImage: vi.fn().mockResolvedValue({ ref: '/api/images/abc' }),
        chooseImage: vi.fn().mockResolvedValue({ id: 7 }),
      },
    };
    const { wrapper } = await mountWithApi(ImagePicker, api, props, {
      [sessionKey as symbol]: sessionOf('trusted'),
    });
    await flushPromises();
    const file = new File([new Uint8Array([1, 2, 3])], 'shot.png', { type: 'image/png' });
    const input = wrapper.find('[data-test="own-upload"]');
    Object.defineProperty(input.element, 'files', { value: [file] });
    await input.trigger('change');
    await flushPromises();
    expect(api.images.uploadImage).toHaveBeenCalledWith(file);
    expect(api.images.chooseImage).toHaveBeenCalledWith('movies', 7, 'cover', '/api/images/abc');
    expect(wrapper.emitted('chosen')).toHaveLength(1);

    await wrapper.find('[data-test="own-url"]').setValue(' https://pics.test/a.png ');
    await wrapper.find('form').trigger('submit');
    await flushPromises();
    expect(api.images.chooseImage).toHaveBeenLastCalledWith(
      'movies',
      7,
      'cover',
      'https://pics.test/a.png',
    );
  });

  it('shows a normal user only the provider candidates', async () => {
    const api = { images: { imageCandidates: vi.fn().mockResolvedValue(candidates) } };
    const { wrapper } = await mountWithApi(ImagePicker, api, props, {
      [sessionKey as symbol]: sessionOf('normal'),
    });
    await flushPromises();
    expect(wrapper.find('[data-test="own-upload"]').exists()).toBe(false);
    expect(wrapper.find('[data-test="own-url"]').exists()).toBe(false);
  });

  it('shows each provider in its own section with its count and failure', async () => {
    const candidate = (provider: string, n: number, language: string | null) => ({
      provider,
      url: `https://img.test/${provider}${n}.jpg`,
      thumbUrl: `https://img.test/${provider}${n}_t.jpg`,
      width: 680,
      height: 1000,
      score: null,
      language,
    });
    const api = {
      images: {
        imageCandidates: vi.fn().mockResolvedValue({
          candidates: [
            candidate('tvdb', 1, 'en'),
            candidate('tmdb', 1, 'en'),
            candidate('tmdb', 2, null),
            candidate('tmdb', 3, 'ja'),
          ],
          failures: [{ provider: 'steamgriddb', error: 'down' }],
        }),
      },
    };
    const { wrapper } = await mountWithApi(ImagePicker, api, props, {
      [sessionKey as symbol]: sessionOf('normal'),
    });
    await flushPromises();
    const sections = wrapper.findAll('section.provider');
    expect(sections.map((section) => section.attributes('data-test'))).toEqual([
      'provider-tmdb',
      'provider-tvdb',
      'provider-steamgriddb',
    ]);
    expect(sections[0]!.get('h3').text()).toContain('TMDB');
    expect(sections[0]!.get('[data-test="provider-count"]').text()).toBe('2');
    expect(sections[1]!.get('h3').text()).toContain('TheTVDB');
    expect(sections[2]!.get('.notice').text()).toBe('SteamGridDB: down');
    expect(wrapper.findAll('.notice')).toHaveLength(1);

    await wrapper.get('[data-test="language-all"]').trigger('click');
    expect(wrapper.get('[data-test="provider-tmdb"] [data-test="provider-count"]').text()).toBe(
      '3',
    );
  });

  it('labels the base game sections of a DLC apart from its own', async () => {
    const candidate = (provider: string, n: number, baseGame?: boolean) => ({
      provider,
      url: `https://img.test/${provider}${n}.jpg`,
      thumbUrl: `https://img.test/${provider}${n}_t.jpg`,
      width: 600,
      height: 900,
      score: null,
      language: null,
      ...(baseGame ? { baseGame } : {}),
    });
    const api = {
      images: {
        imageCandidates: vi.fn().mockResolvedValue({
          candidates: [
            candidate('igdb', 1),
            candidate('steam', 2, true),
            candidate('igdb', 3, true),
          ],
          failures: [],
        }),
      },
    };
    const { wrapper } = await mountWithApi(
      ImagePicker,
      api,
      { collection: 'games', id: 7, kind: 'cover' },
      { [sessionKey as symbol]: sessionOf('normal') },
    );
    await flushPromises();
    const sections = wrapper.findAll('section.provider');
    expect(sections.map((section) => section.attributes('data-test'))).toEqual([
      'provider-igdb',
      'provider-steam-base',
      'provider-igdb-base',
    ]);
    expect(sections[0]!.get('h3').text()).toContain('IGDB');
    expect(sections[1]!.get('h3').text()).toContain('Steam · base game');
    expect(sections[2]!.get('h3').text()).toContain('IGDB · base game');
  });

  it('labels Hardcover candidates as Hardcover', async () => {
    const api = {
      images: {
        imageCandidates: vi.fn().mockResolvedValue({
          candidates: [
            {
              provider: 'hardcover',
              url: 'https://assets.hardcover.app/editions/1/a.jpg',
              thumbUrl: 'https://assets.hardcover.app/editions/1/a.jpg',
              width: 1357,
              height: 2066,
              score: null,
              language: 'es',
            },
          ],
          failures: [],
        }),
      },
    };
    const { wrapper } = await mountWithApi(ImagePicker, api, props, {
      [sessionKey as symbol]: sessionOf('normal'),
    });
    await flushPromises();
    expect(wrapper.get('[data-test="provider-hardcover"] h3').text()).toContain('Hardcover');
  });

  it('falls back to every language when the default filter leaves nothing', async () => {
    const api = {
      images: {
        imageCandidates: vi.fn().mockResolvedValue({
          candidates: [
            {
              provider: 'tmdb',
              url: 'https://img.test/a.jpg',
              thumbUrl: 'https://img.test/a_t.jpg',
              width: null,
              height: null,
              score: null,
              language: 'ja',
            },
          ],
          failures: [],
        }),
      },
    };
    const { wrapper } = await mountWithApi(ImagePicker, api, props, {
      [sessionKey as symbol]: sessionOf('normal'),
    });
    await flushPromises();
    expect(wrapper.findAll('.candidate')).toHaveLength(1);
    expect(wrapper.get('[data-test="language-all"]').attributes('aria-pressed')).toBe('true');
  });
});
