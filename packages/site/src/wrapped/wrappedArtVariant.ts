const VARIANTS = ['wm-tall', 'wm-normal', 'wm-wide'] as const;

/** Adds the height class for the `index`th card with a picture behind it, cycling tall, normal and wide. */
export function wrappedArtVariant(html: string, index: number): string {
  return html.replace(' wc-has-art"', ` wc-has-art ${VARIANTS[index % VARIANTS.length]}"`);
}
