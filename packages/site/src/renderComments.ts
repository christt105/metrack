import { REACTION_EMOJIS, REACTION_GLYPHS, communityEntryPath } from '@metrack/domain';
import { escapeHtml } from '@metrack/export';
import type { Library } from './Library.js';
import type { PublicEntry } from './PublicEntry.js';
import { assetPath, commentsPath } from './sitePaths.js';

/**
 * The fixed slot the page script fills with the comments and reactions of an entry, and the link to leave one in
 * the app. It never holds a comment, so the cached page stays the same when people write.
 */
export function renderComments(library: Library, entry: PublicEntry): string {
  const { handle, messages } = library;
  const { title, edited, write, reactions } = messages.comments;
  const source = escapeHtml(commentsPath(handle, entry.kind, entry.id));
  const app = escapeHtml(communityEntryPath(handle, entry.kind, entry.id));
  const counts = REACTION_EMOJIS.map(
    (emoji) =>
      `<li class="pill" data-reaction="${emoji}" hidden><span role="img" aria-label="${escapeHtml(reactions[emoji])}">${REACTION_GLYPHS[emoji]}</span> <span class="reaction-count"></span></li>`,
  ).join('');
  return `<section class="comments detail-section" data-src="${source}" data-edited="${escapeHtml(edited)}" data-avatar="${assetPath('default-avatar.svg')}"><h2 class="section-title">${escapeHtml(title)}</h2><ul class="reactions pills" hidden>${counts}</ul><ol class="comment-list" hidden></ol><a class="chip chip-link" href="${app}">${escapeHtml(write)}</a></section>`;
}
