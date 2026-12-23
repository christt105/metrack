/** What the markdown renderer needs to turn a review into a page's HTML. */
export interface MarkdownContext {
  handle: string;
  /** Prefix for the addresses it writes; empty for pages, the site address for feeds. */
  origin: string;
  /** Where a wikilink to a file name points, when the item exists on the page. */
  /** How many levels headings move down; reviews sit under the item's own title, so they default to 1. */
  headingOffset?: number;
  /** Where a stored image is served from, given its hash; when absent, the user's public image address. */
  imagePath?: (hash: string) => string;
  /**
   * Renders a comment instead of a review: line breaks are kept, bare addresses become links, headings are bold
   * paragraphs, and images and wikilinks stay as their text.
   */
  comment?: boolean;
  linkFor: (name: string) => string | null;
}
