/** Reads the catalog version, which grows whenever a write changes what a shared catalog row shows. */
export interface CatalogVersionSource {
  current(): Promise<number>;
}
