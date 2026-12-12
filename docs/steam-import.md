# Steam import

Imports the games of a Steam account into the library, on demand. There is no scheduled job.

## Setup

- The server needs `STEAM_API_KEY`, a free Steam Web API key (https://steamcommunity.com/dev/apikey), and the IGDB credentials (`IGDB_CLIENT_ID`, `IGDB_CLIENT_SECRET`), which match Steam games to IGDB and add them. Without either, the Steam panel in Settings says the import is off and the routes answer 501. At home it is an environment variable; on the Worker it is a secret (`npx wrangler secret put STEAM_API_KEY`, see [worker.md](worker.md)). The key is only sent to Steam and is never logged or returned.
- Each user links their own account under Settings, Steam: a SteamID64, a profile address (`steamcommunity.com/profiles/<id>` or `steamcommunity.com/id/<name>`) or a bare custom profile name. A name is resolved through Steam and the SteamID64 is stored in the user's settings.
- The profile and its "Game details" must be public while importing. When Steam returns no games the import says the profile or its Game details are private (or the account owns none).

## What the report shows

"Check my library" reads the owned games (`IPlayerService/GetOwnedGames`, with free games and names) and sorts them by Steam app id. Nothing is written.

- Games already in your library are matched by their Steam app id (or by the IGDB id when only that was stored). When Steam's `playtime_forever` is greater than the stored time, the row proposes a time update; the time is never lowered, and a missing time counts as 0. Games already at least as long are only counted as up to date.
- Games the shared catalog already has, or that IGDB links to the Steam app (`external_games`, source Steam), are proposed as additions. Games IGDB does not know are listed as not importable.
- Proposed status: time played in the last two weeks is "In progress", any other played game is "Paused", and never played games are "Planned" and start unselected; a checkbox includes them. Steam dates are not copied to the start or finish dates: the last played date is only shown in the report.
- Added games get their time spent from Steam's total playtime.

## Applying

Select the rows (all, none, or one by one; every played row and every time update starts selected) and import. The browser sends the chosen app ids in batches of up to 10 with a progress bar. The server recomputes what each id does from Steam's current answer, so only the ids come from the browser, and repeating an import writes nothing new.

On the Worker's free plan one request may make at most 50 subrequests, counting every fetch, D1 statement or batch and R2 operation. Measured by `steamWorkerBudget.test.ts` over D1 and R2: a request costs about 8 to 10 subrequests before writing anything, raising a stored time costs 3 more per game, adding a game the catalog already has costs 3, and adding a game from IGDB costs 5. The server therefore stops a request when the next game would not fit and answers those games as `deferred`; the browser sends them again first. In practice a request takes 8 new IGDB games (it took 2 when the import also archived the images), or all 10 time updates or catalog additions. On the home server the same code runs with the same batches.

## Artwork

A new IGDB game is added with its artwork deferred, which is what makes it cheap: the game keeps the linked URLs (the Steam library cover and hero, or the IGDB cover and first screenshot when IGDB has no Steam app for it), has no SteamGridDB id yet and is marked `artwork_pending` in the shared catalog. Nothing is fetched for the images while importing.

`GameArtworkBackfill` finishes those games: it archives the cover and banner (`ImageStore.archive`), looks up the SteamGridDB id and clears the flag. When a Steam image cannot be fetched (Steam has no library art for some apps) the IGDB cover or first screenshot replaces it, asking IGDB for the game by its id only then, exactly as a normal add does. Every game is attempted once: the flag is always cleared afterwards, so a game that keeps failing never holds the queue. An image that neither Steam nor IGDB could provide is left empty, an IGDB image that could not be archived stays linked (the archive is only a copy), and the artwork picker can still choose another one. A database failure is not swallowed: the game stays pending and the next run tries it again.

One run prepares as many games as fit in a subrequest budget, using the measured cost of a game (`GAME_ARTWORK_COST`: 12 with Steam art, 19 when it falls back to IGDB, measured by `steamWorkerBudget.test.ts`, which also checks that a request never passes 50): about 2 games per request on the Worker's free plan. It runs from:

- `POST /api/steam/artwork`, which the web app calls in a loop right after an import finishes, showing "Preparing artwork, N left" in the same page until none remain. It only prepares games in the caller's library and answers `{ processed, remaining }`.
- The hourly scheduled tick of the Worker, only when the tick had no account to erase and no movie runtime to fill in, with a smaller budget so it stays inside its own 50 subrequests.
- The home server, at start and then hourly, with a budget large enough for many games at once (no subrequest limit there).

So leftovers (a closed tab, a failed request) finish on their own without the user doing anything.

## Achievements

Steam achievements are stored per game of the user's library that has a Steam app id, from `ISteamUserStats/GetPlayerAchievements` with the same `STEAM_API_KEY` and the stored SteamID64. The list it answers holds every achievement of the game with whether the player unlocked it and when, so one request per game gives the total, the unlocked count and the date of the latest unlock, with no schema request. Like the import, it needs the profile's Game details to be public.

Each library entry has `achievements_unlocked`, `achievements_total`, `achievements_last_unlocked_at` (a `YYYY-MM-DD` date) and `achievements_checked_at` (migration 36, D1 `0019_steam_achievements.sql`), exposed on games as `achievementsUnlocked`, `achievementsTotal`, `achievementsLastUnlockedAt` and `achievementsCheckedAt`. What they mean:

- Total `null`: unknown. The game was never checked or every check failed. It is shown as "Not checked yet".
- Total 0 (unlocked 0): Steam says the game has no achievements or no stats (a 400 "Requested app has no stats", or a list with no achievements). It is shown as "This game has no achievements" and is never complete.
- Total N above 0: "unlocked of N".
- A failed request (private game details, a Steam error, a malformed answer) never writes counts, so it cannot turn into "0 of N" or into a complete game; the previous counts stay and only `achievements_checked_at` is stamped.

`achievement_unlocks` (`achievementUnlocks`, migration 44) holds the UTC day (`YYYY-MM-DD`) of every unlocked achievement of the game as a sorted JSON array, written with the counts and kept the same way when Steam does not answer: `null` is unknown, `[]` is checked with nothing unlocked, and a day appears once per achievement unlocked that day. Days rather than unix seconds because a summary only needs to count unlocks inside a date range (`unlocks.filter((day) => day >= from && day <= to).length`, string comparison works), they cost 12 bytes each and the stored `achievements_last_unlocked_at` already uses the same day format. An unlock Steam reports with time 0 is counted in the totals but has no day.

Anything that wants "all achievements" must require a total above 0 and unlocked equal to total.

### DLC achievements

Steam keeps the achievements of a DLC in its base game's app id, so `GetPlayerAchievements` answers them in the same flat list. `IPlayerService/GetGameAchievements` (the endpoint the Steam client uses, no key) gives each achievement a `groupid` (0 is the base game) and lists the groups with their localized name and, for some games, the app id of the DLC (`dlcappid`). Every check asks for both, so a game costs two Steam requests; a game Steam could not split (the groups request failed) is not answered, like any other failure. A game whose achievements all have group 0 is stored as before.

Otherwise each group other than 0 goes to a DLC of the user's library linked to that base game (see [api.md](api.md), `parentId`): the DLC whose Steam app id is the group's `dlcappid`, else the one whose title contains the group's English name as whole words, else, when exactly one group and one DLC are left, that DLC (`matchAchievementGroups`). A linked DLC stores its group's counts and unlock days, and one without a group stores a total of 0. The base game counts every group no DLC of the library takes, except the groups Steam names a DLC app for, so its 100% does not depend on a linked DLC nor on a DLC Steam names, while a game whose groups are not DLC at all (Portal 2 answers "Cooperative" and "Single Player" and an empty group 0) keeps every achievement. The unlock days of a group no DLC of the library takes stay with the base game, so they still count as activity. A linked DLC is never asked about by itself (its own app id has no stats): the backlog skips it, `POST /api/steam/achievements` with its id checks its base game, and its achievement list is read from the base game. `GET /api/steam/achievements/:gameId` answers `sections` (base game first, then each group with its name, the linked game and its progress), as Steam's achievements page shows them; for a DLC it answers only its own group.

### Rarity

`GET /api/steam/achievements/:gameId` also asks `ISteamUserStats/GetGlobalAchievementPercentagesForApp/v2` (no key) for the game's app id, in the same request as the schema and, like the schema, live and not stored. Each achievement answers `percent`, the share of players that have it, or `null` when Steam gave none; a failed request only leaves every `percent` null and the list is answered as usual. When some achievements have no percentage and Steam names DLC apps for groups, those apps are asked too, so a DLC with its own app id keeps its percentages. The web app shows the percentage beside each achievement, marks those below 10 % (`isRareAchievement`) as rare and can sort each list by rarity. Public pages and Wrapped do not use it.

`POST /api/steam/achievements` refreshes them in batches from the browser, in a pass: the first request has no `asOf` and the server answers one, the browser sends it back, and a pass checks the games not checked since then (every game asked is stamped, answered or not, so it always ends). Games with playtime go first. Measured by `steamWorkerBudget.test.ts`, a request costs 5 subrequests before checking anything, each game 5 (the Steam requests for its achievements and their groups, and the write of its entry) and each linked DLC 3 more (the write of its entry), so `STEAM_ACHIEVEMENTS_BUDGET` allows 8 games without DLC per request on the Worker's free plan and a library of a few hundred games takes a few dozen requests. The game detail page has a button for one game, and Settings, Steam has one for all of them, both with a progress indicator. The daily library refresh below also checks them for recently played games.

## Dates and playtime history

Steam is the only source of real dates for games, and nothing is ever invented: only what Steam says is stored (migration 44, D1 `0030_steam_dates.sql`).

- `videogame_entry.last_played_at` (`lastPlayedAt` on games): `rtime_last_played` of `GetOwnedGames` as an ISO timestamp, `null` when unknown or never played. A later answer without a time never clears it.
- `videogame_playtime_snapshot (user_id, videogame_id, month, minutes, recorded_at)`: one row per game and UTC month (`YYYY-MM`) with the lifetime minutes Steam reported, overwritten whenever Steam reports a different total during the month, so the last write of a month is its closing total (`recorded_at` is when it last changed). Games with 0 minutes have no row. The rises between a game's rows place its hours in the months they were played in (see `public-pages.md` for the statistics page and the yearly summary in `api.md`); the first row of a game holds its lifetime total and is never counted as played in a month. The rows are in the account export as `playtimeSnapshots`, and are deleted with the entry or the account.
- `steam_refresh (user_id, refreshed_at)`: when each user's library was last refreshed, for the daily job.

The import writes `last_played_at` and the current month's snapshot for every game it imports, raises or finds already up to date. All these writes of an apply request go in the batch that closes it, so updating games costs no subrequests of their own.

### Daily library refresh

`SteamLibraryRefresh` runs once a day per user with a Steam id and the server has a Steam API key (without a key it does not exist and nothing happens). It calls `GetOwnedGames` once and, only for games already in that user's library with that Steam app id, raises `time_spent_minutes` to Steam's when greater (never lower), stores `last_played_at` and upserts the month's snapshot. It never adds games and writes only what differs from what is stored: a game whose time, last played time and current month snapshot (read for the user in one query) already match costs no statement, so the day after a full refresh nothing is written. One refresh step writes at most `maxStatements` statements (an entry update and a snapshot upsert are one each); a library that needs more is finished by the next steps and the user stays due until nothing is left to write. `steam_refresh.refreshed_at` is stamped when the refresh is complete, and at once when the attempt is over without being complete (Steam failed, answered nothing or a write failed), so an account Steam cannot answer for (private profile, rejected key) is retried the next day, not on every tick. A first refresh of 136 linked games needs 272 statements, so 7 steps through the connector and 15 scheduled ticks; each step re-reads Steam and recomputes what is left.

On the Worker the hourly tick refreshes one due user (`TICK_STEAM_REFRESH.maxUsers`), only when the tick had nothing else to do, writing at most `TICK_LIBRARY_STATEMENTS` (18) statements. D1 counts every statement of a batch against the 50 queries of an invocation, so `STEAM_LIBRARY_REFRESH_BUDGET` (`SteamLibraryRefreshBudget.ts`) splits it: a step spends 7 outside its writes (the due user, settings, Steam, the user's games, the month snapshots, the user's content version bump after a step that wrote, and the stamp), the connector route 3 more before it (token, user and token use; 4 reserved), and the tick reserves 25 for the achievements check and the steps before it. `steamWorkerBudget.test.ts` measures a 150-game library: every connector step stays at 49 billed subrequests or fewer, and one query is spent when nobody is due. The home server runs the same resumable job hourly (`SteamLibraryRefreshScheduler`) for every due user with a cap large enough (100000 statements) to finish each library in one run. The home connector finishes the libraries through `POST /api/connector/maintenance/steam-library` (`CATCH_UP_LIBRARY_STATEMENTS`, 40 statements per request, one user per request). A step that wrote something bumps the user's content version once, so their library list and public pages revalidate; a day with nothing to write bumps nothing.

### Achievements backlog

`SteamAchievementsBacklog` is separate from the daily refresh and runs on every idle Worker tick and every hourly home run, across users. It checks up to `TICK_STEAM_REFRESH.achievements` (4) games per Worker tick, 200 per home run, most recently played first, among games with a Steam app id that are not a linked DLC, whose owner has a Steam id and is not being deleted, and that are either never checked, played since their last check (`last_played_at > achievements_checked_at`), or checked without `achievement_unlocks` (every game checked before migration 44) unless Steam said the game has no achievements (`achievements_total` 0). Every game asked is stamped in `achievements_checked_at`, answered or not (the service's keep-previous-data rule), and a game still without unlock days is only asked again 24 hours after that stamp, so a failing game never loops. A tick costs one query (a scan of the games' entries, no per-user work) when nothing is pending, and about 22 subrequests for 4 games (one query, plus the two Steam requests and the entry's read and write per game, and the query and writes of the linked DLC of a game whose achievements Steam splits in groups), plus one content version bump per user whose stored achievements changed, so their library list and public pages revalidate. When the backlog or the refresh did work, the season cache check and ordering cleanup wait for the next tick, so a large backlog (150 games take 30 idle ticks) delays them meanwhile.
