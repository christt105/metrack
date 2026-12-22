import type { ReviewDraft } from './ReviewDraft';
import { stripUploadMarkers } from './uploadMarker';

/** Unsaved reviews kept in the device storage, one per user and item. Storage failures are ignored. */
export class ReviewDrafts {
  constructor(
    private readonly storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null,
    private readonly now: () => Date = () => new Date(),
  ) {}

  read(key: string): ReviewDraft | null {
    try {
      const parsed: unknown = JSON.parse(this.storage?.getItem(key) ?? 'null');
      if (typeof parsed !== 'object' || parsed === null) return null;
      const { text, savedAt } = parsed as Record<string, unknown>;
      return typeof text === 'string' && typeof savedAt === 'string' ? { text, savedAt } : null;
    } catch {
      return null;
    }
  }

  write(key: string, text: string): void {
    const draft: ReviewDraft = {
      text: stripUploadMarkers(text),
      savedAt: this.now().toISOString(),
    };
    try {
      this.storage?.setItem(key, JSON.stringify(draft));
    } catch {
      return;
    }
  }

  clear(key: string): void {
    try {
      this.storage?.removeItem(key);
    } catch {
      return;
    }
  }
}
