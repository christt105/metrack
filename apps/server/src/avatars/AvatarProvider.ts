import type { AvatarCandidate, AvatarTitleType } from '@metrack/domain';
import type { AvatarSubject } from './AvatarSubject.js';

/** A source of avatar candidates. */
export interface AvatarProvider {
  readonly name: AvatarCandidate['provider'];
  supports(type: AvatarTitleType): boolean;
  candidates(subject: AvatarSubject): Promise<AvatarCandidate[]>;
}
