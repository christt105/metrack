# History import

What the importers of a watch history share: placing episodes on TMDB, a report that writes nothing, choosing titles and writing them in batches. The history is read in the browser and only titles already matched and episodes by TMDB id reach the server, so another service only needs its own parser and matching.

It needs `TMDB_API_KEY`. Without it `features.imports` in `GET /api/health` is false and the routes answer 501 `provider_not_configured`. [TVmaze](https://www.tvmaze.com/api), which needs no key, gives the ids and episode lists of series known by their TVmaze id. The routes are in [api.md](api.md#history-import).

## Finding titles and episodes

- Titles are matched with TMDB by their IMDb id. A movie can also come with its TMDB id, and an animated title can be searched by name, which the user then has to confirm. For a TVmaze id metrack asks TVmaze for the ids it has, and uses the IMDb one and then the TheTVDB one.
- Services number the same series differently, so an episode is never placed by its number alone. `matchSourceEpisodes` compares both complete episode lists: a day on which both have the same number of episodes pairs them in order, and a season with the same number and length on both sides pairs by position when no two dates are more than three days apart.
- When there is no list to compare, `matchByVerifiedCount` accepts the numbering of the history only if its episode count is TMDB's and every season before the last one watched was watched up to its last TMDB episode.
- Episodes without a certain place are listed with the reason (specials included) and are not imported.
- The status of each season comes from `deriveSeriesTracking`, the same rules as marking episodes by hand: every aired episode watched is completed, anything less is in progress.

A series the user follows in another TMDB episode ordering is matched against that ordering.

## What it writes

`POST /api/import/apply` receives titles already matched and episodes by TMDB id, and checks all of it again: real days that are not in the future, and episodes that exist in their season on TMDB (the others are refused one by one and counted).

- A movie the library lacks, or has as planned without dates, becomes completed on the day it was watched. Any other movie stays as it is.
- A season or movie can also bring `tracking`: its status, start, finish and rating (`ImportedTracking`). Only one not started yet takes the status, and a season is only completed by its episodes. On any other, the dates and rating it lacks are filled in and the rest stays.
- An episode is only added when nothing is recorded for it: watched, skipped and abandoned episodes stay as they are, and so does a season completed without its episodes. Importing the same history again writes nothing.
- A season the user had not started takes the derived status and dates. One they had keeps its status, dates and rewatches; a missing date is filled in, and one in progress completes when every episode is watched. A review is never touched, nor a rating the user gave.
- New series follow the regular TMDB seasons. Covers and banners are linked; the store archives its copy the next time the metadata is refreshed.
- Nothing goes to the community feed, no notification is sent and no title is left pending review. The last activity of a series is the day of its latest imported episode, or the finish or start of the season when its episodes have no day, so an old one does not come up first in Up next. New series are not followed for release alerts.

## Limits

Each request stays under the 50 subrequests of the Workers free plan, counting every statement of a D1 batch. `IMPORT_BUDGET` has the cost of each step and `importWorkerBudget.test.ts` measures them. What does not fit comes back `deferred`, or `partial` with the seasons left, and the web app sends it again; a series of 40 seasons takes about 20 requests. The state is only in the library, so an import cut half way goes on by importing the same history again.

TVmaze allows about 20 requests every 10 seconds. When it asks to slow down the page waits a few seconds and asks again, and after about half a minute it leaves the title out as unavailable.

A season whose TMDB answer is over 1 MB cannot be compared in the report, so its episodes are listed as left out.

## Adding another service

A new importer brings a parser, a builder that produces an `ImportReport` (`apps/web/src/logic/import`) and a view that shows it in `ImportReview`. These parts are shared:

- `ImportLookup` and the `GET /api/import/*` routes: title matching, TMDB and TVmaze episodes, and what the library has.
- `matchSourceEpisodes`, `matchByVerifiedCount`, `previewSeriesImport` and `planImportedMovie` in `packages/domain/src/import`. Days may be `null`.
- `useImportReport`, the state of a page that reads a file into a report.
- `ImportReview`, which shows the report, with the rows marked `doubtful` apart and not selected, the selection, the progress and the result, and `applyImportItems`, which sends the batches. `runBatches` under it is also what the Steam import uses.
- `POST /api/import/apply`, which knows nothing about the service the history comes from.
