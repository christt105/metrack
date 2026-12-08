import { Window, type HTMLElement } from 'happy-dom';
import { afterEach, describe, expect, it } from 'vitest';
import { SITE_JS } from '../src/assets/SITE_JS.js';
import { buildLibrary, englishMessages, renderWrapped } from '../src/index.js';
import type { WrappedImageData } from '../src/wrapped/WrappedImageData.js';
import { input, movie } from './support.js';
import { HASH_COVER, fullSummary } from './wrappedFixture.js';

const library = buildLibrary(
  input({
    profile: { avatar: null, intro: 'Ana', description: null, about: null, giscus: null },
    movies: [1, 2].map((id) =>
      movie({
        id,
        status: 'completed',
        finishedAt: '2026-03-05',
        cover: `/api/images/${HASH_COVER}`,
      }),
    ),
  }),
  englishMessages,
);

function pageData(html: string): WrappedImageData {
  const json = /<script type="application\/json" id="site-data">(.*?)<\/script>/s.exec(html)![1]!;
  return JSON.parse(json) as WrappedImageData;
}

let browser: Window | null = null;
afterEach(async () => {
  await browser?.happyDOM.close();
  browser = null;
});

describe('the image of the public summary', () => {
  it('renders its controls hidden on the closing card, for the script to reveal', () => {
    const html = renderWrapped(library, fullSummary(), 'https://m.example');
    const controls =
      /<div class="wc-image" id="wrapped-image" hidden>.*?<\/div><button[^>]*>Share as image<\/button>/s.exec(
        html,
      );
    expect(controls).not.toBeNull();
    expect(html).toContain('role="group" aria-label="Image format"');
    expect(html).toContain('data-format="story" aria-pressed="true">Story</button>');
    expect(html).toContain('data-format="post" aria-pressed="false">Post</button>');
  });

  it('gives the script the content of the image and the texts of its controls', () => {
    const { wrappedImage } = pageData(renderWrapped(library, fullSummary(), 'https://m.example'));
    expect(wrappedImage.content).toMatchObject({
      title: "Ana's 2026",
      address: 'm.example/u/ana',
      fileName: 'metrack-wrapped-2026',
    });
    expect(wrappedImage.content.covers[0]).toBe(`/u/ana/images/${HASH_COVER}?w=342`);
    expect(wrappedImage.labels.working).toBe('Drawing the image…');
    expect(pageData(renderWrapped(library, fullSummary())).wrappedImage.content.address).toBeNull();
  });

  it('shows the controls once the script runs and switches the format', () => {
    browser = new Window({
      url: 'https://m.example/u/ana/wrapped/2026/',
      settings: { enableJavaScriptEvaluation: true },
    });
    const html = renderWrapped(library, fullSummary(), 'https://m.example');
    browser.document.write(html);
    browser.eval(SITE_JS);
    const root = browser.document.getElementById('wrapped-image')!;
    expect(root.hasAttribute('hidden')).toBe(false);
    const post = root.querySelector('[data-format="post"]') as HTMLElement;
    post.click();
    expect(post.getAttribute('aria-pressed')).toBe('true');
    expect(root.querySelector('[data-format="story"]')!.getAttribute('aria-pressed')).toBe('false');
  });
});
