const PREVIEW_AGENTS = [
  'Twitterbot',
  'facebookexternalhit',
  'Facebot',
  'Slackbot',
  'Slackbot-LinkExpanding',
  'TelegramBot',
  'WhatsApp',
  'Discordbot',
  'LinkedInBot',
  'Mastodon',
  'Bluesky',
  'Cardyb',
];

const ROBOTS = [
  ...PREVIEW_AGENTS.map((agent) => `User-agent: ${agent}`),
  'Allow: /u/',
  'Disallow: /api/',
  '',
  'User-agent: *',
  'Disallow: /u/',
  'Disallow: /api/',
  '',
].join('\n');

/**
 * The `robots.txt` that keeps crawlers off the public pages and the API. The link-preview fetchers of chat and
 * social apps may read `/u/` so shared links keep their preview; each of their groups repeats the `/api/` rule
 * because a crawler follows only the most specific group that names it.
 */
export function robotsResponse(): Response {
  return new Response(ROBOTS, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
  });
}
