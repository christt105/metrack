const PUBLIC_IMAGE_PATH = /^\/u\/[^/]+\/images\/[0-9a-f]{64}$/;

/** Whether a path is a published image of a public page, the only image answers that do not depend on who asks. */
export function isPublicImagePath(path: string): boolean {
  return PUBLIC_IMAGE_PATH.test(path);
}
