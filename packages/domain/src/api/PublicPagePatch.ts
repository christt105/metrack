/** Some of the public page to change; a `null` or empty handle clears it, and a `null` text or avatar clears that part. */
export interface PublicPagePatch {
  handle?: string | null;
  enabled?: boolean;
  avatar?: string | null;
  intro?: string | null;
  description?: string | null;
  about?: string | null;
}
