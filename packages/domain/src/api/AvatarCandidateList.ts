import type { AvatarCandidate } from './AvatarCandidate.js';

/** Candidates from every provider that answered, and the providers that did not. */
export interface AvatarCandidateList {
  candidates: AvatarCandidate[];
  failures: { provider: string; error: string }[];
}
