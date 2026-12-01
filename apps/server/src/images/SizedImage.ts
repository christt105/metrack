/** The bytes served for a variant width, and whether they are the variant itself or the original standing in for it. */
export interface SizedImage {
  bytes: Uint8Array;
  mimeType: string;
  variant: boolean;
}
