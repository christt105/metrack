/** Routes that are meant to be reachable across users, with the reason each is not checked for isolation. */
export const ISOLATION_ALLOWLIST: Readonly<Record<string, string>> = {
  'GET /api/health': 'public liveness report with no user data',
  'GET /api/auth/me': 'answers the caller their own user',
  'POST /api/auth/logout': 'public, only ends the session cookie that is sent',
  'POST /api/auth/token-login': 'public, the token in the body is the credential',
  'GET /api/auth/dev-users': 'public development login, only mounted with DEV_LOGIN',
  'POST /api/auth/dev-login': 'public development login, only mounted with DEV_LOGIN',
  'GET /api/invites/:code': 'public invitation preview, the secret code is the credential',
  'POST /api/sync/webhook': 'public Jellyfin webhook, guarded by its own shared secret',
  'GET /api/community/users': 'lists members who chose to show a public page',
  'GET /api/community/users/:handle':
    'shows the recent public activity and progress of a visible member',
  'GET /api/community/feed': 'shows public activity from members the caller follows',
  'PUT /api/community/follows/:id': 'creates the caller’s follow of a visible member',
  'DELETE /api/community/follows/:id': 'removes the caller’s follow of a visible member',
  'GET /api/community/titles/:collection/:id/friends':
    'shows what followed members’ public pages show of a title, and how far they are in it',
  'GET /api/community/users/:handle/:collection/:id':
    'shows one entry of a visible member, as their public page does',
  'POST /api/community/users/:handle/:collection/:id/comments':
    'comments as the caller on an entry others can see',
  'PUT /api/community/users/:handle/:collection/:id/reaction':
    'reacts as the caller to an entry others can see',
  'DELETE /api/community/users/:handle/:collection/:id/reaction':
    'removes the caller’s own reaction',
  'PATCH /api/community/comments/:id': 'only the author edits a comment, others get a 403',
  'DELETE /api/community/comments/:id':
    'only the author or the owner of the entry deletes a comment, others get a 403',
  'GET /api/public/comments/:handle/:collection/:id': 'public page of a user who turned it on',
  'GET /privacy': 'public privacy page with no user data',
  'GET /u/assets/*': 'public static assets of the public pages',
  'GET /u/:handle': 'public page of a user who turned it on',
  'GET /u/:handle/': 'public page of a user who turned it on',
  'GET /u/:handle/stats': 'public page of a user who turned it on',
  'GET /u/:handle/stats/': 'public page of a user who turned it on',
  'GET /u/:handle/collage': 'public page of a user who turned it on',
  'GET /u/:handle/collage/': 'public page of a user who turned it on',
  'GET /u/:handle/about': 'public page of a user who turned it on',
  'GET /u/:handle/about/': 'public page of a user who turned it on',
  'GET /u/:handle/wrapped/:year': 'public page of a user who turned it on',
  'GET /u/:handle/wrapped/:year/': 'public page of a user who turned it on',
  'GET /u/:handle/index.json': 'public page of a user who turned it on',
  'GET /u/:handle/feed.xml': 'public page of a user who turned it on',
  'GET /u/:handle/images/:hash': 'public image of a user who turned the page on',
  'GET /u/:handle/:type/:id': 'public page of a user who turned it on',
  'GET /api/import/series/:tmdbId/episodes':
    'reads the public episode list of TMDB in the ordering the caller follows',
  'GET /api/import/series/:tmdbId/seasons/:season/episodes':
    'reads the public episode list of a TMDB season',
  'GET /api/import/tvmaze/:showId/episodes': 'reads the public episode list of TVmaze',
};
