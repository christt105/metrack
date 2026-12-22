/** When the user took a series off the next-episode list and when they pinned it; null for what was never done. */
export interface NextMarks {
  hiddenAt: string | null;
  pinnedAt: string | null;
}
