/** The size of each format of the shared image, how tall its banner is, the base size of its big number and the smallest scale its text may take before content is dropped. */
export const WRAPPED_IMAGE_FORMATS = {
  story: { width: 1080, height: 1920, banner: 900, big: 260, minScale: 0.85 },
  post: { width: 1080, height: 1350, banner: 640, big: 200, minScale: 1 },
} as const;
