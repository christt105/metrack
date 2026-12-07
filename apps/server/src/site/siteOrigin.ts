function first(value: string | null): string | undefined {
  return value?.split(',')[0]?.trim() || undefined;
}

/**
 * The address the feed links to: `PUBLIC_URL`, or else the address the visitor used. Only a server behind its
 * own reverse proxy (`trustForwarded`) reads `X-Forwarded-Proto` and `X-Forwarded-Host`; anywhere else any
 * visitor could set them, so the request's own origin is used.
 */
export function siteOrigin(
  request: Request,
  configured: string | null,
  trustForwarded: boolean,
): string {
  if (configured) return configured.replace(/\/+$/, '');
  const url = new URL(request.url);
  if (!trustForwarded) return url.origin;
  const protocol = first(request.headers.get('x-forwarded-proto')) ?? url.protocol.slice(0, -1);
  const host =
    first(request.headers.get('x-forwarded-host')) ?? request.headers.get('host') ?? 'localhost';
  return `${protocol}://${host}`;
}
