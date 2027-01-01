# Listy import

Imports the movie and series lists of [Listy](https://listy.is) into the library. It starts by hand in Settings, Connections, "Import a history"; there is no scheduled job. Games and books are not imported. What it shares with other importers, what it writes and the limits are in [history-import.md](history-import.md).

## The file

In Listy, export each list, or everything at once in Settings > Your data > Export all data, choosing `.listy`. Locked lists are not exported. Several `.listy` files can be chosen at once. It is JSON with `engine_version`, `appLocale` and `lists`, each with a `type` (`Movies`, `TV Shows`, `Videogames`, `Books`) and its `items`. The browser reads the files, up to 20 MB each, so they are never uploaded. Lists of other types are counted and left alone. A title in more than one list is taken once: the marked one, then the one with more ticked episodes, then the one changed last.

Dates are `d/M/yy H:mm:ss` in local time, with day and month in the order of `appLocale`, and `yyyy-MM-dd HH:mm:ss` for finished seasons. One that is missing, is in 1970 or is not possible is no date. They are the day something was marked, which is not always the day it was watched. `RATING` is the public rating of the title, not the user's, and is not imported.

Titles are identified by the TMDB id in `url`. One without it, as one added by hand, is listed as left out.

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
