import type { SearchableType, SearchResult } from '@metrack/domain';
import type { TitleProvider } from './TitleProvider.js';
import type { TmdbMultiSearch } from './TmdbMultiSearch.js';

export class TitleProviders {
  private readonly byType = new Map<SearchableType, TitleProvider>();
  private multi: TmdbMultiSearch | undefined;

  register(provider: TitleProvider): void {
    this.byType.set(provider.type, provider);
  }

  registerMulti(multi: TmdbMultiSearch): void {
    this.multi = multi;
  }

  get(type: SearchableType): TitleProvider | undefined {
    return this.byType.get(type);
  }

  /** Movies and series for one text: a single provider request when there is a multi search, else one per type. */
  async searchAll(query: string): Promise<SearchResult[] | undefined> {
    if (this.multi) return this.multi.search(query);
    const providers = [this.byType.get('movie'), this.byType.get('series')].filter(
      (provider) => provider !== undefined,
    );
    if (providers.length === 0) return undefined;
    return (await Promise.all(providers.map((provider) => provider.search(query, null)))).flat();
  }
}
