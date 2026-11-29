import type { ImageCandidate } from '@metrack/domain';

/** The candidates of one provider, in the order the provider gave them. */
export interface ImageProviderGroup {
  provider: string;
  candidates: ImageCandidate[];
}
