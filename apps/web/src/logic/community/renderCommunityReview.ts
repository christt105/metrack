import type { EntryLink } from '@metrack/domain';
import { renderMarkdown } from '@metrack/site/markdown';

/** Someone's review as sanitized HTML, whose wikilinks open that person's entries inside the app. */
export function renderCommunityReview(
  review: string,
  handle: string,
  links: readonly EntryLink[],
): string {
  return renderMarkdown(review, {
    handle,
    origin: '',
    linkFor: (name) => {
      const link = links.find((candidate) => candidate.name === name);
      return link ? `/people/${handle}/${link.collection}/${link.id}` : null;
    },
  });
}
