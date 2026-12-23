import type { ActivityCollection } from '@metrack/domain';

/** A comment a user wrote on an entry of `ownerId`. */
export interface ExportedComment {
  id: number;
  ownerId: number;
  collection: ActivityCollection;
  itemId: number;
  body: string;
  createdAt: string;
  editedAt: string | null;
}
