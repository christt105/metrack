/** The statuses a title can be added with: not started yet, being watched or played, or already finished. */
export const STARTING_STATUSES = ['planned', 'in_progress', 'completed'] as const;

export type StartingStatus = (typeof STARTING_STATUSES)[number];
