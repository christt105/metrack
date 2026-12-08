/** A button on a notification. `publish` publishes the title at `path`, its API address, without a review. */
export interface NotifyAction {
  action: 'publish';
  title: string;
  path: string;
}
