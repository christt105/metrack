import type {
  Collection,
  CommunityEntry,
  CommunityFeed,
  CommunityPerson,
  CommunityProfile,
  EntryComment,
  ReactionEmoji,
  TitleFriend,
} from '@metrack/domain';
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

  /** The people the caller follows who have a title, with how far they are or what they made of it. */
  titleFriends(collection: Collection, id: number): Promise<TitleFriend[]> {
    return this.transport.request('GET', `/community/titles/${collection}/${id}/friends`);
  }

  follow(userId: number, following: boolean): Promise<void> {
    return this.transport.request(following ? 'PUT' : 'DELETE', `/community/follows/${userId}`);
  }

  /** Turns the notifications about the activity of someone the caller follows on or off. */
  setNotify(userId: number, notify: boolean): Promise<void> {
    return this.transport.request('PUT', `/community/follows/${userId}`, { notify });
  }

  entry(handle: string, collection: Collection, id: number): Promise<CommunityEntry> {
    return this.transport.request('GET', entryPath(handle, collection, id));
  }

  comment(handle: string, collection: Collection, id: number, body: string): Promise<EntryComment> {
    return this.transport.request('POST', `${entryPath(handle, collection, id)}/comments`, {
      body,
    });
  }

  editComment(id: number, body: string): Promise<EntryComment> {
    return this.transport.request('PATCH', `/community/comments/${id}`, { body });
  }

  deleteComment(id: number): Promise<void> {
    return this.transport.request('DELETE', `/community/comments/${id}`);
  }

  /** Leaves the caller's only reaction to an entry, or takes it away with null. */
  react(
    handle: string,
    collection: Collection,
    id: number,
    emoji: ReactionEmoji | null,
  ): Promise<void> {
    const path = `${entryPath(handle, collection, id)}/reaction`;
    return emoji === null
      ? this.transport.request('DELETE', path)
      : this.transport.request('PUT', path, { emoji });
  }
}

function entryPath(handle: string, collection: Collection, id: number): string {
  return `/community/users/${encodeURIComponent(handle)}/${collection}/${id}`;
}
