import type { Library } from '../Library.js';
import type { WrappedMessages } from '../messages/WrappedMessages.js';

/** What every card of the public summary is drawn from: the shown library and its texts. */
export interface WrappedContext {
  library: Library;
  t: WrappedMessages;
}
