/** A picture a user may take as their avatar; `name` is the character it shows, when the provider says. */
export interface AvatarCandidate {
  provider: 'tvdb' | 'igdb' | 'steamgriddb';
  name: string | null;
  url: string;
  thumbUrl: string;
}
