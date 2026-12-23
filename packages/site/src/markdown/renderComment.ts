import { renderMarkdown } from './renderMarkdown.js';

/** Someone's comment as HTML, the same in the app and on the public pages. Raw HTML is escaped. */
export function renderComment(body: string): string {
  return renderMarkdown(body, { handle: '', origin: '', comment: true, linkFor: () => null });
}
