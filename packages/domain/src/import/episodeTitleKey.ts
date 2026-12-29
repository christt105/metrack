/** Words that only say which episode it is, or that it has no title yet. */
const GENERIC = new Set(
  (
    'episode ep part pt chapter season series volume vol number no week day night ' +
    'special finale final premiere tba tbd tbc untitled unknown title to be announced determined ' +
    'one two three four five six seven eight nine ten eleven twelve ' +
    'first second third fourth fifth sixth seventh eighth ninth tenth ' +
    'i ii iii iv v vi vii viii ix x xi xii the a an of and'
  ).split(' '),
);
const NUMBER = /^([a-z]?\d+[a-z]{0,2}|s\d+e\d+)$/;

/**
 * The form in which two titles of an episode are compared: no case, accents, punctuation or leading article. Null for
 * a missing title and for a generic one ("Episode 5"), which says nothing about which episode it is.
 */
export function episodeTitleKey(title: string | null): string | null {
  const words = (title ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f'’]/g, '')
    .normalize('NFC')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .split(/[^\p{L}\p{M}\p{N}]+/u)
    .filter((word) => word !== '');
  if (words.every((word) => GENERIC.has(word) || NUMBER.test(word))) return null;
  return words.join(' ').replace(/^(the|a|an) /, '');
}
