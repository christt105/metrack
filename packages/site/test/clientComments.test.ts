import type { PublicComments } from '@metrack/domain';
import { Window } from 'happy-dom';
import { afterEach, describe, expect, it } from 'vitest';
import { SITE_JS } from '../src/assets/SITE_JS.js';
import { buildLibrary, renderComment, renderDetail } from '../src/index.js';
import { input, movie } from './support.js';

const page = renderDetail(
  buildLibrary(input({ movies: [movie({ id: 1, title: 'Dune' })] })),
  'movie',
  1,
) as string;

let browser: Window;
afterEach(async () => browser.happyDOM.close());

async function open(answer: () => Response): Promise<string[]> {
  const asked: string[] = [];
  browser = new Window({
    url: 'https://example.test/u/ana/movie/1',
    settings: { enableJavaScriptEvaluation: true },
  });
  browser.document.documentElement.lang = 'es';
  browser.document.body.innerHTML = /<section class="comments.*?<\/section>/s.exec(page)![0];
  Object.assign(browser, {
    fetch: async (url: string) => {
      asked.push(url);
      return answer();
    },
  });
  browser.eval(SITE_JS);
  await new Promise((done) => setTimeout(done, 20));
  return asked;
}

const json = (data: PublicComments) => () => Response.json(data);
const find = (selector: string) => browser.document.querySelector(selector)!;

describe('the comments of an item page', () => {
  it('show their formatting and never raw HTML, whatever they contain', async () => {
    const body = '<img src=x onerror="alert(1)">\nsegunda **línea**';
    const asked = await open(
      json({
        comments: [
          {
            author: { name: '<b>Luis</b>', handle: null, avatar: null },
            html: renderComment(body),
            day: '2026-12-21',
            edited: true,
          },
        ],
        reactions: { heart: 2 },
      }),
    );
    expect(asked).toEqual(['/api/public/comments/ana/movie/1']);
    expect(find('.comment-body').textContent).toBe('<img src=x onerror="alert(1)">segunda línea');
    expect(find('.comment-body strong').textContent).toBe('línea');
    expect(find('.comment-body br')).not.toBeNull();
    expect(find('.comment-author').textContent).toBe('<b>Luis</b>');
    expect(browser.document.querySelectorAll('.comment img')).toHaveLength(1);
    expect(browser.document.querySelector('.comment b')).toBeNull();
    expect(find('.comment time').textContent).toContain('2026');
    expect(browser.document.querySelector('.comment-edited')).not.toBeNull();
    expect(find('.reactions').hasAttribute('hidden')).toBe(false);
    expect(find('[data-reaction="heart"] .reaction-count').textContent).toBe('2');
    expect(find('[data-reaction="heart"]').hasAttribute('hidden')).toBe(false);
    expect(find('[data-reaction="sad"]').hasAttribute('hidden')).toBe(true);
  });

  it('leave only the link to the app when there are none or they cannot be read', async () => {
    for (const answer of [
      json({ comments: [], reactions: {} }),
      () => new Response('', { status: 500 }),
    ]) {
      await open(answer);
      expect(find('.comments').hasAttribute('hidden')).toBe(false);
      expect(find('.comment-list').hasAttribute('hidden')).toBe(true);
      expect(find('.reactions').hasAttribute('hidden')).toBe(true);
      expect(find('.comments a').getAttribute('href')).toBe('/people/ana/movies/1');
    }
  });

  it('go away when others may not comment on the entry', async () => {
    await open(() => new Response('', { status: 404 }));
    expect(find('.comments').hasAttribute('hidden')).toBe(true);
  });
});
