import { describe, expect, it } from 'vitest';
import { siteAsset } from '../src/index.js';

const css = String(siteAsset('site.css')!.body);

describe('the public stylesheet', () => {
  it.each(['.site-brand-avatar', '.profile-avatar', '.comment-avatar'])(
    'frames a portrait avatar towards the top: %s',
    (selector) => {
      const start = css.indexOf(`${selector} {`);
      expect(start).toBeGreaterThanOrEqual(0);
      expect(css.slice(start, css.indexOf('}', start))).toContain('object-position: top;');
    },
  );
});
