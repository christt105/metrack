import type { WrappedImageBlob } from './WrappedImageBlob.js';
import type { WrappedImageContent } from './WrappedImageContent.js';
import type { WrappedImageFormat } from './WrappedImageFormat.js';
import type { WrappedImageHost } from './WrappedImageHost.js';
import type { WrappedImageResult } from './WrappedImageResult.js';
import { wrappedImageFileName } from './wrappedImageFileName.js';
import { wrappedImageShareMode } from './wrappedImageShareMode.js';

function errorName(cause: unknown): string {
  return typeof cause === 'object' && cause !== null && 'name' in cause ? String(cause.name) : '';
}

function download(host: WrappedImageHost, blob: WrappedImageBlob, name: string): void {
  const url = host.URL.createObjectURL(blob as never);
  const link = host.document.createElement('a');
  link.href = url;
  link.download = name;
  host.document.body.appendChild(link as never);
  link.click();
  link.remove();
  host.setTimeout(() => host.URL.revokeObjectURL(url), 60000);
}

/** Hands a drawn image to the share sheet when the browser shares files, else downloads it as a PNG. A cancelled share is not an error; a share the browser refuses for another reason than an expired tap falls back to the download. */
export async function shareWrappedImage(
  host: WrappedImageHost,
  blob: WrappedImageBlob,
  content: Pick<WrappedImageContent, 'fileName' | 'shareTitle'>,
  format: WrappedImageFormat,
): Promise<WrappedImageResult> {
  const name = wrappedImageFileName(content, format);
  try {
    const file = new host.File([blob as never], name, { type: 'image/png' });
    if (wrappedImageShareMode(host.navigator, file) === 'share' && host.navigator.share) {
      try {
        await host.navigator.share({ files: [file as never], title: content.shareTitle });
        return 'shared';
      } catch (cause) {
        const reason = errorName(cause);
        if (reason === 'AbortError') return 'cancelled';
        if (reason === 'NotAllowedError') return 'blocked';
      }
    }
    download(host, blob, name);
    return 'downloaded';
  } catch {
    return 'failed';
  }
}
