import { communityEntryPath, REACTION_GLYPHS } from '@metrack/domain';
import type { EntryTitle } from '../storage/repositories/EntryTitle.js';
import { COMMUNITY_PUSH_TEXTS } from './COMMUNITY_PUSH_TEXTS.js';
import type { CommunityPush } from './CommunityPush.js';
import type { CommunityPushTexts } from './CommunityPushTexts.js';
import type { FeedbackNews } from './FeedbackNews.js';
import { plainComment } from './plainComment.js';

export const FEEDBACK_TAG = 'community-comments';

/**
 * One notification for every comment and reaction due: the comment or the reaction itself when there is only one, and
 * how many there are otherwise. It opens the entry when they are all on the same one.
 */
export function buildFeedbackPush(news: FeedbackNews): CommunityPush {
  const { language, entry, only } = news;
  const texts = COMMUNITY_PUSH_TEXTS[language];
  const name = entry && nameOf(entry, texts);
  const { title, body } =
    only && name !== null
      ? describeOne(only, name, texts)
      : { title: texts.feedback, body: summarize(news, name, texts) };
  return {
    title,
    body,
    options: {
      url: entry ? communityEntryPath(entry.handle, entry.collection, entry.itemId) : '/community',
      tag: FEEDBACK_TAG,
      ...(entry?.cover ? { imageUrl: entry.cover } : {}),
    },
  };
}

function nameOf({ title, season }: EntryTitle, texts: CommunityPushTexts): string {
  return season === null ? title : texts.season(title, season);
}

function describeOne(
  { kind, author, owner, body, emoji }: NonNullable<FeedbackNews['only']>,
  title: string,
  texts: CommunityPushTexts,
): { title: string; body: string } {
  if (emoji !== null) {
    return {
      title: texts.reacted(author.name, REACTION_GLYPHS[emoji], title),
      body: texts.reactedBody,
    };
  }
  return {
    title:
      kind === 'thread'
        ? texts.commentedThread(author.name, title, author.id === owner.id ? null : owner.name)
        : texts.commented(author.name, title),
    body: texts.quote(plainComment(body ?? '')),
  };
}

function summarize(
  { comments, reactions, threads }: FeedbackNews,
  title: string | null,
  texts: CommunityPushTexts,
): string {
  const yours = [
    ...(comments > 0 ? [texts.comments(comments)] : []),
    ...(reactions > 0 ? [texts.reactions(reactions)] : []),
  ];
  return texts.list([
    ...(yours.length > 0 ? [texts.onYours(texts.list(yours), title)] : []),
    ...(threads > 0 ? [texts.onOthers(texts.comments(threads), title)] : []),
  ]);
}
