/** What is left of an item after a request that did not finish it. */
export interface BatchRemainder<Item> {
  item: Item;
  /** False when the server did not get to it at all. */
  moved: boolean;
}
