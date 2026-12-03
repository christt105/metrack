/** A notification a fake push service received, decrypted by the device it was for. */
export interface PushedMessage {
  endpoint: string;
  message: { title: string; body: string; image?: string; tag?: string; url?: string };
}
