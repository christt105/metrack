import type { WrappedImageContent } from '../wrapped-image/WrappedImageContent.js';
import type { WrappedMessages } from '../messages/WrappedMessages.js';

/** What the script of the public summary needs to draw and share its image: the content and the texts of its controls. */
export interface WrappedImageData {
  wrappedImage: {
    content: WrappedImageContent;
    labels: WrappedMessages['imageShare'];
  };
}
