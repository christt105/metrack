import { isAvatarImageUrl, isLinkedImageUrl } from '@metrack/domain';
import type { FetchFn } from '../http/FetchFn.js';
import { readBodyWithLimit } from '../images/readBodyWithLimit.js';

const LOCAL_ART = /^\/u\/[a-z\d_-]+\/images\/[0-9a-f]{64}\?w=\d+$/;
const MAX_ART_BYTES = 8 * 1024 * 1024;

export function isLocalPreviewArtwork(src: string): boolean {
  return LOCAL_ART.test(src);
}

export async function fetchPreviewArtwork(
  src: string,
  origin: string | null,
  fetchFn: FetchFn = fetch,
): Promise<Uint8Array | null> {
  const local = isLocalPreviewArtwork(src);
  if (local && origin === null) return null;
  let url: URL;
  try {
    url = local ? new URL(src, origin!) : new URL(src);
  } catch {
    return null;
  }
  if (
    !local &&
    (url.username ||
      url.password ||
      url.port ||
      (!isLinkedImageUrl(url.href) &&
        !isAvatarImageUrl(url.href) &&
        url.origin !== 'https://covers.openlibrary.org'))
  )
    return null;
  const response = await fetchFn(url, {
    redirect: 'error',
    headers: { 'User-Agent': 'metrack-link-previews/1 (+https://github.com/christt105/metrack)' },
    signal: AbortSignal.timeout(10_000),
  });
  const type = response.headers.get('content-type') ?? '';
  if (
    !response.ok ||
    !/^image\/(?:png|jpeg|webp|gif|avif)\b/i.test(type) ||
    Number(response.headers.get('content-length')) > MAX_ART_BYTES
  ) {
    await response.body?.cancel();
    return null;
  }
  return readBodyWithLimit(response, MAX_ART_BYTES);
}
