/** What the privacy page needs to know about the instance that serves it. */
export interface PrivacyOptions {
  /** Where people write about their data; the page asks for the instance operator instead when null. */
  contactEmail: string | null;
}
