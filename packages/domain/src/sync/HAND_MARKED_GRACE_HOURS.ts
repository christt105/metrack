/**
 * How many hours an item marked as played with no playback of the account waits for its playback before a sync treats
 * it as marked by hand. Jellyfin marks an item as played during its credits, while Jellystat records the playback only
 * when the session closes, minutes later.
 */
export const HAND_MARKED_GRACE_HOURS = 6;
