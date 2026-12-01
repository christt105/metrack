/** The part of the Cloudflare Cache API (`caches.default`) the Worker uses. */
export interface EdgeCache {
  match(request: Request): Promise<Response | undefined>;
  put(request: Request, response: Response): Promise<void>;
}
