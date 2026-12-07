import type { CatalogVersionSource } from '../../src/site/CatalogVersionSource.js';

/** A catalog version that never moves, for tests that do not read the library list. */
export const NO_CATALOG_VERSION: CatalogVersionSource = { current: async () => 0 };
