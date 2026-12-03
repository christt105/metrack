/** A device of the signed-in user that receives push notifications. It carries no secret. */
export interface PushDevice {
  id: number;
  /** A short description of the browser and system, from its user agent. */
  label: string;
  createdAt: string;
  /** When the push service last accepted a notification for it, or `null` if none yet. */
  lastSuccessAt: string | null;
}
