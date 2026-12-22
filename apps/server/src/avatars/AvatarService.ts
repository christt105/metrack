import { isAvatarImageUrl, type AvatarCandidateList } from '@metrack/domain';
import type { AvatarProvider } from './AvatarProvider.js';
import type { AvatarSubject } from './AvatarSubject.js';

/** Lists the avatar candidates of a title, in the order of the providers, leaving out those that fail. */
export class AvatarService {
  constructor(private readonly providers: readonly AvatarProvider[]) {}

  async candidates(subject: AvatarSubject): Promise<AvatarCandidateList> {
    const supporting = this.providers.filter((provider) => provider.supports(subject.type));
    const answers = await Promise.allSettled(
      supporting.map((provider) => provider.candidates(subject)),
    );
    const result: AvatarCandidateList = { candidates: [], failures: [] };
    const offered = new Set<string>();
    for (const [index, answer] of answers.entries()) {
      if (answer.status === 'rejected') {
        const error: unknown = answer.reason;
        result.failures.push({
          provider: supporting[index]!.name,
          error: error instanceof Error ? error.message : String(error),
        });
        continue;
      }
      for (const candidate of answer.value) {
        if (offered.has(candidate.url) || !isAvatarImageUrl(candidate.url)) continue;
        offered.add(candidate.url);
        result.candidates.push(candidate);
      }
    }
    return result;
  }
}
