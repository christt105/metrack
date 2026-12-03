import type { PushSubscribeRequest } from '@metrack/domain';
import type { BrowserPushEnvironment } from './BrowserPushEnvironment';
import { urlBase64ToBytes } from './urlBase64ToBytes';

const DEVICE_KEY = 'metrack.push.device';
const READY_TIMEOUT_MS = 4000;

/** This browser's side of Web Push: permission, the subscription at its push service and which server device it is. */
export class BrowserPush {
  constructor(private readonly env: BrowserPushEnvironment) {}

  get supported(): boolean {
    return (
      this.env.serviceWorker !== undefined &&
      this.env.PushManager !== undefined &&
      this.env.Notification !== undefined
    );
  }

  get permission(): NotificationPermission {
    return this.env.Notification?.permission ?? 'default';
  }

  /** The id the server gave this browser, if it registered one. */
  get deviceId(): number | null {
    const value = Number(this.env.storage?.getItem(DEVICE_KEY));
    return Number.isInteger(value) && value > 0 ? value : null;
  }

  rememberDevice(id: number): void {
    this.env.storage?.setItem(DEVICE_KEY, String(id));
  }

  forgetDevice(): void {
    this.env.storage?.removeItem(DEVICE_KEY);
  }

  /** The browser's subscription, or null when it has none or no service worker is running. */
  async subscription(): Promise<PushSubscription | null> {
    const registration = await this.registration();
    return registration ? registration.pushManager.getSubscription() : null;
  }

  /** Asks for permission if needed, then subscribes with the server's key. Throws when permission is refused. */
  async subscribe(publicKey: string): Promise<PushSubscribeRequest> {
    if (this.permission !== 'granted') {
      const answer = await this.env.Notification!.requestPermission();
      if (answer !== 'granted') throw new Error('permission_denied');
    }
    const registration = await this.registration();
    if (!registration) throw new Error('no_service_worker');
    const subscription =
      (await registration.pushManager.getSubscription()) ??
      (await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToBytes(publicKey),
      }));
    const json = subscription.toJSON();
    return {
      endpoint: subscription.endpoint,
      keys: { p256dh: json.keys?.p256dh ?? '', auth: json.keys?.auth ?? '' },
    };
  }

  /** Cancels the browser's subscription and resolves to its endpoint, or null when there was none. */
  async unsubscribe(): Promise<string | null> {
    const current = await this.subscription();
    if (!current) return null;
    await current.unsubscribe();
    return current.endpoint;
  }

  private async registration(): Promise<ServiceWorkerRegistration | null> {
    const ready = this.env.serviceWorker?.ready;
    if (!ready) return null;
    return Promise.race([
      ready,
      new Promise<null>((resolve) => setTimeout(() => resolve(null), READY_TIMEOUT_MS)),
    ]);
  }
}
