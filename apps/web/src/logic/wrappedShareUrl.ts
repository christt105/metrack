/** The public address of a user's summary, on the address the app is served from. */
export function wrappedShareUrl(origin: string, handle: string, year: number): string {
  return `${origin}/u/${handle}/wrapped/${year}/`;
}
