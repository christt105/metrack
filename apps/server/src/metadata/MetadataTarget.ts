import type { CatalogUpdateOptions } from '../storage/repositories/CatalogUpdateOptions.js';
import type { Lifecycle } from './Lifecycle.js';
import type { MetadataSource } from './MetadataSource.js';

export interface MetadataTarget<T extends { id: number }> {
  repository: {
    get(id: number): Promise<T | undefined>;
    pinCatalogValues(id: number, patch: Partial<Omit<T, 'id'>>): Promise<string[]>;
    updateCatalog(
      id: number,
      patch: Partial<Omit<T, 'id'>>,
      options?: CatalogUpdateOptions<T>,
    ): Promise<T>;
  };
  source: MetadataSource<T>;
  lifecycle(entity: T): Lifecycle;
}
