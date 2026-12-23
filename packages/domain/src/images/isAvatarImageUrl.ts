const AVATAR_IMAGE_HOSTS = ['artworks.thetvdb.com', 'images.igdb.com', 'cdn2.steamgriddb.com'];

/** Whether an address is an https image on the image host of a provider that offers avatars. */
export function isAvatarImageUrl(url: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  return (
    parsed.protocol === 'https:' &&
    parsed.username === '' &&
    parsed.password === '' &&
    parsed.port === '' &&
    AVATAR_IMAGE_HOSTS.includes(parsed.hostname)
  );
}
