import type { LibraryReference } from './LibraryReference.js';
import type { SearchableType } from './SearchableType.js';
import type { TitlePreview } from './TitlePreview.js';

/** A shared link that names one title. `preview` is null when the library already holds it. */
export interface ResolvedTitle {
  type: SearchableType;
  externalId: string;
  inLibrary: LibraryReference | null;
  preview: TitlePreview | null;
}
