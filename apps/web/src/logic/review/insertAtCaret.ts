import type { CaretInsertion } from './CaretInsertion';

/**
 * Inserts blocks at the caret, replacing any selection, each in its own paragraph (dropping the spaces
 * around the caret), and returns the new text with the caret placed right after the last block.
 */
export function insertAtCaret(
  text: string,
  start: number,
  end: number,
  blocks: string[],
): CaretInsertion {
  const from = Math.max(0, Math.min(start, text.length));
  const to = Math.max(from, Math.min(end, text.length));
  const before = text.slice(0, from).replace(/[ \t]+$/, '');
  const after = text.slice(to).replace(/^[ \t]+/, '');
  const lead =
    before === '' ? '' : before.endsWith('\n\n') ? '' : before.endsWith('\n') ? '\n' : '\n\n';
  const trail =
    after === '' ? '' : after.startsWith('\n\n') ? '' : after.startsWith('\n') ? '\n' : '\n\n';
  const inserted = `${lead}${blocks.join('\n\n')}`;
  return { text: `${before}${inserted}${trail}${after}`, caret: before.length + inserted.length };
}
