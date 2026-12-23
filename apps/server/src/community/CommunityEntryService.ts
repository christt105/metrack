import {
  COMMENT_LIMITS,
  communityDay,
  normalizeComment,
  type CommunityEntry,
  type EntryComment,
  type PublicComments,
  type ReactionEmoji,
} from '@metrack/domain';
import { entryDetail, renderComment } from '@metrack/site';
import { ApiError } from '../api/ApiError.js';
import { loadItemLibrary } from '../site/loadItemLibrary.js';
import type { PublicSiteSources } from '../site/PublicSiteSources.js';
import type { EntryAddress } from '../storage/repositories/EntryAddress.js';
import type { EntryThread } from '../storage/repositories/EntryThread.js';
import type { EntryThreadRepository } from '../storage/repositories/EntryThreadRepository.js';
import type { PublicProfileRepository } from '../storage/repositories/PublicProfileRepository.js';
import type { StoredComment } from '../storage/repositories/StoredComment.js';
import type { UserScope } from '../users/UserScope.js';

const HOUR = 60 * 60 * 1000;

/** The entries others can see, with their comments and reactions. A hidden entry is always a 404. */
export class CommunityEntryService {
  constructor(
    private readonly threads: EntryThreadRepository,
    private readonly sources: PublicSiteSources,
    private readonly profiles: PublicProfileRepository,
    private readonly scope: UserScope,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async entry(viewer: number, address: EntryAddress): Promise<CommunityEntry> {
    const { owner, language, comments, reactions, myReaction } = await this.thread(viewer, address);
    const { collection, itemId } = address;
    const library = await loadItemLibrary(
      this.sources,
      this.profiles,
      this.scope,
      owner.id,
      owner.handle,
      collection,
      itemId,
      language,
    );
    const detail = library && entryDetail(library, collection, itemId);
    if (!detail) throw ApiError.notFound();
    return { ...detail, person: owner, comments, reactions, myReaction };
  }

  async publicComments(address: EntryAddress): Promise<PublicComments> {
    const { comments, reactions } = await this.thread(null, address);
    return {
      comments: comments.map(({ author, body, createdAt, editedAt }) => ({
        author,
        html: renderComment(body),
        day: communityDay(createdAt),
        edited: editedAt !== null,
      })),
      reactions,
    };
  }

  async comment(author: number, address: EntryAddress, text: string): Promise<EntryComment> {
    const body = checkedBody(text);
    const now = this.now();
    const id = await this.threads.addComment(
      author,
      address,
      body,
      now.toISOString(),
      new Date(now.getTime() - HOUR).toISOString(),
    );
    if (id === undefined) {
      if (!(await this.threads.isVisible(address))) throw ApiError.notFound();
      throw new ApiError(
        429,
        'comment_limit',
        `You can write at most ${COMMENT_LIMITS.perHour} comments an hour`,
      );
    }
    return (await this.stored(author, id)).comment;
  }

  async editComment(viewer: number, id: number, text: string): Promise<EntryComment> {
    const body = checkedBody(text);
    const stored = await this.stored(viewer, id);
    if (stored.authorId !== viewer) {
      throw ApiError.forbidden('not_comment_author', 'Only its author can edit a comment');
    }
    const editedAt = this.now().toISOString();
    if (!(await this.threads.editComment(stored, body, editedAt))) throw ApiError.notFound();
    return { ...stored.comment, body, editedAt };
  }

  async deleteComment(viewer: number, id: number): Promise<void> {
    const stored = await this.stored(viewer, id);
    if (!stored.comment.removable) {
      throw ApiError.forbidden(
        'not_comment_author',
        'Only its author or the owner of the entry can delete a comment',
      );
    }
    if (!(await this.threads.deleteComment(viewer, stored))) throw ApiError.notFound();
  }

  async react(author: number, address: EntryAddress, emoji: ReactionEmoji): Promise<void> {
    const createdAt = this.now().toISOString();
    if (!(await this.threads.setReaction(author, address, emoji, createdAt))) {
      throw ApiError.notFound();
    }
  }

  async unreact(author: number, address: EntryAddress): Promise<void> {
    if (!(await this.threads.isVisible(address))) throw ApiError.notFound();
    await this.threads.clearReaction(author, address);
  }

  private async thread(viewer: number | null, address: EntryAddress): Promise<EntryThread> {
    const thread = await this.threads.thread(viewer, address);
    if (!thread) throw ApiError.notFound();
    return thread;
  }

  private async stored(viewer: number, id: number): Promise<StoredComment> {
    const stored = await this.threads.comment(viewer, id);
    if (!stored) throw ApiError.notFound();
    return stored;
  }
}

function checkedBody(text: string): string {
  const body = normalizeComment(text);
  if (body === null) {
    throw ApiError.badRequest(
      'invalid_comment',
      `A comment needs between 1 and ${COMMENT_LIMITS.characters} characters`,
    );
  }
  return body;
}
