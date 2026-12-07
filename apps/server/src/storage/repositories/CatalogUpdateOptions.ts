/** How an `updateCatalog` guards against writes made since its caller read the row. */
export interface CatalogUpdateOptions<T> {
  /**
   * The entity as the caller read it (as `get` returns it) when it computed the patch. The write happens only when
   * no catalog field it holds has changed since; otherwise it throws `CatalogConflictError` and writes nothing.
   * Changes to the user's own entry and overrides do not count.
   */
  expected?: Partial<T>;
}
