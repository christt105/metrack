/** A notification button as the service worker receives it: `path` is the API address the action writes to. */
export interface PushAction {
  action: string;
  title: string;
  path: string;
}
