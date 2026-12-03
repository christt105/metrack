/** What the browser gives Web Push, as the panel needs it. Each part is missing where the browser lacks it. */
export interface BrowserPushEnvironment {
  Notification?: Pick<typeof Notification, 'requestPermission'> & {
    readonly permission: NotificationPermission;
  };
  PushManager?: unknown;
  storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
  serviceWorker?: Pick<ServiceWorkerContainer, 'ready'>;
}
