import { communityEntryPath, REACTION_GLYPHS } from '@metrack/domain';
import type { DueFeedback } from '../storage/repositories/DueFeedback.js';
import type { EntryTitle } from '../storage/repositories/EntryTitle.js';
import type { FeedbackItem } from '../storage/repositories/FeedbackItem.js';
import { COMMUNITY_PUSH_TEXTS } from './COMMUNITY_PUSH_TEXTS.js';
import type { CommunityPush } from './CommunityPush.js';
import type { CommunityPushTexts } from './CommunityPushTexts.js';
import { plainComment } from './plainComment.js';

export const FEEDBACK_TAG = 'community-comments';

/**
 * One notification for every comment and reaction due: the comment or the reaction itself when there is only one, and
 * how many there are otherwise. `entry` is the entry they are all on, null when they are on several; with it the
 * notification opens that entry.
 */
export function buildFeedbackPush(
  { language, items }: DueFeedback,
  entry: EntryTitle | null,
): CommunityPush {
  const texts = COMMUNITY_PUSH_TEXTS[language];
  const [first] = items;
  const name = entry && nameOf(entry, texts);
  const text =
    first && name !== null && items.length === 1
      ? describeOne(first, name, texts)
      : { title: texts.feedback, body: summarize(items, name, texts) };
  return {
    ...text,
    url:
      first && entry
        ? communityEntryPath(first.owner.handle, first.collection, first.itemId)
        : '/community',
    tag: FEEDBACK_TAG,
    image: entry?.cover ?? null,
  };
}

function nameOf({ title, season }: EntryTitle, texts: CommunityPushTexts): string {
  return season === null ? title : texts.season(title, season);
}

function describeOne(
  { kind, author, owner, body, emoji }: FeedbackItem,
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
  items: readonly FeedbackItem[],
  title: string | null,
  texts: CommunityPushTexts,
): string {
  const count = (kind: FeedbackItem['kind']) => items.filter((item) => item.kind === kind).length;
  const comments = count('comment');
  const reactions = count('reaction');
  const others = count('thread');
  const yours = [
    ...(comments > 0 ? [texts.comments(comments)] : []),
    ...(reactions > 0 ? [texts.reactions(reactions)] : []),
  ];
  return texts.list([
    ...(yours.length > 0 ? [texts.onYours(texts.list(yours), title)] : []),
    ...(others > 0 ? [texts.onOthers(texts.comments(others), title)] : []),
  ]);
}
