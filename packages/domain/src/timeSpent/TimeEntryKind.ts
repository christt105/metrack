export const TIME_ENTRY_KINDS = ['videogame', 'book'] as const;

/** The media types a user logs time entries on. */
export type TimeEntryKind = (typeof TIME_ENTRY_KINDS)[number];
