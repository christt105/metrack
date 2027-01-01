import { localPath } from './localPath.js';

const MAX_LENGTH = 2500;

/** A path of this site as the flow cookie carries it; empty when there is none or it does not fit. */
export function encodeReturnPath(next: string | undefined): string {
  const path = next === undefined ? null : localPath(next);
  if (!path || path.length > MAX_LENGTH) return '';
  return Buffer.from(path, 'utf8').toString('base64url');
}
