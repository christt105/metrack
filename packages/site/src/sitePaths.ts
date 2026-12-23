import { ASSET_VERSIONS } from './assets/ASSET_VERSIONS.js';
import type { PublicKind } from './PublicKind.js';

export const ASSET_ROOT = '/u/assets';

/** The URL of a shared file with its content version, so a browser keeps it until the file changes. */
export function assetPath(name: string): string {
  const version = ASSET_VERSIONS[name];
  if (version === undefined) throw new Error(`Unknown site asset ${name}`);
  return `${ASSET_ROOT}/${name}?v=${version}`;
}

export function homePath(handle: string): string {
  return `/u/${handle}/`;
}

export function feedPath(handle: string): string {
  return `/u/${handle}/feed.xml`;
}

export function indexPath(handle: string): string {
  return `/u/${handle}/index.json`;
}

export function statsPath(handle: string): string {
  return `/u/${handle}/stats/`;
}

export function collagePath(handle: string): string {
  return `/u/${handle}/collage/`;
}

export function aboutPath(handle: string): string {
  return `/u/${handle}/about/`;
}

export function entryPath(handle: string, kind: PublicKind, id: number): string {
  return `/u/${handle}/${kind}/${id}`;
}

/** Where an item page loads its comments and reactions from. */
export function commentsPath(handle: string, kind: PublicKind, id: number): string {
  return `/api/public/comments/${handle}/${kind}/${id}`;
}

export function imagePath(handle: string, hash: string): string {
  return `/u/${handle}/images/${hash}`;
}

export function wrappedPath(handle: string, year: number): string {
  return `/u/${handle}/wrapped/${year}/`;
}
