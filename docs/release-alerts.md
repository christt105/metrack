# Release alerts

Following a series (`follow`) or a movie puts it on the watchlist (the "Following" page, or the button on its page). A worker asks TMDB about every followed title and sends a Web Push notification to the user's devices, with the poster attached and a click that opens the title in the app, once per (movie or season, kind):

- `releases_tomorrow` the day before the release and `releases_today` on the day. These only fire on their exact day, so a late warning is never sent.
- `available_es` when TMDB lists a `flatrate` provider for Spain (`buy` and `rent` are ignored) for a release that happened in the last 14 days (seasons) or 60 days (movies).

The release date of a season is its `air_date`, or the date of `next_episode_to_air` when that is the first episode and the season has no date yet. For a movie it is the earliest Spanish premiere or limited release in `release_dates`, falling back to `release_date`. When TMDB announces a season of a followed series that is not stored, the season is created as `planned`. It is paired with an existing season by its stored TMDB number, then by the date of its first episode, and a season override can give it another number. Seasons that are missing locally but were released long ago are left alone. When the season shows up in Jellyfin under another number, the Jellyfin sync pairs it by date, so nothing is duplicated.

How often a title is asked about depends on how close its release is: every 30 minutes from the day before to the day after, every 3 hours while providers may still be catching up, and twice a day otherwise. The scheduler ticks every 10 minutes and keeps the due times in memory. Nothing is checked or sent before `ALERTS_NOTIFY_FROM_HOUR`, so alerts do not arrive at night. An alert is recorded in `release_alert` only once a push service has accepted it for at least one device, and recorded alerts are listed on the Following page; an alert no push service accepts stays pending and is retried 30 minutes later. Every user with at least one subscribed device gets alerts for what they follow, with their own due times. At home, alerts need `TMDB_API_KEY` and the `VAPID_*` variables below; on the cloud the home connector does the TMDB checks and the Worker only delivers ([connector.md](connector.md#7-release-alerts)).

| Variable                  | Default         | Meaning                                                      |
| ------------------------- | --------------- | ------------------------------------------------------------ |
| `ALERTS_ENABLED`          | `true`          | Run the worker                                               |
| `ALERTS_TIMEZONE`         | `Europe/Madrid` | Time zone that decides what "today" and "tomorrow" mean      |
| `ALERTS_NOTIFY_FROM_HOUR` | `8`             | Local hour (0 to 23) before which nothing is checked or sent |

Limitations:

- TMDB watch providers are JustWatch data, have no date and can lag by hours or days, so `available_es` can arrive later than the real availability.
- There is no free source for "episode X airs in Spain" for weekly broadcast series. Only season premieres are announced, never single episodes, and a season that streams all at once is detected by its provider listing.
- A season that TMDB lists without any date is not created or announced until it gets one. If a release date moves after an alert was sent, the alert is not repeated.
- Created seasons have no cover of their own and show the series cover until a metadata refresh or an image choice sets one.

## Web Push

Alerts reach people as Web Push notifications (RFC 8030, 8291 and 8292), which the browser's own push service (Google, Mozilla or Apple) delivers for free and without an account. metrack signs each request with a VAPID key pair of its own and encrypts the message for each device with WebCrypto, so it needs no dependency and the same code runs at home and in the Worker. Nothing is sent when no user has a device, and a push service answering 404 or 410 for a subscription deletes that device.

Set the keys once per instance:

1. `metrack push keys` prints a new pair as `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY` lines (unpadded base64url, the public key is the 65-byte uncompressed P-256 point), plus a `VAPID_SUBJECT` line to edit.
2. At home, put the three in the environment of the server. On the Worker, set all three with `wrangler secret put` (only the private key is confidential, but secrets, unlike variables, are kept by every `wrangler deploy` and stay out of the repository's configuration; see [worker.md](worker.md)).
3. `VAPID_SUBJECT` is a `mailto:` address or an `https:` URL the push services may use to contact the operator.

| Variable            | Default | Meaning                                                                    |
| ------------------- | ------- | -------------------------------------------------------------------------- |
| `VAPID_PUBLIC_KEY`  | unset   | Public key browsers subscribe with, sent to the web app by `GET /api/push` |
| `VAPID_PRIVATE_KEY` | unset   | Private scalar that signs the requests; a secret, never logged             |
| `VAPID_SUBJECT`     | unset   | `mailto:` or `https:` contact for the push services                        |

Without all three, push is off: `GET /api/push` answers `configured: false`, the subscribe and test routes answer 501 `push_not_configured`, Settings explains it, and alerts are only logged at home. Setting only some of them is an error at start. Do not change the key pair afterwards: every device subscribed with the old public key stops receiving notifications and has to turn them on again.

Every user turns notifications on per device under Settings, Connections, "Release alerts": the button asks the browser for permission only when it is clicked, subscribes the device and registers it (`POST /api/push/subscriptions`). A notification goes to all of a user's devices, at most 10 per user, and each one costs one request to its push service. The panel lists the devices (browser and system, added, last delivered), removes one, and sends a test notification to all of them. Brave on Android needs its "Use Google Services for Push Messaging" setting on; iPhone only receives Web Push for sites added to the home screen. The subscriptions are device secrets: they are not part of the account export.

Every notification uses the app icon and `/badge.png`, a white silhouette of the logo on a transparent background, as its badge: Android draws the badge from its alpha only, so an opaque icon would show as a plain square and the browser falls back to its own.

The operator's own alerts (failed backups, the connector's runs of failures, Cloudflare usage) also go as Web Push, to the owner only and straight from the process that raises them, not through the Worker ([connector.md](connector.md#operator-alerts)). Users no longer have an ntfy topic: the failures of a user's own sync or vault mirror at home reach them as push notifications too, or are only logged when they have no device.

### Titles pending review

When a title is left pending review, its owner gets a notification "Por reseñar: Dune" ("To review: Dune" in English; a season is named "Series, temporada 2"), in the language they chose (Spanish when they follow the browser), with the cover as image when there is one. Tapping it opens `/<collection>/<id>/edit?focus=review`, the edit page with the review field in view and focused, and its "Publicar sin reseña" ("Publish without review") button, shown where the platform supports buttons, makes the service worker send `PATCH /api/<collection>/<id>` with `{ "pendingReview": false }` and the session cookie, the same write as the web app's publish action; when that fails (signed out, offline) it opens the title instead. Each title has its own tag (`review-movie-12`), so a later notification about it replaces the earlier one. When one pass has more than 3 titles for a user, a single notification "N títulos por reseñar" that opens the library goes instead (tag `review-summary`); it reads none of the titles, so its cost does not grow with them (N is the titles the sync moved, or every due reminder of the user, counted in the same query that reads the first ones). With 3 or fewer, each title is read and the ones no longer pending are left out. Users turn these notifications off under Settings, Connections, next to the device list ("Avisar cuando algo quede por reseñar", stored as `user_setting.review_alerts`, on by default).

- Sync: right after a sync is written (`POST /api/connector/users/{id}/sync` on the Worker, or the home sync), for the movies and seasons it moved from not pending to pending in that pass; titles already pending are not notified again. A failed notification is logged and never undoes the sync.
- By hand: a write that marks a title pending in the web app (completing it from the quick actions, or the edit page) stores a reminder in `review_reminder`, due two hours later; clearing the mark, or marking it again, drops or moves it. The Worker's hourly tick sends the due reminders of one user per tick, so a reminder arrives between two and three hours after the mark; the home server checks every 15 minutes. Each reminder is removed before it is sent, so it goes at most once, and nothing is sent for a title that is no longer pending.

### Community notifications

Users with a device are told what happens in the community ([users.md](users.md#community)), in the language they chose. Each turn handles one user, comments and reactions first, and sends at most one notification. Nothing goes out from 23:00 to 9:00 on the clocks of Europe/Madrid, whatever the season; what piles up goes at 9:00. Nothing older than 48 hours is ever told, so turning on a device or a setting does not bring back old news.

- **Activity of the people you follow** ("Novedades de Ana", "Ana vio 2x03 a 2x06 de Severance"): waits until that person has added nothing for 20 minutes, then tells everything since the last notification about them. There are at least 3 hours between two notifications about the same person and 30 minutes between two about anyone. Several people who are due at once share one notification. It names two titles and counts the rest, and opens the entry when there is only one title, or Community otherwise. Episodes are grouped by day, as in the feed, so a second notification on the same day names the whole range of that day. `follow.notified_at` and `user_setting.community_notified_at` keep the times, and the bell next to each person (`follow.notify`) turns them off for that person.
- **Comments and reactions on your entries** ("Ana comentó tu reseña de Dune"): go on the next turn, without waiting. Several pending ones share one notification with how many there are. `comment.notified_at` and `reaction.notified_at` mark what the owner of the entry was told. Your own comments and reactions never notify you.
- **Comments on entries where you already commented**: whoever commented before gets their own notification of each later comment by someone else, with their own mark (`user_setting.thread_notified_at`), so telling the owner does not use it up. Reactions are not told to them.

Only what the public page of its owner shows is told: nothing about a title pending review, a person whose public page is off or an account waiting to be deleted. `communityAlerts` and `commentAlerts` in Settings turn each group off. What a notification covers is claimed before it is sent: the marks are written in one transaction that only one of several overlapping calls wins (`CommunityNewsClaimer`), so a notification can be lost when the sending fails or the process dies in between, but it is never sent twice. The migration that added them (59, D1 `0045_community_push.sql`) marked everything already stored as told.

The home server checks every 10 minutes and sends them itself (`CommunityPushJob`). For the cloud, the home connector takes one turn after another on every release tick and writes, encrypts and sends each notification itself ([connector.md](connector.md#community-notifications)); the Worker only hands over what is due (`CommunityPushDesk`), and its hourly tick sends one notification only while the connector is silent ([worker.md](worker.md#scheduled-tick)). All of them use the same texts (`buildCommunityPush`).

## Movie premiere dates

TMDB has no "year only" date: a movie without a confirmed premiere carries a placeholder in its general `release_date`. The watcher therefore reads the `release_dates` of each followed movie and keeps two dates apart: the official date (the earliest theatrical or limited release, types 2 and 3, in any country) and the Spanish date (the same, in Spain only). A movie with neither is estimated, and its general date is only a placeholder: the web app shows its year with an "(estimated)" marker, and the day-before and same-day alerts never fire on it. Otherwise the Spanish date, else the official one, drives those alerts and the header and Following rows of the web app.

What was last confirmed lives in columns of the shared `movie` catalog row (`official_date`, `spain_date`, the pending sightings with when they were first seen, and the time of the last look). The first look at a movie is recorded silently. After that a new value is confirmed only when a later look sees it again at least 6 hours after it was first seen, because TMDB is edited by its community and every follower runs its own looks (a different value restarts the clock):

| Alert            | When                                            | Message                          |
| ---------------- | ----------------------------------------------- | -------------------------------- |
| `date_announced` | the official date appears on an estimated movie | `Official release date: <date>`  |
| `date_changed`   | a confirmed official date moves                 | `Release date changed to <date>` |
| `date_es`        | the Spanish date appears                        | `Release date in Spain: <date>`  |

These are recorded per user in `release_date_alert`, unique per user, movie, kind and date, so a date that moves again alerts again. A change counts for 7 days after it was confirmed, so a user who follows the movie later is not alerted about an old change, and each one is recorded only after it was delivered. The connector reads and writes them through `POST /api/connector/users/{id}/movie-dates` and `POST /api/connector/users/{id}/release-date-alerts`.

## Cloudflare usage alerts

The home server and the home connector also watch the Cloudflare account usage and alert before a free-plan quota runs out; that is described in [connector.md](connector.md#10-cloudflare-usage-alerts).
