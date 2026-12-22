import type { CommunityFeed, CommunityPerson, CommunityProfile } from '@metrack/domain';
import type { HttpTransport } from '../HttpTransport';

export class CommunityApi {
  constructor(private readonly transport: HttpTransport) {}

  feed(from?: string): Promise<CommunityFeed> {
    return this.transport.request(
      'GET',
      `/community/feed${from ? `?from=${encodeURIComponent(from)}` : ''}`,
    );
  }

  people(): Promise<CommunityPerson[]> {
    return this.transport.request('GET', '/community/users');
  }

  profile(handle: string, from?: string): Promise<CommunityProfile> {
    return this.transport.request(
      'GET',
      `/community/users/${encodeURIComponent(handle)}${from ? `?from=${encodeURIComponent(from)}` : ''}`,
    );
  }

  follow(userId: number, following: boolean): Promise<void> {
    return this.transport.request(following ? 'PUT' : 'DELETE', `/community/follows/${userId}`);
  }
}
