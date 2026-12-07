/**
 * A catalog write found the row changed since its caller read it, so it wrote nothing rather than revert that
 * change. The caller can read the row again and decide anew.
 */
export class CatalogConflictError extends Error {
  constructor(
    readonly table: string,
    readonly id: number,
  ) {
    super(`The ${table} ${id} changed while it was being updated, so nothing was written`);
    this.name = 'CatalogConflictError';
  }
}
