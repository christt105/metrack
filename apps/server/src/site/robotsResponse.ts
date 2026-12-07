const ROBOTS = 'User-agent: *\nDisallow: /u/\nDisallow: /api/\n';

/** The `robots.txt` that keeps crawlers off the public pages and the API. */
export function robotsResponse(): Response {
  return new Response(ROBOTS, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
  });
}
