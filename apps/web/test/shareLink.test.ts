import { describe, expect, it, vi } from 'vitest';
import { reviewExcerpt } from '../src/logic/reviewExcerpt';
import { shareLink } from '../src/logic/shareLink';
import { wrappedShareUrl } from '../src/logic/wrappedShareUrl';

describe('wrappedShareUrl', () => {
  it('builds the public address of a summary', () => {
    expect(wrappedShareUrl('https://m.example', 'ana', 2026)).toBe(
      'https://m.example/u/ana/wrapped/2026/',
    );
  });
});

describe('shareLink', () => {
  it('uses the Web Share API when there is one', async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    const writeText = vi.fn();
    const result = await shareLink('https://x/', 'T', { share, clipboard: { writeText } } as never);
    expect(result).toBe('shared');
    expect(share).toHaveBeenCalledWith({ title: 'T', url: 'https://x/' });
    expect(writeText).not.toHaveBeenCalled();
  });

  it('treats a dismissed share sheet as nothing happening', async () => {
    const share = vi.fn().mockRejectedValue(new DOMException('no', 'AbortError'));
    const writeText = vi.fn();
    expect(await shareLink('u', 'T', { share, clipboard: { writeText } } as never)).toBe(
      'cancelled',
    );
    expect(writeText).not.toHaveBeenCalled();
  });

  it('falls back to the clipboard', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    expect(await shareLink('u', 'T', { clipboard: { writeText } } as never)).toBe('copied');
    expect(writeText).toHaveBeenCalledWith('u');
  });

  it('reports when nothing worked', async () => {
    const writeText = vi.fn().mockRejectedValue(new Error('denied'));
    expect(await shareLink('u', 'T', { clipboard: { writeText } } as never)).toBe('failed');
  });
});

describe('reviewExcerpt', () => {
  it('keeps short text and strips Markdown marks', () => {
    expect(reviewExcerpt('A **great** [[Other|show]] and [link](http://x)!\n\n![i](/a.png)')).toBe(
      'A great show and link!',
    );
  });

  it('cuts long text at a word', () => {
    const out = reviewExcerpt('word '.repeat(100));
    expect(out.endsWith('…')).toBe(true);
    expect(out.length).toBeLessThanOrEqual(221);
  });
});
