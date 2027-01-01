import { localPath } from './localPath.js';

export function decodeReturnPath(value: string | undefined): string | null {
  return value ? localPath(Buffer.from(value, 'base64url').toString('utf8')) : null;
}
