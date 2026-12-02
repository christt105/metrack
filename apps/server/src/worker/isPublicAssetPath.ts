/** Whether a path is a shared theme file of the public pages, which answers the same to everyone. */
export function isPublicAssetPath(path: string): boolean {
  return path.startsWith('/u/assets/');
}
