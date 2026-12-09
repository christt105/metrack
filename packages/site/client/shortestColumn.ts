/** The index of the first shortest column. */
export function shortestColumn(heights: readonly number[]): number {
  let best = 0;
  for (let i = 1; i < heights.length; i++) {
    if (heights[i]! < heights[best]!) best = i;
  }
  return best;
}
