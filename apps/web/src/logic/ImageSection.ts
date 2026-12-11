import type { ImageCandidate } from '@metrack/domain';

/**
 * What the picker shows for one provider: the candidates that pass the language filter and the error when it failed.
 * `baseGame` sections hold the images of the base game of a DLC, offered as an alternative.
 */
export interface ImageSection {
  provider: string;
  baseGame: boolean;
  candidates: ImageCandidate[];
  failure: string | null;
}
