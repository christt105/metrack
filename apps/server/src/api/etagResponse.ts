import { matchesEtag } from '../site/matchesEtag.js';

/**
 * A JSON answer with an ETag of its content, or an empty 304 when the client already has it. With `build`, the
 * answer is what it returns and the ETag is of `data`, which must hold everything the answer depends on; a 304
 * does not call it.
 */
export async function etagResponse(
  data: unknown,
  requestHeaders: Headers,
  extraHeaders: Readonly<Record<string, string>> = {},
  build?: () => unknown,
): Promise<Response> {
  const source = JSON.stringify(data);
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(source));
  const tag = `"${Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')}"`;
  const headers = {
    ...extraHeaders,
    ETag: `W/${tag}`,
    'Content-Type': 'application/json',
  };
  return matchesEtag(requestHeaders.get('if-none-match'), tag)
    ? new Response(null, { status: 304, headers })
    : new Response(build ? JSON.stringify(build()) : source, { headers });
}
