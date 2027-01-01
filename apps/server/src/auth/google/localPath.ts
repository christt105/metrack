const ORIGIN = 'https://metrack.invalid';

/** `path` as a path of this site, or null when a browser would read it as anything else. */
export function localPath(path: string): string | null {
  if (!path.startsWith('/')) return null;
  const url = new URL(path, ORIGIN);
  return url.origin === ORIGIN ? `${url.pathname}${url.search}${url.hash}` : null;
}
