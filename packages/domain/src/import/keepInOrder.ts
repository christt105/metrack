/** The length of the longest increasing run of values, not necessarily adjacent, that ends at each one. */
function runLengths(values: readonly number[]): number[] {
  const smallestEnd: number[] = [];
  return values.map((value) => {
    let low = 0;
    let high = smallestEnd.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if ((smallestEnd[middle] as number) < value) low = middle + 1;
      else high = middle;
    }
    smallestEnd[low] = value;
    return low + 1;
  });
}

/**
 * Leaves out the items that break the increasing order of `valueOf`, whose values are all different. When it could be
 * one item or another that breaks it, all of them are left out.
 */
export function keepInOrder<T>(items: readonly T[], valueOf: (item: T) => number): T[] {
  const values = items.map(valueOf);
  const before = runLengths(values);
  const after = runLengths(values.map((value) => -value).reverse()).reverse();
  const longest = before.reduce((most, length) => Math.max(most, length), 0);
  const fits = before.map((length, i) => length + (after[i] as number) - 1 === longest);
  const rivals = new Map<number, number>();
  before.forEach((length, i) => {
    if (fits[i]) rivals.set(length, (rivals.get(length) ?? 0) + 1);
  });
  return items.filter((_, i) => fits[i] && rivals.get(before[i] as number) === 1);
}
