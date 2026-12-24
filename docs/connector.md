# Home connector

The Cloudflare Worker cannot reach Jellyfin or Jellystat, which live on the home network. The connector is the same image as the home server, started in another mode (`connector`), with no metrack database of its own. It reads Jellyfin and Jellystat, reads each user's state from the cloud, computes the sync plan at home with the same planner the server uses, and sends only the changes. The cloud checks that every id in the plan belongs to the user, reading only the titles the plan names, writes it and fetches provider metadata for the titles it created. The sync rules (what counts as watched, how seasons are paired) are those described in [jellyfin-sync.md](jellyfin-sync.md). Episodes are synced one by one and by episode: the state the connector reads carries the user's watched episodes of each series (`watches`, one extra row per series that has them) and the plan carries, for each series whose watches change, the full merged list (`watches` of the series, keyed by TMDB episode id, or `s<season>e<episode>` without one, one viewing per day watched) and, for each season, its status, dates, `watchedEpisodes` and its rewatches when they change. The plan's list already holds the stored viewings, so the cloud replaces the viewings of the episodes the plan carries and keeps the others, and episodes marked by hand survive; the only viewing a plan drops is an unknown-date first viewing that a dated one replaces. Before planning, the connector asks TMDB (`TMDB_API_KEY`) for the TMDB id of each watched episode's TheTVDB id and for the series' ordering (the stored episode group, or the regular seasons), and the plan then records the viewings in the seasons of that ordering. The answers to `/find` are kept in `tvdb-episode-ids.json` in the connector's data directory. Each watched episode is matched by the TMDB id Jellyfin gives it (when the ordering has it, with no `/find` request), then by its TheTVDB id, then by a unique air date, and last by position when the counts agree exactly. Episodes it cannot match and episodes without a number are not recorded and appear as the `episode_unmatched` and `episode_without_number` warnings. The unmatched episodes and the ones TMDB places in another series are also sent as the series' `unmatched` list (season, number, name, code and the other TMDB series), which the cloud stores per user and series, replaces on each sync of the series and shows as a banner on the series and season pages; a plan without `unmatched`, such as one from v0.21.0, leaves the stored list as it is. This needs the release after v0.20.0; a v0.20.0 connector keeps working, it just sends no episodes and no `watchedEpisodes`, and the cloud then only keeps the season's `watched_count` right when it completes a season.

The connector also works against a home server (`METRACK_URL=http://metrack:8097`), which is how to try it without a Worker.

## 1. Create the token

Open the web app of the metrack the connector syncs into, sign in as the owner (user 1), go to Settings, Access tokens, pick the scope "Home connector" and create it. Copy the secret, it is shown once. A `connector` token acts on every user who has a Jellyfin account in their settings (the owner sets it under Settings, Users, or with `metrack users set <id> --jellyfin-user <name>`), and works only on `/api/connector/*`: on any other route it answers 403, so it cannot read or edit anyone's library, settings or tokens.

Someone who runs their own Jellyfin can instead create a personal token with the scope "Read and write" and run their own connector with it: it syncs only their own account, which the owner must have set as their Jellyfin account.

## 2. Compose service

```yaml
services:
  metrack-connector:
    image: ghcr.io/christt105/metrack:${METRACK_TAG}
    command: connector
    container_name: metrack-connector
    restart: unless-stopped
    ports:
      - '8099:8097'
    environment:
      METRACK_URL: https://metrack.example.workers.dev
      METRACK_CONNECTOR_TOKEN: ${METRACK_CONNECTOR_TOKEN}
      JELLYFIN_URL: http://192.168.1.15:8096
      JELLYFIN_TOKEN: ${JELLYFIN_TOKEN}
      JELLYSTAT_DB_HOST: jellystat-db
      JELLYSTAT_DB_PASSWORD: ${JELLYSTAT_DB_PASSWORD}
      SYNC_WEBHOOK_SECRET: ${SYNC_WEBHOOK_SECRET}
      TZ: Europe/Madrid
      # Optional daily copy of the cloud data, section 8:
      # CLOUD_BACKUP_DIR: /cloud-backup
      # CLOUD_BACKUP_D1_DATABASE_ID: ${CLOUD_BACKUP_D1_DATABASE_ID}
      # CLOUD_BACKUP_D1_TOKEN: ${CLOUD_BACKUP_D1_TOKEN}
      # CLOUD_BACKUP_R2_BUCKET: metrack-images
      # CLOUD_BACKUP_R2_ACCESS_KEY_ID: ${CLOUD_BACKUP_R2_ACCESS_KEY_ID}
      # CLOUD_BACKUP_R2_SECRET_ACCESS_KEY: ${CLOUD_BACKUP_R2_SECRET_ACCESS_KEY}
      # Optional Cloudflare usage alerts, section 10 (also needs the VAPID_* settings, section 7):
      # CLOUDFLARE_ACCOUNT_ID: ${CLOUDFLARE_ACCOUNT_ID}
      # CLOUDFLARE_USAGE_TOKEN: ${CLOUDFLARE_USAGE_TOKEN}
      # Optional daily deletion of orphan images in the cloud, section 9 (needs an R2 key that may delete):
      # CLOUD_IMAGE_CLEANUP: 'true'
      # Optional daily generation of image variants in the cloud, section 11 (needs an R2 key that may write):
      # CLOUD_IMAGE_VARIANTS: 'true'
    volumes:
      - ./connector-data:/data
      # - /path/to/backups/metrack-cloud:/cloud-backup
    networks:
      - default
      - jellystat

networks:
  jellystat:
    external: true
    name: jellystat_default
```

The service joins the Jellystat network to reach its Postgres by container name. Jellyfin runs in host network, so the webhook cannot reach the container by name: publish a port on the host (`8099` above) and point the Jellyfin plugin at `http://<host address>:8099/webhook`. With `command: connector` the image's entrypoint starts `metrack connector`, which serves `POST /webhook` and `GET /api/health` on `PORT` (8097) and syncs on its own.

## 3. Environment variables

| Variable                                                                                   | Default                                      | Meaning                                                                                                                                                                                                                     |
| ------------------------------------------------------------------------------------------ | -------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `METRACK_URL`                                                                              | required                                     | Address of the metrack to sync into                                                                                                                                                                                         |
| `METRACK_CONNECTOR_TOKEN`                                                                  | required                                     | The `connector` token (or a personal `write` token)                                                                                                                                                                         |
| `JELLYFIN_URL`, `JELLYFIN_TOKEN`                                                           | required                                     | Jellyfin address and an API key                                                                                                                                                                                             |
| `JELLYSTAT_DB_HOST`, `JELLYSTAT_DB_PASSWORD`                                               | required                                     | Jellystat Postgres host and password                                                                                                                                                                                        |
| `JELLYSTAT_DB_PORT`, `JELLYSTAT_DB_USER`, `JELLYSTAT_DB_NAME`                              | 5432, postgres, jellystat                    | Rest of the connection                                                                                                                                                                                                      |
| `SYNC_WEBHOOK_SECRET`                                                                      | required                                     | Secret the webhook must send (16+ characters), as `X-Webhook-Secret` or `?token=`; the connector refuses to start without it                                                                                                |
| `SYNC_WEBHOOK_DELAY_SECONDS`                                                               | 120                                          | Quiet time after a webhook before a user's sync runs, so Jellystat has recorded the play                                                                                                                                    |
| `CONNECTOR_PASS_HOURS`                                                                     | 6                                            | Hours between full passes over every user, in case a webhook was lost                                                                                                                                                       |
| `CONNECTOR_DATA_DIR`                                                                       | `DATA_DIR` (`/data`)                         | Where the connector keeps its state (`connector-state.json`: pending users)                                                                                                                                                 |
| `SYNC_COMPANION_ACCOUNTS`                                                                  | unset (off)                                  | Comma separated Jellyfin user names (`laia`) whose playback may date an episode or movie the user marked as played without playing it, section 5. Applies to every user except the one named; empty leaves such items alone |
| `SYNC_TIME_ZONE`                                                                           | `Europe/Madrid`                              | Time zone that decides on which day a viewing falls                                                                                                                                                                         |
| `TMDB_API_KEY`, `TMDB_LANGUAGE`                                                            | unset, `es-ES`                               | Optional: pairs series Jellyfin only knows by TheTVDB id (the cloud fetches the metadata) and records watched episodes by TMDB episode id                                                                                   |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`                                   | unset                                        | The same pair as the cloud's secrets: with it the connector sends its own alerts (runs of failures, cloud backup, Cloudflare usage) as Web Push to the owner's devices, otherwise they are only logged                      |
| `CONNECTOR_RELEASE_ALERTS`                                                                 | unset (off)                                  | `true` turns on the release alerts of section 7                                                                                                                                                                             |
| `CONNECTOR_RELEASE_FROM_HOUR`                                                              | 9                                            | Madrid hour before which nothing is checked or sent                                                                                                                                                                         |
| `CONNECTOR_RELEASE_TICK_MINUTES`                                                           | 5                                            | Minutes between looks at which titles are due                                                                                                                                                                               |
| `CLOUD_BACKUP_DIR`                                                                         | unset (off)                                  | Folder for the daily copy of the cloud data (section 8); the copy needs this and the next three                                                                                                                             |
| `CLOUDFLARE_ACCOUNT_ID`                                                                    | unset                                        | Cloudflare account of the D1 database, the R2 bucket and the usage alerts                                                                                                                                                   |
| `CLOUDFLARE_USAGE_TOKEN`                                                                   | unset (off)                                  | API token with `Account Analytics: Read`; turns on the Cloudflare usage alerts (section 10) together with `CLOUDFLARE_ACCOUNT_ID` and the `VAPID_*` settings                                                                |
| `CLOUDFLARE_USAGE_WARN_PERCENT`, `CLOUDFLARE_USAGE_CRITICAL_PERCENT`                       | 70, 90                                       | Share of a free-plan limit that sends a normal and an urgent alert; `CLOUDFLARE_LIMIT_*` override the limits as in [section 10](#10-cloudflare-usage-alerts)                                                                |
| `CLOUD_BACKUP_D1_DATABASE_ID`, `CLOUD_BACKUP_D1_TOKEN`                                     | unset                                        | D1 database to copy and an API token with D1 Edit (the export endpoint requires it)                                                                                                                                         |
| `CLOUD_BACKUP_R2_BUCKET`                                                                   | unset                                        | R2 bucket whose images are copied; unset copies only the database                                                                                                                                                           |
| `CLOUD_BACKUP_R2_ACCESS_KEY_ID`, `CLOUD_BACKUP_R2_SECRET_ACCESS_KEY`                       | unset                                        | S3 credentials of the bucket (read access is enough); required with the bucket                                                                                                                                              |
| `CLOUD_BACKUP_R2_ENDPOINT`                                                                 | `https://<account>.r2.cloudflarestorage.com` | S3 endpoint, to point the copy at another S3 server                                                                                                                                                                         |
| `CLOUD_BACKUP_RETENTION`                                                                   | 14                                           | Copied databases to keep                                                                                                                                                                                                    |
| `CLOUD_BACKUP_TIME`                                                                        | `04:30`                                      | Time of the daily copy, in the container's time zone (`TZ`)                                                                                                                                                                 |
| `CLOUD_IMAGE_CLEANUP`, `CLOUD_IMAGE_CLEANUP_MAX_FRACTION`, `CLOUD_IMAGE_CLEANUP_MAX_COUNT` | unset (off), `0.5`, `1000`                   | Turns on the daily deletion of orphan images in the cloud (section 9) and sets the most it may delete in one run: a share of all the images and a count                                                                     |
| `CLOUD_IMAGE_VARIANTS`, `CLOUD_IMAGE_VARIANTS_MAX`                                         | unset (off), `1000`                          | Turns on the daily generation of the missing image variants in the cloud (section 11) and sets the most images one run handles                                                                                              |
| `PORT`, `HOST`                                                                             | 8097, `0.0.0.0`                              | Where the webhook listens                                                                                                                                                                                                   |

## 4. Jellyfin webhook

In Jellyfin, install the Webhook plugin and add a Generic destination: URL `http://<host address>:8099/webhook`, a JSON body such as `{"event": "{{NotificationType}}"}`, the header `Content-Type: application/json`, the notification types Playback Stop and User Data Saved, and no user filter (the connector syncs everyone with a Jellyfin account). The secret (`SYNC_WEBHOOK_SECRET`) is required: the connector does not start without it. Send it in an `X-Webhook-Secret` header (another header in the same destination), or as `?token=<secret>` in the URL if the sender cannot set headers. The body is ignored: a request queues a sync for every user the connector knows. The first notice of a burst (one arriving more than `SYNC_WEBHOOK_DELAY_SECONDS` after the previous one) re-reads the users from the cloud, so an account linked since the last pass is picked up without restarting; the rest of the burst reuses them, and the log has one `Webhook burst queued N users` line per burst.

## 5. How it behaves

- A webhook marks every user pending. Each user's sync starts after `SYNC_WEBHOOK_DELAY_SECONDS` of quiet; a burst of webhooks is one run, and a webhook during a run triggers another afterwards.
- A sync reads Jellyfin and Jellystat (playback of any version of a movie or episode counts for the item, see [Jellyfin sync](jellyfin-sync.md)), reads the user's state and content version from the cloud, computes the plan, and posts it with that version. If the cloud answers 409 (the library changed meanwhile) it reads the state again and recomputes, up to three plans per attempt. A plan with no changes sends nothing. Then, even when there was nothing to write, it asks the cloud to fetch the provider metadata of every title the plan created and of every title the state lists as never fetched (`unfetched`: movies and series with a TMDB id and no metadata yet), one request per title. So a title whose fetch failed, or that a sync cut short created, gets its metadata on a later sync; a title the provider keeps failing costs one request per sync until it works.
- If the cloud is unreachable or answers an error, or Jellyfin or Jellystat fail, the user stays pending and is retried after 1, 5, 15 and then every 60 minutes, recomputing the plan each time (no plan is stored). After three failures in a row the connector notifies the owner by Web Push, and once more when it works again. Pending users survive a restart, in `connector-state.json`.
- Every `CONNECTOR_PASS_HOURS` hours (and at start) it asks the cloud who has a Jellyfin account and queues all of them, refreshes the cached operator devices and then runs the catch-up (see [Catch-up](#catch-up)).
- Items marked as played by hand: Jellystat only records real playback, so an episode or movie the user marked as played in Jellyfin without playing it has no playback of their own. With `SYNC_COMPANION_ACCOUNTS` set, such an item gets the latest day on which one of those accounts played it completely (90 % of its runtime within that day) in the 7 days up to and including the day of the mark (`LastPlayedDate` of the user's Jellyfin data); if there is none, an episode counts as watched with no date, like any viewing the user marked in metrack without a date, and a movie is left alone because a movie needs a date to be completed. An item with any playback of the user's own is never affected. Jellyfin marks an item as played during its credits while Jellystat records the playback only when the session closes, so an item marked less than 6 hours before the sync with no playback of the user's own is left out of that sync, as if it were not played yet, and the next sync dates it from its playback; once the 6 hours pass without one, it is handled as marked by hand. An item with no `LastPlayedDate` does not wait. The window, the grace period and the 90 % are constants (`COMPANION_WINDOW_DAYS`, `HAND_MARKED_GRACE_HOURS`, `WATCHED_FRACTION`). Passes are idempotent: an existing viewing, dated or not, is never duplicated or overwritten by this, and an undated one is not turned into a rewatch. `connector report --verbose` prints how many items were dated from a companion and how many stayed undated.
- Deleted files: Jellystat keeps the rows of movies and episodes that left Jellyfin (`archived`), so playback of files deleted after watching them still counts. The connector reads those rows with the playback and the planner matches them like library items, as [Jellyfin sync](jellyfin-sync.md#deleted-files) explains; nothing is ever created from them.
- Ratings, reviews, notes and images are never sent or touched; the cloud only accepts tracking fields and external ids.

The Worker's hourly tick warns the owner by Web Push when no connector token has been used for 13 hours (the server at home is probably down), once per outage, and sends a notice when the connector is back (see [worker.md](worker.md#scheduled-tick)).

## 6. Command line

```sh
docker exec metrack-connector node --disable-warning=ExperimentalWarning apps/server/dist/cli.js connector report --user <id|jellyfinUser|name> --verbose
docker exec metrack-connector node --disable-warning=ExperimentalWarning apps/server/dist/cli.js connector sync --user <id|jellyfinUser|name>
```

Name the user by id or Jellyfin account. Their display name also works, but they can change it in Settings at any time and then the old one matches nobody; it is only looked at when no id or Jellyfin account matches. The service itself follows users by id, so a new name does not affect it.

`metrack connector` with no subcommand is the long-lived service. `connector cloud-backup`, `connector restore-sql` and `connector row-counts` belong to the cloud copy (section 8) and `connector cloud-image-cleanup` to the image cleanup (section 9) and `connector image-variants` to the image variants (section 11). `connector catch-up` drains the cloud's background backlogs once and prints the totals (see [Catch-up](#catch-up)). `connector report` prints the plan for one user and writes nothing, like `metrack sync` does at home. `connector sync` computes and applies the plan for one user once and exits, the same path a webhook takes (re-planning on a 409, then refreshing the created titles and the ones without metadata), and prints the result; `report` also says how many titles have no metadata yet. `--user` takes the user's id, name or Jellyfin account. Both need the same environment variables as the service.

### Catch-up

The Worker's hourly tick fills in missing season episode catalogs (2 seasons per tick), checks stored catalogs against TMDB (3 series per tick, only series overdue by more than 7 hours or never checked, so it stays out of the connector's way; see [worker.md](worker.md#background-catalog-refresh)) and refreshes one Steam library (19 writes per tick) and checks Steam achievements (4 games per tick) because a Worker invocation allows only 50 external subrequests, so a large backlog (after a release that adds a new kind of data, say) takes days. The connector has no such limit, so after every full pass that reaches the cloud it drains the backlogs by calling `POST /api/connector/maintenance/season-catalogs`, `/season-catalog-refresh`, `/steam-library` and `/steam-achievements` ([api.md](api.md)) in a loop, in that order (a user whose library is not finished is handled again by the next request of the library loop). Each request is one batch with the tick's own cap, which already fits one invocation's subrequest budget (2 seasons cost at most 32 TMDB requests, 4 games about 22 subrequests; the catalog refresh has its own cap of 5 series and 21 TMDB requests, at most one season fetched again), and answers `{ processed, more }`. The loop for each job ends when `more` is false, when a batch handled nothing, after 200 requests (`CATCH_UP_MAX_CALLS`) or on the first failed request, which is logged (a 501, the cloud without that key, is skipped silently); it waits one second between requests, and the next full pass starts over. One line per run is logged, `Catch-up: N season catalogs, R series checked, L Steam libraries, M Steam games, K requests`. The catalog refresh keeps every series in some user's library up to date (a day between checks of a series still airing, 30 days otherwise), so after each pass it usually checks the few series that came due since the last one. Rollout: deploy the cloud first (migration 50 adds `series.catalog_refresh_at`); a connector of an older version does not call the route and the Worker's tick keeps the refresh going, while a newer connector against an older cloud gets 404 for it, logs that the job stopped and goes on with the others. A backlog of about 70 seasons and 175 games takes about 35 requests per job, a few minutes at roughly 2 to 5 seconds a request. `connector catch-up` runs the same loop once from the command line and prints the totals. The Worker's tick jobs stay as the fallback while the connector is down.

### Community backfill

Community activity is recorded as titles are marked, and only for the last 3 days, so whatever was watched before the server had the Community tab is missing from the feed. `connector community-backfill` creates the missing activity of the last 14 days (today included, Europe/Madrid) from the dates already stored in the library: watched episodes, and finished movies, seasons, games and books. Anything without a date is left out, reviews included.

```sh
CLI="node --disable-warning=ExperimentalWarning apps/server/dist/cli.js connector"
docker exec metrack-connector $CLI community-backfill
docker exec metrack-connector $CLI community-backfill --apply
```

Without `--apply` it writes nothing and prints how many activities each user is missing. `--user` limits it to one user: their id or Jellyfin account (or their name, which they can change). It is only ever run by hand; neither the service nor the Worker's tick calls it.

It asks the cloud for one page per request (`POST /api/connector/maintenance/community-activity`, [api.md](api.md)), at most 22 D1 queries each besides signing in, and stops at the first failed request. Running it again is safe: rows already stored are never changed, activity hidden by a restart stays hidden, and what is complete adds nothing. The feed applies its usual rules when it is read, so titles pending review and people without a public page stay out of it.

## 7. Release alerts

With `CONNECTOR_RELEASE_ALERTS=true` (and `TMDB_API_KEY`) the connector also checks the followed movies and series of every cloud user with at least one device that receives push notifications (`GET /api/connector/alert-users`) and has the cloud send them their release alerts, so the Worker does no TMDB work. It is off by default: while the home server (`ALERTS_ENABLED`) still sends alerts to the same users, leave it off so no device gets two. Users turn notifications on per device in Settings, and the cloud needs the `VAPID_*` secrets ([release-alerts.md](release-alerts.md#web-push)); the connector itself needs no key. Its own `VAPID_*` are only for the operator alerts below.

- The same logic as the home server's: each title is looked at at an interval that depends on how close its release is, TMDB is asked from home, the announced seasons are created in the cloud and the next announced episode of each series is stored with them (`POST /api/connector/users/{id}/seasons`, which needs the owner's `connector` token: a personal `write` token gets 403 and the release watcher of that connector reports failures; the optional `release.nextEpisode.name` can be omitted by a connector of an older version) and each alert is sent once. Alerts use Europe/Madrid for everyone and nothing is checked or sent before `CONNECTOR_RELEASE_FROM_HOUR` (9).
- Next-check times are kept in memory. The cloud is asked for a user's state (`GET /api/connector/users/{id}/release-state`, one read) only when one of their titles is due, and every six hours to notice new follows and users; a tick with nothing due makes no cloud request. After a restart every title is checked once.
- Each alert is handed to the cloud (`POST /api/connector/users/{id}/push` with `{ title, message, imageUrl?, url?, tag? }`), which sends it to every device of the user and answers `{ delivered }`, true when at least one push service accepted it. The click opens the title's page in the app and the tag is the alert key. The alert is recorded in the cloud (`POST /api/connector/users/{id}/release-alerts`) only after `delivered` was true; when it was not, or the request failed, the alert stays pending and its titles are checked again after 30 minutes. Recorded keys are never sent again, so a restart does not repeat an alert. If the cloud is down when recording, the alert is remembered in memory and recorded later, so it is not resent either; only a restart during that outage would repeat it.
- The Worker spends one subrequest per device and does no work for a user without devices. There is no daily limit: the push services do not meter a sender. An older `alertsSent` counter in `connector-state.json` is ignored.

Rollout when moving from ntfy topics to Web Push: deploy the cloud first (migration 42 creates `push_subscription`; `user_setting.ntfy_topic` stays, unused, until a later release drops it once no running version writes it; set the `VAPID_*` secrets), then update and restart the connector. A connector that is still the old one against the new cloud sends nothing and loses nothing: `alert-users` now lists the users with a device, `release-state` no longer has a topic, so the old connector posts to ntfy.sh without one, which answers 400 `topic invalid`, and the alert stays pending and is retried every 30 minutes (until its daily counter of 200 runs out). The new connector against the old cloud also leaves alerts pending, since the old cloud has no `/push` route (404) and the old `alert-users` lists the users with a topic. Once both are updated the pending alerts go out on the next check.

### Community notifications

With the release alerts on, every release tick (`CommunityPushLoop`, 5 minutes by default) also asks the cloud to send the pending community notifications ([release-alerts.md](release-alerts.md#community-notifications)): `POST /api/connector/maintenance/community-push`, one user per request so each stays inside the Worker's CPU budget, again while the answer says `more`, one second apart and at most 20 requests per tick. A tick with nothing pending is one request, and from 23:00 to 9:00 in Europe/Madrid, when nothing is sent, there is none. The content is built and sent by the cloud; the connector only keeps the rhythm. A failure is logged and never stops the release alerts; a cloud without the route (404) or without the `VAPID_*` secrets (501) is logged once and asked again on every tick. Deploy the cloud first, then update the connector.

### Operator alerts

Everything the connector or the home server reports about itself (a run of failures, the cloud backup and its cleanup and variants, backups at home, Cloudflare usage) goes as Web Push to the owner's devices (user 1) only, sent by the process that raises it straight to each push service, never through the Worker: several of these alerts are about not reaching the cloud or about its quota, so a relay through it would fail exactly when it is needed. The home server sends them with its own subscriptions. The connector reads the owner's subscriptions from the cloud with `GET /api/connector/operator-devices` (a `connector` token only) and keeps them in `operator-devices.json` in `CONNECTOR_DATA_DIR`, refreshed at start and after every full pass that reaches the cloud; while the cloud is down it keeps sending to the cached ones, and a device a push service reports as gone is dropped from the cache (the cloud forgets it when its own send fails). It needs the same `VAPID_*` values as the cloud's secrets, so the existing subscriptions accept it. Without them, or without a device, the alerts are only logged.

Rollout when replacing ntfy with Web Push: deploy the cloud first (it adds `GET /api/connector/operator-devices`), then update the connector with `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` and `VAPID_SUBJECT` set to the Worker's secret values and `NTFY_URL`, `NTFY_TOPIC` and `NTFY_TOKEN` removed. A new connector against a cloud that does not have the route logs that it keeps its (empty) cache and only logs alerts until the cloud is updated.

## 8. Daily copy of the cloud data

D1's Time Travel only keeps 7 days and cannot be downloaded, so the connector can copy the cloud data to the home server every day. It is off unless `CLOUD_BACKUP_DIR` and the D1 variables are set; setting only some of them makes the connector refuse to start and name the rest. It uses the layout of the home server's backup copy (`BACKUP_COPY_DIR`): `databases/metrack-<UTC timestamp>.db`, one per run, and one shared `images/` folder.

- **Database:** at `CLOUD_BACKUP_TIME` it asks D1 for its official SQL export (`POST /accounts/{account}/d1/database/{database}/export`, polled until it is ready), loads the SQL into a new SQLite file, runs `PRAGMA integrity_check` and renames it into `databases/`. The export reads the whole database once (about as many rows as it has, against the free plan's 5 million rows read per day) and costs the Worker nothing. The token needs the D1 Edit permission, which Cloudflare scopes to the whole account (every D1 database in it, not just this one), so keep it only in the connector's environment.
- **Images:** it lists the bucket through the S3 API (SigV4 signing is built in, no extra dependency) and downloads only the images the new database lists and the copy does not have; images are stored by hash and never change, so each is downloaded once. R2 credentials come from the R2 API token page (an Object Read only token on the bucket is enough: the access key id is the token id, the secret is the SHA-256 of the token value).
- **Order and retention:** images are written before the database, and every file is written under a partial name and renamed, so a failed run leaves no half file and every copied database has its images. After the run it keeps the newest `CLOUD_BACKUP_RETENTION` databases and removes images no retained database lists; if any retained database cannot be read, no image is removed.
- **Schedule and alerts:** one run a day at `CLOUD_BACKUP_TIME`; when the connector starts and the newest copy is more than a day old, it runs a minute later. A failed run is retried after 1, 5 and 15 minutes and then every hour. After three failures in a row the connector notifies the owner by Web Push, and once more when it works again. Each run logs the rows, SQL and database sizes, images downloaded and pruned, and the duration.
- **One run now:** `docker exec metrack-connector node --disable-warning=ExperimentalWarning apps/server/dist/cli.js connector cloud-backup`.

The copy does not protect against a mistake that is copied identically during the whole retention, and it copies only the database and bucket the variables name.

### Restoring a copy into D1

`connector restore-sql` turns a copied database into one SQL file that D1 accepts: foreign keys deferred, no transaction or `PRAGMA` D1 refuses, the tables first, then the rows of each table with parents before the tables that reference them (a real D1 import runs in batches, so the deferral alone is not enough), then the indexes and triggers; `d1_migrations` is included so `wrangler d1 migrations apply` still works afterwards. A row whose INSERT would pass D1's 100 KB statement limit is inserted with its large text or blob columns cut, and the rest is appended by `UPDATE ... SET "col" = "col" || ...` statements. `connector row-counts` prints the rows per table, to compare with the restored database.

```sh
CLI="node --disable-warning=ExperimentalWarning apps/server/dist/cli.js connector"
$CLI restore-sql /path/to/databases/metrack-<stamp>.db --out restore.sql
$CLI row-counts /path/to/databases/metrack-<stamp>.db > counts-copy.txt
wrangler d1 create metrack-restore
wrangler d1 execute metrack-restore --remote --yes --file restore.sql
```

The target must be an empty D1 database (the file creates every table); `--yes` skips the confirmation prompt. Check the import by comparing the rows of every table with `counts-copy.txt`. D1 rejects a compound `UNION ALL` of many tables, so count with one row of scalar subqueries:

```sh
wrangler d1 execute metrack-restore --remote --command 'SELECT (SELECT COUNT(*) FROM "movie") AS "movie", (SELECT COUNT(*) FROM "series") AS "series", (SELECT COUNT(*) FROM "user") AS "user"'
```

List every table of `counts-copy.txt` the same way. To restore the images, upload the files of `images/` to the bucket under their own names (`wrangler r2 object put <bucket>/<name> --file images/<name>`).

## What it does not do yet

The Obsidian mirror is a separate task. The web sync page on a Worker says that syncing is done by the connector and shows no report; a report in the web, by uploading the last plan to the cloud, would be a later addition.

## 9. Orphan image cleanup in the cloud

The Worker does not delete images when it erases an account (its cron only erases the account's rows, because deleting images there costs more CPU and Cloudflare calls than the free plan allows), and nothing else in the cloud removes the covers that no title uses any more. The connector does it, directly against Cloudflare and not through the Worker. It is off unless `CLOUD_IMAGE_CLEANUP=true`, and it needs the cloud backup settings of section 8 with the R2 bucket (the connector refuses to start otherwise).

- **What it deletes:** the images `ImageStore.orphans` reports with the 24 hour grace period: no cover, banner or review points at them, they are not the archived copy of a linked provider URL, and nobody claimed them in the last 24 hours. It is the same code the Worker's cleanup route uses, run over two adapters: D1 through the REST API (`POST /accounts/{account}/d1/database/{database}/query`; a `batch` is sent as one request with a `batch` array, which D1 runs in order in one transaction, and a request over 90 KB is refused rather than split) with the same `CLOUD_BACKUP_D1_TOKEN`, and R2 through the S3 API with the same `CLOUD_BACKUP_R2_*` key.
- **Credential:** the S3 key of the backup can be read-only, but the cleanup needs one that may delete objects in the bucket, so replace it with an Object Read and Write key for that bucket before turning the cleanup on. With it a bug at home could delete production images; the daily copy of section 8 is what protects against that.
- **Order:** each image is deleted like `ImageStore.delete` does, the rows first and then the object. If the object cannot be deleted after its row is gone, it is logged and the run goes on (a leftover object is harmless); such a run counts as a failure.
- **Schedule:** it runs right after the cloud backup of the day (`CLOUD_BACKUP_TIME`) succeeds, so that day's copy still has the images it deletes. When the backup fails and is retried, the cleanup waits for the retry to succeed. A failed cleanup is not retried before the next day. After three failures in a row the connector notifies the owner by Web Push, and once more when it works again.
- **Safety limit:** a run that finds more than `CLOUD_IMAGE_CLEANUP_MAX_COUNT` orphans (1000), or more than `CLOUD_IMAGE_CLEANUP_MAX_FRACTION` of all the images (0.5), deletes nothing and fails, so a wrong orphan query cannot empty the bucket. Raise the limits for a first run that has to clear a large backlog (for example the covers archived before the cleanup existed).
- **One run now:** `docker exec metrack-connector node --disable-warning=ExperimentalWarning apps/server/dist/cli.js connector cloud-image-cleanup` lists how many images are orphaned and their size and deletes nothing; add `--apply` to delete them. It does not need `CLOUD_IMAGE_CLEANUP` to be set.

## 10. Cloudflare usage alerts

The connector checks the Cloudflare account usage every 15 minutes, the first time at startup, and sends a Web Push alert to the owner (the same operator alerts as its failure reports, section 7) when a free-plan quota gets close to its limit. It is off unless `CLOUDFLARE_USAGE_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` are set; without the `VAPID_*` settings it logs that it is off. The token needs only `Account Analytics: Read`. The metrics, thresholds (`CLOUDFLARE_USAGE_WARN_PERCENT`, `CLOUDFLARE_USAGE_CRITICAL_PERCENT`), limits (`CLOUDFLARE_LIMIT_*`) and alert behavior are the ones described below. What was already announced is kept in `cloudflare-usage-state.json` in `CONNECTOR_DATA_DIR`, so a restart does not repeat alerts. The startup log has one `cloudflare usage alerts on` line with the thresholds.

The home server (Node) runs the same check; the rest of this section applies to both.

The home server or the home connector (never the Worker) checks the Cloudflare account usage every 15 minutes, the first time at startup, and sends a Web Push alert to the owner when a free-plan quota gets close to its limit. It watches Worker requests, D1 rows read and written, the size of the largest D1 database (the free plan caps each database, not the account total), and R2 Class A and Class B operations and storage. Requests and D1 rows count per UTC day and R2 operations per UTC month. Storage is the current size, so its alerts repeat at most once a month per threshold. Each metric is announced once per threshold and period: at `CLOUDFLARE_USAGE_WARN_PERCENT` with normal priority and at `CLOUDFLARE_USAGE_CRITICAL_PERCENT` with urgent priority (a jump straight over the critical one sends only that alert). The alert lists the three biggest consumers. If three checks in a row fail, one alert per UTC day says so. What was already announced is kept in `$DATA_DIR/cloudflare-usage-state.json`, so a restart does not repeat alerts.

The token needs only the `Account Analytics: Read` permission on the account. The numbers are account-wide: other Workers, D1 databases and R2 buckets in the same account count too. R2 operations that are free (deletes, aborting multipart uploads) are not counted, and an operation Cloudflare adds later counts as Class A until it is classified.

| Variable                                                             | Default               | Meaning                                          |
| -------------------------------------------------------------------- | --------------------- | ------------------------------------------------ |
| `CLOUDFLARE_USAGE_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`                    | unset                 | Both are needed, and also the `VAPID_*` settings |
| `CLOUDFLARE_USAGE_WARN_PERCENT`, `CLOUDFLARE_USAGE_CRITICAL_PERCENT` | `70`, `90`            | Thresholds                                       |
| `CLOUDFLARE_LIMIT_WORKER_REQUESTS`                                   | `100000`              | Worker requests per day                          |
| `CLOUDFLARE_LIMIT_D1_ROWS_READ`, `CLOUDFLARE_LIMIT_D1_ROWS_WRITTEN`  | `5000000`, `100000`   | D1 rows per day                                  |
| `CLOUDFLARE_LIMIT_D1_DATABASE_BYTES`                                 | 500 MiB               | Size of the largest D1 database                  |
| `CLOUDFLARE_LIMIT_R2_CLASS_A`, `CLOUDFLARE_LIMIT_R2_CLASS_B`         | `1000000`, `10000000` | R2 operations per month                          |
| `CLOUDFLARE_LIMIT_R2_STORAGE_BYTES`                                  | 10 GB                 | R2 storage, all buckets                          |

The connector protocol keeps `rewatches` as a list of finish dates (strings): the sync state the cloud serves carries only the finish dates of closed viewings, and the plan the connector sends carries dates too (viewing objects are also accepted). When the cloud applies a movie change it merges: stored viewings keep their starts and an open viewing stays, and a closed viewing is added for each date not already present. Connectors from before viewings existed keep working unchanged.

## 11. Image variants in the cloud

Stored images are served whole, so a card that shows 300 pixels can download a megabyte. Next to each original (`<hash>.<ext>`) the bucket can hold WebP variants named `<hash>.w342.webp`, `<hash>.w780.webp` and `<hash>.w1280.webp`, the three widths of `sizedImageUrl` for a card, a cover and a banner. The image routes (`/api/images/<hash>` and the public `/u/<handle>/images/<hash>`) accept `?w=342|780|1280` and answer with the variant when it exists and with the original when it does not; any other `w` is refused. The keys of the originals never change, and the Worker never re-encodes anything. The web app and the public pages ask for the width of each display.

- **What it makes:** for every image, the variants below its own width, and for an image that is not WebP also the wider ones, at its own size (so a 600 pixel PNG gets a WebP for each width). A WebP at most as wide as a width is served as it is. Nothing is enlarged. Variants that exist are not touched, so the command can be run any time.
- **Credential:** it writes objects, so the R2 key of the backup must be an Object Read and Write key, the same as the cleanup of section 9. It needs the cloud backup settings with the R2 bucket.
- **One run now:** `docker exec metrack-connector node --disable-warning=ExperimentalWarning apps/server/dist/cli.js connector image-variants` lists how many images lack variants and how many bytes it would read, and writes nothing; add `--apply` to generate and upload them. It does not need `CLOUD_IMAGE_VARIANTS` to be set.
- **Schedule:** with `CLOUD_IMAGE_VARIANTS=true` it runs after the daily cloud backup (and after the orphan cleanup when that is on), so images added since get their variants. A run handles at most `CLOUD_IMAGE_VARIANTS_MAX` images (1000); the rest wait for the next run. After three failed runs in a row the connector notifies the owner by Web Push.
- **Cleanup and backup:** deleting an image deletes its variants with it, and the daily copy of section 8 skips the variants, since they can be generated again.
- **Edge cache:** on a custom domain the Worker keeps the answers of the public image route in the Cloudflare cache for an hour, so repeated requests skip D1 and R2. On `workers.dev` the cache holds nothing and every request is answered as before. An image whose page is unpublished can be served from the edge for up to an hour.
