import type { WrappedSummary } from '@metrack/domain';
import { imageSrc } from '../imageSrc.js';
import type { Library } from '../Library.js';
import { ownerName } from '../ownerName.js';
import { homePath } from '../sitePaths.js';
import { buildWrappedImageContent } from '../wrapped-image/buildWrappedImageContent.js';
import type { WrappedImageData } from './WrappedImageData.js';

/** The data of the shared image on the public summary page. Its address is the library home without the scheme, left out without an origin. */
export function wrappedImagePageData(
  library: Library,
  summary: WrappedSummary,
  origin: string,
): WrappedImageData {
  const t = library.messages.wrapped;
  const home = homePath(library.handle).replace(/\/$/, '');
  return {
    wrappedImage: {
      content: buildWrappedImageContent(summary, t.image, {
        name: ownerName(library),
        address: origin === '' ? null : `${origin.replace(/^https?:\/\//, '')}${home}`,
        imageSrc: (ref, display) => imageSrc(ref, library.handle, display),
      }),
      labels: t.imageShare,
    },
  };
}
