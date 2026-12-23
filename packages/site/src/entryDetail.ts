import { COLLECTION_OF_MEDIA_TYPE, type EntryDetail, type RelatedEntry } from '@metrack/domain';
import { entryBySlug } from './entryBySlug.js';
import { findEntry } from './findEntry.js';
import { imageSrc } from './imageSrc.js';
import type { Library } from './Library.js';
import type { PublicEntry } from './PublicEntry.js';
import type { PublicKind } from './PublicKind.js';
import { relatedEntries } from './relatedEntries.js';
import { reviewLinkNames } from './reviewLinkNames.js';

/** What the page of one item shows, as data, or null when it is not shown. */
export function entryDetail(library: Library, kind: PublicKind, id: number): EntryDetail | null {
  const entry = findEntry(library, kind, id);
  if (!entry) return null;
  const linked = entryBySlug(library);
  const related = relatedEntries(library, entry);
  return {
    ...summary(library, entry),
    banner: imageSrc(entry.banner, library.handle, 'banner'),
    finishedAt: entry.finishedAt,
    rewatches: entry.rewatches,
    review: entry.review?.trim() ? entry.review : null,
    links: reviewLinkNames(entry.review).flatMap((name) => {
      const target = linked(name);
      return target
        ? [{ name, collection: COLLECTION_OF_MEDIA_TYPE[target.kind], id: target.id }]
        : [];
    }),
    related: related && {
      kind: related.kind,
      entries: related.entries.map((other) => summary(library, other)),
    },
  };
}

function summary(library: Library, entry: PublicEntry): RelatedEntry {
  return {
    collection: COLLECTION_OF_MEDIA_TYPE[entry.kind],
    id: entry.id,
    title: entry.title,
    cover: imageSrc(entry.cover, library.handle, 'cover'),
    status: entry.status,
    rating: entry.rating,
  };
}
