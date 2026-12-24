/** A notification of the community, ready to send. */
export interface CommunityPush {
  title: string;
  body: string;
  url: string;
  tag: string;
  image: string | null;
}
