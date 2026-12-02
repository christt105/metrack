import { SITE_CSS } from './assets/SITE_CSS.js';

/** The stylesheet of the public pages: its own rules, the font URLs with their asset versions and one `rating-<n>` class per level of the rating scale, so ratings are painted without inline styles. */
export function siteStylesheet(): string {
  return SITE_CSS;
}
