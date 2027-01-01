const ORIGIN = 'https://metrack.invalid';
const ONE_LEADING_SLASH = /^\/(?![/\\])/;

/** `path` as a path of this site, or null when a browser would read it, before or after normalizing, as anything else. */
export function localPath(path: string): string | null {
  if (!ONE_LEADING_SLASH.test(path) || !URL.canParse(path, ORIGIN)) return null;
  const url = new URL(path, ORIGIN);
  const local = `${url.pathname}${url.search}${url.hash}`;
  return url.origin === ORIGIN && ONE_LEADING_SLASH.test(local) ? local : null;
}
