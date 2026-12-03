/** Whether the server can send Web Push notifications, and the public key a browser subscribes with. */
export interface PushStatus {
  configured: boolean;
  /** The VAPID public key, base64url, or `null` when push is not configured. */
  publicKey: string | null;
}
