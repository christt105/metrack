/** The vault file name a wikilink points at, from what is between its brackets: no folders, no `.md`, no alias. */
export function wikilinkName(inner: string): string {
  const pipe = inner.indexOf('|');
  const target = pipe < 0 ? inner : inner.slice(0, pipe);
  return (target.split('/').at(-1) ?? target).replace(/\.md$/, '');
}
