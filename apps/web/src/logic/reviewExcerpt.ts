const LIMIT = 220;

/** The start of a review as plain text: Markdown marks and images dropped, cut at a word. */
export function reviewExcerpt(review: string): string {
  const plain = review
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[\[([^\]|]*\|)?([^\]]*)\]\]/g, '$2')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[*_`#>~]+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (plain.length <= LIMIT) return plain;
  const cut = plain.slice(0, LIMIT);
  const space = cut.lastIndexOf(' ');
  return `${(space > LIMIT / 2 ? cut.slice(0, space) : cut).trimEnd()}…`;
}
