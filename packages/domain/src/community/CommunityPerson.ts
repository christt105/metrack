export interface CommunityPerson {
  id: number;
  name: string;
  handle: string;
  avatar: string | null;
  following: boolean;
  followsYou: boolean;
}
