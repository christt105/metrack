import type { WrappedImageFile } from './WrappedImageFile.js';
import type { WrappedImageHost } from './WrappedImageHost.js';

/** Whether the browser can hand the image to the share sheet (it shares files) or the image has to be downloaded. */
export function wrappedImageShareMode(
  navigator: WrappedImageHost['navigator'],
  file: WrappedImageFile,
): 'share' | 'download' {
  if (typeof navigator.share !== 'function' || typeof navigator.canShare !== 'function') {
    return 'download';
  }
  try {
    return navigator.canShare({ files: [file as never] }) ? 'share' : 'download';
  } catch {
    return 'download';
  }
}
