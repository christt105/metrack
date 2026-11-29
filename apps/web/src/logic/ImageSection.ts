import type { ImageCandidate } from '@metrack/domain';

/** What the picker shows for one provider: the candidates that pass the language filter and the error when it failed. */
export interface ImageSection {
  provider: string;
  candidates: ImageCandidate[];
  failure: string | null;
}
