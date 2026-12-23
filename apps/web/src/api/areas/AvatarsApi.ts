import type { AvatarCandidateList, AvatarTitleType } from '@metrack/domain';
import { buildQueryString } from '../buildQueryString';
import type { HttpTransport } from '../HttpTransport';

export class AvatarsApi {
  constructor(private readonly transport: HttpTransport) {}

  candidates(type: AvatarTitleType, id: number): Promise<AvatarCandidateList> {
    return this.transport.request('GET', `/avatar-candidates${buildQueryString({ type, id })}`);
  }
}
