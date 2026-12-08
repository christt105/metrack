import type { LibraryCard } from './buildCards';

/**
 * The cards of the Continue shelf: the library cards in progress or being rewatched. A series with
 * several seasons already has one card per season, so each season being watched is its own card.
 */
export function continueCards(cards: LibraryCard[]): LibraryCard[] {
  return cards.filter((card) => card.status === 'in_progress' || card.watching);
}
