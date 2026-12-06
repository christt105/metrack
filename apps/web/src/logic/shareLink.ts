export type ShareResult = 'shared' | 'copied' | 'failed' | 'cancelled';

/** Shares a link with the Web Share API and falls back to the clipboard; a cancelled share counts as shared nothing and is not an error. */
export async function shareLink(
  url: string,
  title: string,
  nav: Pick<Navigator, 'share' | 'clipboard'> = navigator,
): Promise<ShareResult> {
  if (typeof nav.share === 'function') {
    try {
      await nav.share({ title, url });
      return 'shared';
    } catch (cause) {
      if (cause instanceof DOMException && cause.name === 'AbortError') return 'cancelled';
    }
  }
  try {
    await nav.clipboard.writeText(url);
    return 'copied';
  } catch {
    return 'failed';
  }
}
