/**
 * A user's public page: the handle it is served under, whether it is switched on and the texts and image
 * of its header. `avatar` is a stored image reference; `about` is Markdown.
 */
export interface PublicPage {
  handle: string | null;
  enabled: boolean;
  avatar: string | null;
  intro: string | null;
  description: string | null;
  about: string | null;
}
