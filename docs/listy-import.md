# Listy import

Imports the movie, series, game and book lists of [Listy](https://listy.is) into the library. It starts by hand in Settings, Connections, "Import a history"; there is no scheduled job. What it shares with other importers, what it writes and the limits are in [history-import.md](history-import.md).

## The file

In Listy, export each list, or everything at once in Settings > Your data > Export all data, choosing `.listy`. Locked lists are not exported. Several `.listy` files can be chosen at once. It is JSON with `engine_version`, `appLocale` and `lists`, each with a `type` (`Movies`, `TV Shows`, `Videogames`, `Books`) and its `items`. The browser reads the files, up to 20 MB each, so they are never uploaded. Lists of other types are counted and left alone. A title in more than one list is taken once: the marked one, then the one with more ticked episodes, then the one changed last. Games and books are the same one when they have the same IMDb or Goodreads id, or else the same title, year and author.

Dates are `d/M/yy H:mm:ss` in local time, with day and month in the order of `appLocale`, and `yyyy-MM-dd HH:mm:ss` for finished seasons. One that is missing, is in 1970 or is not possible is no date. They are the day something was marked, which is not always the day it was watched. `RATING` is the public rating of the title, not the user's, and is not imported.

Movies and series are identified by the TMDB id in `url`. One without it, as one added by hand, is listed as left out.

## Movies

A marked movie is completed on its `dateDone`, or with no date. An unmarked one is planned.

## Series

A series with episode strings (`SEASON_EPISODES_COMPLETION<n>`, one `0` or `1` per episode) brings the ticked episodes, on the day of `SEASON_COMPLETED_AT<n>` or with no date.

A series marked as a whole, with no ticked episode, stands for every regular episode aired by its `dateDone`, dated that day. Without `dateDone`, those aired by `dateUpdated`, with no date. Specials and episodes without an air date are left out. The preview says which series are deduced this way. TMDB's seasons are used, so the season numbers of Listy do not matter here.

A series marked with episode strings that have no `1` counts as marked as a whole.

A series with nothing ticked and not marked is planned: its first regular season, with no dates or rating. One already in the library stays as it is.

### Season numbers

The `<n>` of the `SEASON_*` keys is the place of the season in Listy's list, not its number. Listy does not document this; the rule comes from looking at exports:

- When the first place is the specials (by its title) or is missing, the season is `n - 1`; otherwise it is `n`.
- The TMDB season is only used when it has exactly as many episodes as the string, which are then its episodes in order, whatever numbers TMDB gives them.
- TMDB's seasons have to be numbered from 1 up to that one.
- When the first place is not known as the specials and the list is longer than TMDB's, it may start with specials under another name, so nothing of the series is placed.

An episode without a certain place is listed with the reason and not imported; specials are never imported.

## Games and books

A marked game or book is completed with `dateDone` as its finish date, or with no date, and no start date. An unmarked one is planned. Nothing else comes: `RATING` is the public rating and Listy keeps no hours.

Listy only gives an IMDb id for a game and a Goodreads id for a book, which metrack uses for neither, so both are looked up by name:

- Games on IGDB by title and year (`DATE`), which needs `IGDB_CLIENT_ID` and `IGDB_CLIENT_SECRET`. Without them every game is listed as left out.
- Books on Open Library by title, author (`AUTHOR`) and year (`YEAR`). Hardcover is only a source of covers in metrack and is not searched.

A match is sure only when one single title has the same name (ignoring case, accents and punctuation), the same year and, for a book, the same author, among what the provider finds and what the library has. Two with the same name and year are not sure, and neither is a game whose other edition (remaster, definitive edition and the like) is already in the library. Everything else found is listed apart under the titles to confirm, not selected. A game without a year or a book without an author is listed as left out, and so is a title nothing is found for. When the closest match is not sure and is already in the library with nothing to change, it is listed to be checked by hand.

Several titles can be matched to the same game or book. Only one keeps it: a sure one over a doubtful one, then one with something to write over one without, then the first. The others are listed as left out, so every title of the lists shows somewhere.

Open Library dates a work by its first publication, so a book for which Listy gives the year of another edition is not sure.

### What the library already has

A game or book of the library is matched by its IGDB or Open Library id, or by its title (and author) when it was added by hand. The [common rule](history-import.md#what-it-writes) applies: one only planned takes what Listy says, any other keeps its status and only gets the dates it lacks.

Games have one exception, for the ones a [Steam import](steam-import.md) leaves: a marked game that is paused or in progress with no finish date becomes completed, and the preview shows the change before anything is written. Its start date, time spent, achievements, rating and review are not touched, and a dropped or completed game keeps its status. In the other order, a Steam import after this one finds the game by its Steam app id or IGDB id and only raises its time.

### DLC

A DLC or expansion is a game of its own, linked to its base game when IGDB names one and the library has it, whichever of the two is imported first. A base game the lists do not name is never added.

### Artwork

New games are added with their artwork linked and archived afterwards, as by the [Steam import](steam-import.md#artwork). New books are added with the Open Library cover linked. The page then asks for both to be copied (`POST /api/import/artwork`); the server goes on with the games on its own, and a book cover that was not copied stays linked. A request for covers that fails is not an error of the import: the page only says some are still to be copied.
