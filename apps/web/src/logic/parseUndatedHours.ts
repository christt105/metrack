import { parseEntryHours } from './parseEntryHours';
import { parseHours } from './parseHours';

/**
 * Reads the undated time of an item with the formats of `parseEntryHours`. Blank or zero gives 0, which clears it;
 * anything else that is not a time gives undefined.
 */
export function parseUndatedHours(text: string): number | undefined {
  if (text.trim() === '') return 0;
  const minutes = parseEntryHours(text);
  if (minutes !== undefined) return minutes;
  return parseHours(text) === 0 ? 0 : undefined;
}
