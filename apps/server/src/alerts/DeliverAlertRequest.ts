/** A notification the connector asks the cloud to send to one user's devices. */
export interface DeliverAlertRequest {
  title: string;
  message: string;
  imageUrl?: string;
  /** Where a click goes: a path of the app. */
  url?: string;
  tag?: string;
}
