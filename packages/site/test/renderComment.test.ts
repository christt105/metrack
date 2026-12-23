import { describe, expect, it } from 'vitest';
import { renderComment } from '../src/index.js';

const REL = 'rel="nofollow ugc noopener noreferrer"';

describe('renderComment', () => {
  it('renders the same syntax as a review', () => {
    expect(renderComment('**a** *b* ~~c~~ `d`\n\n- x\n- y\n\n1. z\n\n> q')).toBe(
      '<p><strong>a</strong> <em>b</em> <del>c</del> <code>d</code></p>\n<ul><li>x</li><li>y</li></ul>\n<ol><li>z</li></ol>\n<blockquote><p>q</p></blockquote>',
    );
    expect(renderComment('```\n<b>\n  x\n```')).toBe('<pre><code>&lt;b&gt;\n  x</code></pre>');
  });

  it('keeps single line breaks, also inside a quote', () => {
    expect(renderComment('a\nb 🍿\n\nc')).toBe('<p>a<br>b 🍿</p>\n<p>c</p>');
    expect(renderComment('> a\n> b')).toBe('<blockquote><p>a<br>b</p></blockquote>');
  });

  it('shows headings as bold text', () => {
    expect(renderComment('# Hola\n###### Adiós')).toBe(
      '<p><strong>Hola</strong></p>\n<p><strong>Adiós</strong></p>',
    );
  });

  it('leaves images and wikilinks as text', () => {
    expect(renderComment('![a & b](https://evil.test/x.png) ![](https://evil.test/y.png)')).toBe(
      '<p>a &amp; b </p>',
    );
    expect(renderComment(`![x](/api/images/${'a'.repeat(64)})`)).toBe('<p>x</p>');
    expect(renderComment('[[Dune]] y [[Otra|<esa>]]')).toBe('<p>Dune y &lt;esa&gt;</p>');
  });

  it('links only to web and mail addresses', () => {
    expect(renderComment('[a](https://a.test/?x=1&y=2) [b](mailto:b@b.test)')).toBe(
      `<p><a href="https://a.test/?x=1&amp;y=2" ${REL}>a</a> <a href="mailto:b@b.test" ${REL}>b</a></p>`,
    );
    for (const target of [
      'javascript:alert(1)',
      'JaVaScRiPt:alert(1)',
      'data:text/html,x',
      '//evil.test',
      '/u/ana/',
    ]) {
      expect(renderComment(`[a](${target})`)).not.toContain('<a');
    }
  });

  it('links bare addresses without the punctuation around them', () => {
    const link = (url: string) => `<a href="${url}" ${REL}>${url}</a>`;
    expect(renderComment('Mira https://a.test/x_y_z.')).toBe(
      `<p>Mira ${link('https://a.test/x_y_z')}.</p>`,
    );
    expect(renderComment('(https://a.test/b_(c)) **https://a.test**')).toBe(
      `<p>(${link('https://a.test/b_(c)')}) <strong>${link('https://a.test')}</strong></p>`,
    );
    expect(renderComment('[https://a.test](https://b.test)')).toBe(
      `<p><a href="https://b.test" ${REL}>https://a.test</a></p>`,
    );
    expect(renderComment('https://.')).toBe('<p>https://.</p>');
    expect(renderComment('`https://a.test`')).toBe('<p><code>https://a.test</code></p>');
  });

  it.each([
    '<script>alert(1)</script>',
    '<img src=x onerror="alert(1)">',
    '[a](https://a.test/"onmouseover="alert(1))',
    'https://a.test/"onmouseover="alert(1)',
    '![" onerror="alert(1)](https://a.test/x.png)',
    '[[x|<svg onload=alert(1)>]]',
    '`<b>` <b onclick="x">y</b>',
    '# <iframe src="https://a.test"></iframe>',
    '\uE0000\uE000<script>',
    '[<img src=x onerror=alert(1)>](https://a.test)',
  ])('never lets raw HTML through: %s', (body) => {
    const html = renderComment(body);
    const allowed =
      /<\/?(?:p|strong|em|del|code)>|<a href="[^"<>]*" rel="nofollow ugc noopener noreferrer">|<\/a>/g;
    expect(html.replace(allowed, '')).not.toMatch(/[<>"]/);
  });

  it('nests quotes at most three deep', () => {
    expect(renderComment('>'.repeat(2000) + 'a').match(/<blockquote>/g)).toHaveLength(3);
  });

  it.each([
    ['closing parentheses after an address', 'https://a', ')'],
    ['punctuation after an address', 'https://a', '.'],
    ['open links', '', '['],
    ['open images', '', '!['],
    ['open wikilinks', '', '[['],
    ['open wikilinks in lines', '', '[[\n'],
    ['open link targets', '', '[a]('],
    ['open image targets', '', '![a]('],
    ['open quotes', '', '>'],
    ['emphasis', '', '*a'],
    ['underscores', '', '_a '],
    ['strikethrough', '', '~~a'],
    ['code', '', '`a'],
    ['spaces of a list item', '-', ' ', 'a\u2028x'],
  ])('renders in linear time: %s', (_name, start, mark, end = '') => {
    const body = `${start}${mark.repeat(100_000 / mark.length)}${end}`;
    const started = performance.now();
    renderComment(body);
    expect(performance.now() - started).toBeLessThan(3000);
  });
});
