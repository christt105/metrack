export interface CommunityPerson {
  id: number;
  name: string;
  handle: string;
  avatar: string | null;
  following: boolean;
  followsYou: boolean;
  /** Whether the viewer follows them and wants push notifications about their activity. */
  notify: boolean;
}
