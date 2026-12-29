# CornPop import

Imports the history a user exports from CornPop (a JSON file) into their library, with the days they watched each episode and movie. It starts by hand in Settings, Connections, "Import a history"; there is no scheduled job. How titles and episodes are matched, what is written and the limits are in [history-import.md](history-import.md).

## The file

`parseCornPopExport` (`packages/domain/src/cornpop`) reads it in the browser, so the file is never uploaded. It must be at most 10 MB, have `app` `CornPop` and `schemaVersion` 1, and `shows` and `movies` with the fields metrack uses; otherwise the page says what is wrong and where. Days are taken as written, without moving them between time zones. A `ref` it does not recognise leaves the title among those that cannot be imported.

## The report

`CornPopReportBuilder` (`apps/web/src/logic/import`) works it out. Nothing is written until the user chooses rows and imports them.

- A show is found by the IMDb or TVmaze id in its `ref`, a movie by its IMDb id.
- Episodes are compared with the TVmaze list of the show, the one CornPop numbers them by. Only when TVmaze does not have the show is CornPop's own numbering checked against `totalEpisodes`.
- The `watching` and `completed` of a show are not used: the status of each season comes from its episodes. A movie is imported when it has a `watchedAt` or is `completed`, without a date in the second case if there is none.
- Favourites are only counted: metrack has none, and following a title is about release alerts.
- Titles with nothing watched are only counted.
