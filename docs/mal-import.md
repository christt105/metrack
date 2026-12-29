# MyAnimeList import

Imports the anime list a user exports from MyAnimeList into their library: watched episodes, status, dates and rating of each season and movie. It starts by hand in Settings, Connections, "Import a history"; there is no scheduled job. What it shares with other importers, what it writes and the limits are in [history-import.md](history-import.md).

## The file

The export of [myanimelist.net/panel.php?go=export](https://myanimelist.net/panel.php?go=export), which needs being signed in there and which the page links to, as it is downloaded (`.xml.gz`) or unpacked (`.xml`). The browser reads it, so the file is never uploaded: the server only gets TMDB ids, and the names of the titles the table lacks. `readMalFile` unpacks it with `DecompressionStream`, tells gzip by its first bytes, and stops at 5 MB as downloaded or 25 MB unpacked. `parseMalExport` refuses a document type or entity declaration before parsing with `DOMParser`, and `readMalEntries` (`packages/domain/src/mal`) checks every field it uses and says where one is wrong.

`0000-00-00` is no date. A date without a whole day (`2020-00-00`), in the future, or a start after its finish is left empty and counted. Rewatches, comments and tags are only counted: the file has no dates for the first, and metrack does not import the other two.

## Finding titles on TMDB

`apps/web/src/assets/animeTmdb.json` says which TMDB movie, or series with its season and the episodes before it, each MyAnimeList id is. It is a static file of the web app, fetched only when a file is chosen on this page. The table decides, not the type MyAnimeList gives: some of its movies are episodes of a series on TMDB, and some ONA are movies.

A title the table lacks is searched on TMDB by its name, without endings such as `2nd Season` or `Part 2`, and only among animated titles. It is listed apart and not selected, for the user to confirm, and its episodes are placed only when it has exactly as many as the season its name gives, or as the whole series when it names none.

### The table

It is [Fribb/anime-lists](https://github.com/Fribb/anime-lists) cut down to those ids by `reduceAnimeLists`, and stays under its licence, the ODbL 1.0 (see [THIRD_PARTY.md](../THIRD_PARTY.md)). To bring it up to date, run this from the repo root and commit the file:

```sh
npm run build:anime-table -w @metrack/web
```

Entries without one certain place are left out of it, so they are searched by name: those that are several movies, those whose offset only TheTVDB has, and those that share a movie or the start of the same season.

## Placing episodes

MyAnimeList says how many episodes were watched, not which ones or when. The first ones of the entry, after its offset, are imported with an unknown date (`placeMalEntry`).

A count that happens to match proves little, so an entry can only cover what goes from its place to where the next entry of the series starts in the table, whether or not the user has that one.

- An entry with as many episodes as its season has there goes in it. If the season has more, and they are not dated after today, it is left out: an extra or recap episode on TMDB would move the others.
- One that has no season in the table counts through all of them (absolute numbering). It is spread over the TMDB seasons in order only when its count is that of the whole series up to the next entry. The same goes for one longer than its season.
- An entry watched to the end that is longer than its season, without agreeing with what follows, still fills it, and the rest is left out.
- Any other is left out whole, and so is a long series still airing without a season in the table, because MyAnimeList gives no count for it. When it has a season, the first episodes of it are used.
- No episode of a title found by name goes where the table has another entry.
- Specials (season 0) are left out, since metrack does not track them, and so are two entries that claim the same episodes.
- For a user who follows an episode group, the episodes are found in it by their TMDB id.

Everything left out is listed with the reason.

## Seasons, status and rating

Entries that fall in the same TMDB season are joined (`joinMalEntries`): their episodes add up, with the earliest start, the latest finish and the status of the last one started. An entry spread over several seasons gives its start to the first, its finish and status to the last one reached, and its score to all of them.

| MyAnimeList   | metrack                                                                            |
| ------------- | ---------------------------------------------------------------------------------- |
| Watching      | in progress                                                                        |
| Completed     | completed, once every episode of the TMDB season is watched; in progress otherwise |
| On-Hold       | paused, unless every episode is watched                                            |
| Dropped       | dropped                                                                            |
| Plan to Watch | planned                                                                            |

Only a completed season or movie takes the finish date, and only one that was started takes the start.

Scores become ratings with `ratingFromMal`: 10 is 7; 9 and 8 are 6; 7 is 5; 6 and 5 are 4; 4 is 3; 3 and 2 are 2; 1 is 1; and 0 is no rating. Joined entries use the mean of their scores, without the unscored ones, rounded half up before converting.
