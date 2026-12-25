/**
 * Of the given seasons, the completed ones of a user whose complete catalog has an episode dated after today, or
 * after the day the catalog was fetched. Binds the user id, the season ids as one JSON array and today.
 */
export const AWAITING_SEASON_IDS_SQL = `SELECT e.season_id FROM season_entry e
  JOIN season_episodes c ON c.season_id = e.season_id
  WHERE e.user_id = ? AND e.season_id IN (SELECT value FROM json_each(?))
    AND e.status = 'completed' AND c.complete = 1
    AND EXISTS (SELECT 1 FROM json_each(c.episodes) j
      WHERE json_extract(j.value, '$.airDate') > min(?, substr(c.fetched_at, 1, 10)))`;
