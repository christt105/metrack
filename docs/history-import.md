# History import

What the importers of a history share: placing episodes on TMDB, a report that writes nothing, choosing titles and writing them in batches. The history is read in the browser and only titles already matched and episodes by TMDB id reach the server, so another service only needs its own parser and matching.

Movies and series are covered here; the games and books of a Listy export are matched by name, see [listy-import.md](listy-import.md#games-and-books). It needs `TMDB_API_KEY`. Without it `features.imports` in `GET /api/health` is false and the routes answer 501 `provider_not_configured`. [TVmaze](https://www.tvmaze.com/api), which needs no key, gives the ids and episode lists of series known by their TVmaze id. The routes are in [api.md](api.md#history-import).

## Finding titles and episodes

- Titles are matched with TMDB by their IMDb id. A movie can also come with its TMDB id, and an animated title can be searched by name, which the user then has to confirm. For a TVmaze id metrack asks TVmaze for the ids it has, and uses the IMDb one and then the TheTVDB one.
- Services number the same series differently, so an episode is never placed by its number alone. `matchSourceEpisodes` compares both complete episode lists with the signs below.
- When there is no list to compare, `matchByVerifiedCount` accepts the numbering of the history only if its episode count is TMDB's and every season before the last one watched was watched up to its last TMDB episode.
- Episodes without a certain place are listed with the reason (specials included) and are not imported.
- The status of each season comes from `deriveSeriesTracking`, the same rules as marking episodes by hand: every aired episode watched is completed, anything less is in progress.

The signs `matchSourceEpisodes` uses, from the strongest. A wrong place is worse than none, so an episode without a sign, or whose TMDB episode is claimed twice, is left out.

1. **Title**: the same title, once on each side, ignoring case, accents, punctuation and the leading article. It also needs the same season and number or dates at most three days apart. Generic titles ("Episode 5", "Part Two", "TBA") do not count, and a different wording proves nothing.
2. **Day**: a day on which both sides have the same number of episodes pairs them in order. A shared day can be a coincidence: when TVmaze dates three episodes on the first day and TMDB one a week, every later episode shares its day with an earlier one. So the pairs that break the order of the series are not used, and the others must be as far from the start of the season on both sides (or from the start of the first one, when the services cut the seasons at different places). A pair that is not is only used when both sides start together and just one of them lists episodes the other does not have; otherwise it is left to the titles.
3. **Position**: a season with the same number and length on both sides pairs by position when no two dates are more than three days apart.
4. **Next day**: the same season and number one day apart, when no other free episode is as close.

Position and next day are not used in a season whose numbering looks shifted: a day on which each side has an episode the other numbers differently, or a title at another place. That is what a daily series numbered one episode off looks like. A title that belongs to another episode rules out a pair made by any other sign.

The report asks TMDB for the episodes in English, because TVmaze has them in English. It is the same request as in the user's language, not another one, and those titles are only compared: the page shows TMDB's title of the series and TVmaze's title of an episode left out, and what is imported is stored in the configured language.

A series the user follows in another TMDB episode ordering is matched against that ordering.

## What it writes

`POST /api/import/apply` receives titles already matched and episodes by TMDB id, and checks all of it again: real days that are not in the future, and episodes that exist in their season on TMDB (the others are refused one by one and counted).

- A game or book is written through `planImportedWork`, which follows the movie rule below, with the exception for games in [listy-import.md](listy-import.md#what-the-library-already-has).
- A movie the library lacks, or has as planned without dates, becomes completed on the day it was watched. Any other movie stays as it is.
- A season or movie can also bring `tracking`: its status, start, finish and rating (`ImportedTracking`). Only one not started yet takes the status, and a season is only completed by its episodes. On any other, the dates and rating it lacks are filled in and the rest stays.
- An episode is only added when nothing is recorded for it: watched, skipped and abandoned episodes stay as they are, and so does a season completed without its episodes. Importing the same history again writes nothing.
- A season the user had not started takes the derived status and dates. One they had keeps its status, dates and rewatches; a missing date is filled in, and one in progress completes when every episode is watched. A review is never touched, nor a rating the user gave.
- New series follow the regular TMDB seasons. Covers and banners are linked; the store archives its copy the next time the metadata is refreshed.
- Nothing goes to the community feed, no notification is sent and no title is left pending review. The last activity of a series is the day of its latest imported episode, or the finish or start of the season when its episodes have no day, so an old one does not come up first in Up next. New series are not followed for release alerts.

## Limits

Adding a game or a book costs a known amount too (`IMPORT_BUDGET.game` and `book`), and linking a base game to its DLC of the library is one statement however many there are. Each request stays under the 50 subrequests of the Workers free plan, counting every statement of a D1 batch. `IMPORT_BUDGET` has the cost of each step and `importWorkerBudget.test.ts` measures them. What does not fit comes back `deferred`, or `partial` with the seasons left, and the web app sends it again; a series of 40 seasons takes about 20 requests. The state is only in the library, so an import cut half way goes on by importing the same history again.

TVmaze allows about 20 requests every 10 seconds. When it asks to slow down the page waits a few seconds and asks again, and after about half a minute it leaves the title out as unavailable.

metrack does not read a TMDB answer over 1 MB. The report reads a season that large 15 episodes at a time, one request each (`GET /api/import/series/{tmdbId}/seasons/{season}/episodes`), and the others as before, so only the series that has one takes longer. When TMDB lacks one of its episodes the list would have a hole, so the season counts as unread and its episodes are left out.

## Adding another service

A new importer brings a parser, a builder that produces an `ImportReport` (`apps/web/src/logic/import`) and a view that shows it in `ImportReview`. These parts are shared:

- `ImportLookup` and the `GET /api/import/*` routes: title matching, TMDB and TVmaze episodes, and what the library has.
- `matchSourceEpisodes`, `matchByVerifiedCount`, `previewSeriesImport` and `planImportedMovie` in `packages/domain/src/import`. Days may be `null`.
- `useImportReport`, the state of a page that reads a file into a report.
- `ImportReview`, which shows the report, with the rows marked `doubtful` apart and not selected, the selection, the progress and the result, and `applyImportItems`, which sends the batches. `runBatches` under it is also what the Steam import uses.
- `POST /api/import/apply`, which knows nothing about the service the history comes from.
