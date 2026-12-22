const MARKER = /!\[[^\]\n]*\]\(upload:([a-z0-9]+)\)/g;

/** The Markdown a review holds where an image is still uploading or failed to upload. */
export function uploadMarker(id: string, label: string): string {
  return `![${label.replaceAll(']', '')}](upload:${id})`;
}

/** The ids of the upload markers a text holds, in order. */
export function uploadMarkerIds(text: string): string[] {
  return [...text.matchAll(MARKER)].map((match) => match[1] as string);
}

/** Replaces the marker of one upload, whatever its label now says. Leaves the text alone when the marker is gone. */
export function replaceUploadMarker(text: string, id: string, replacement: string): string {
  return text.replace(MARKER, (whole, markerId: string) => (markerId === id ? replacement : whole));
}

/** The text without the marker of one upload. */
export function stripUploadMarker(text: string, id: string): string {
  return replaceUploadMarker(text, id, '').replace(/\n{3,}/g, '\n\n');
}

/** The text without any upload marker, as it can be kept or saved. */
export function stripUploadMarkers(text: string): string {
  return text.replace(MARKER, '').replace(/\n{3,}/g, '\n\n');
}
