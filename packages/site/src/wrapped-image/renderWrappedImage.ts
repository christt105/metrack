import { drawWrappedImage } from './drawWrappedImage.js';
import { layoutWrappedImage } from './layoutWrappedImage.js';
import { WRAPPED_IMAGE_FORMATS } from './WRAPPED_IMAGE_FORMATS.js';
import type { WrappedImageBlob } from './WrappedImageBlob.js';
import type { WrappedImageContent } from './WrappedImageContent.js';
import type { WrappedImageFormat } from './WrappedImageFormat.js';
import type { WrappedImageHost } from './WrappedImageHost.js';
import type { WrappedImagePicture } from './WrappedImagePicture.js';
import { wrappedImageFont } from './wrappedImageFont.js';

const FONT_WAIT = 3000;
const PICTURE_WAIT = 10000;
const CORS_PARAMETER = 'collage';

function within<T>(host: WrappedImageHost, promise: Promise<T>, timeout: number): Promise<T> {
  return new Promise((resolve, reject) => {
    host.setTimeout(() => reject(new Error('timeout')), timeout);
    promise.then(resolve, reject);
  });
}

function corsSource(host: WrappedImageHost, src: string): string {
  const url = new host.URL(src, host.location.origin);
  if (url.origin === host.location.origin) return url.href;
  url.searchParams.set(CORS_PARAMETER, '1');
  return url.href;
}

async function loadPicture(
  host: WrappedImageHost,
  src: string,
): Promise<[string, WrappedImagePicture] | null> {
  try {
    const picture = new host.Image();
    picture.crossOrigin = 'anonymous';
    picture.src = corsSource(host, src);
    await within(host, picture.decode(), PICTURE_WAIT);
    return picture.naturalWidth > 0 ? [src, picture] : null;
  } catch {
    return null;
  }
}

async function loadFonts(host: WrappedImageHost, content: WrappedImageContent): Promise<void> {
  const fonts = host.document.fonts;
  if (fonts === undefined) return;
  const sample = JSON.stringify(content);
  const weights = [400, 600, 700] as const;
  await within(
    host,
    Promise.all(
      weights.map((weight) => fonts.load(wrappedImageFont({ size: 32, weight }), sample)),
    ),
    FONT_WAIT,
  ).catch(() => undefined);
}

/**
 * Draws the shared image of a content in a format and encodes it as a PNG. It waits for the font of the public pages (a few seconds at most) and for the pictures; a picture that does not load (CORS, 404, too slow) leaves its slot empty instead of failing. Cross-origin pictures carry the same marker query as the collage, so a copy the browser cached without CORS headers is not reused.
 */
export async function renderWrappedImage(
  host: WrappedImageHost,
  content: WrappedImageContent,
  format: WrappedImageFormat,
): Promise<WrappedImageBlob> {
  const sources = [content.banner, ...content.covers].filter(
    (src, index, all): src is string => src !== null && all.indexOf(src) === index,
  );
  const [loaded] = await Promise.all([
    Promise.all(sources.map((src) => loadPicture(host, src))),
    loadFonts(host, content),
  ]);
  const pictures = new Map(loaded.filter((entry) => entry !== null));
  const { width, height } = WRAPPED_IMAGE_FORMATS[format];
  const canvas = host.document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (context === null) throw new Error('No 2D canvas.');
  const layout = layoutWrappedImage(content, format, (text, style) => {
    context.font = wrappedImageFont(style);
    context.letterSpacing = style.letterSpacing + 'px';
    return context.measureText(text).width;
  });
  drawWrappedImage(context, layout, pictures);
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob === null) reject(new Error('The canvas gave no PNG.'));
      else resolve(blob);
    }, 'image/png');
  });
}
