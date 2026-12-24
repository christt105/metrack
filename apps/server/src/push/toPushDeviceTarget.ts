import type { PushDeviceTarget } from './PushDeviceTarget.js';

export function toPushDeviceTarget({
  id,
  endpoint,
  p256dh,
  auth,
}: PushDeviceTarget): PushDeviceTarget {
  return { id, endpoint, p256dh, auth };
}
