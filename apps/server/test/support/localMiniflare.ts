import { Miniflare } from 'miniflare';

/** An in-memory Miniflare with an empty Worker, a D1 database bound as `DB` and, when asked, an R2 bucket bound as `IMAGES`; never reaches a Cloudflare account. */
export function localMiniflare(bindings: { d1?: string; r2?: boolean }): Miniflare {
  return new Miniflare({
    enableDevRegistry: false,
    workers: [
      {
        config: {
          name: 'metrack-test',
          compatibilityDate: '2000-01-01',
          manifest: {
            mainModule: 'index.mjs',
            modules: {
              'index.mjs': {
                type: 'esm',
                contents: 'export default { fetch() { return new Response(null); } };',
              },
            },
          },
          env: {
            ...(bindings.d1 === undefined ? {} : { DB: { type: 'd1', id: bindings.d1 } }),
            ...(bindings.r2 === true ? { IMAGES: { type: 'r2', name: 'IMAGES' } } : {}),
          },
        },
      },
    ],
  });
}
