import type { MetadataSource } from '../../src/metadata/MetadataSource.js';
import type { ProviderMetadata } from '../../src/metadata/ProviderMetadata.js';

/** A provider that answers `answer` at once, except for a held fetch, which waits until the test lets it answer. */
export class GatedMetadataSource<T> implements MetadataSource<T> {
  private held: { answer: ProviderMetadata<T>; reached: (release: () => void) => void } | undefined;

  constructor(public answer: ProviderMetadata<T>) {}

  /** Holds the next fetch, which will answer `answer`. Resolves once it is waiting, with the function that lets it answer. */
  hold(answer: ProviderMetadata<T>): Promise<() => void> {
    return new Promise((reached) => {
      this.held = { answer, reached };
    });
  }

  async fetch(): Promise<ProviderMetadata<T>> {
    const held = this.held;
    this.held = undefined;
    if (!held) return this.answer;
    await new Promise<void>((release) => held.reached(release));
    return held.answer;
  }
}
