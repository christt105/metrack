/** The card index after moving `step` cards, kept inside the story; `null` when it would leave it. */
export function storyStep(index: number, step: number, count: number): number | null {
  const next = index + step;
  return next < 0 || next >= count ? null : next;
}
