const NUMBERS = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const SPELLED = new RegExp(`\\b(${NUMBERS.join('|')})\\b`, 'gi');

/** A title with its numbers from one to ten written with digits, as IGDB writes "Episode 2" for "Episode Two". */
export function spelledNumbersAsDigits(title: string): string {
  return title.replace(SPELLED, (word) => String(NUMBERS.indexOf(word.toLowerCase()) + 1));
}
