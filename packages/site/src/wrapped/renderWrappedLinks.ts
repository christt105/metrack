import { escapeHtml } from '@metrack/export';
import type { Library } from '../Library.js';
import { wrappedPath } from '../sitePaths.js';

/** The links to the summaries of the given years, newest first, for the statistics page; empty without years. */
export function renderWrappedLinks(library: Library, years: readonly number[]): string {
  if (years.length === 0) return '';
  const { wrapped } = library.messages;
  const links = [...years]
    .sort((a, b) => b - a)
    .map(
      (year) =>
        `<a class="chip chip-link" href="${escapeHtml(wrappedPath(library.handle, year))}">${escapeHtml(wrapped.link(year))}</a>`,
    )
    .join('');
  return `<section class="stats-section wrapped-links"><h2 class="section-title">${escapeHtml(wrapped.linksTitle)}</h2><div class="chips">${links}</div></section>`;
}
