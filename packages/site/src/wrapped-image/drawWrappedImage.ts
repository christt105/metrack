import type { WrappedImageCanvasContext } from './WrappedImageCanvasContext.js';
import type { WrappedImageLayout } from './WrappedImageLayout.js';
import type { WrappedImageOp } from './WrappedImageOp.js';
import type { WrappedImagePicture } from './WrappedImagePicture.js';
import { wrappedImageFont } from './wrappedImageFont.js';

function roundedPath(
  context: WrappedImageCanvasContext,
  box: Pick<Extract<WrappedImageOp, { kind: 'box' }>, 'x' | 'y' | 'width' | 'height' | 'radius'>,
): void {
  const { x, y, width, height } = box;
  const radius = Math.min(box.radius, width / 2, height / 2);
  context.beginPath();
  context.moveTo(x + radius, y);
  context.arcTo(x + width, y, x + width, y + height, radius);
  context.arcTo(x + width, y + height, x, y + height, radius);
  context.arcTo(x, y + height, x, y, radius);
  context.arcTo(x, y, x + width, y, radius);
  context.closePath();
}

function drawPicture(
  context: WrappedImageCanvasContext,
  op: Extract<WrappedImageOp, { kind: 'picture' }>,
  picture: WrappedImagePicture,
): void {
  const scale = Math.max(op.width / picture.naturalWidth, op.height / picture.naturalHeight);
  const width = op.width / scale;
  const height = op.height / scale;
  context.save();
  context.globalAlpha = op.opacity;
  if (op.radius > 0) {
    roundedPath(context, op);
    context.clip();
  }
  context.drawImage(
    picture as never,
    (picture.naturalWidth - width) / 2,
    (picture.naturalHeight - height) / 2,
    width,
    height,
    op.x,
    op.y,
    op.width,
    op.height,
  );
  context.restore();
}

/** Draws a laid out image on a canvas. A picture that is not among the loaded ones is left out, so its slot shows as an empty tile. */
export function drawWrappedImage(
  context: WrappedImageCanvasContext,
  layout: WrappedImageLayout,
  pictures: ReadonlyMap<string, WrappedImagePicture>,
): void {
  context.imageSmoothingQuality = 'high';
  for (const op of layout.ops) {
    switch (op.kind) {
      case 'fill':
        context.fillStyle = op.color;
        context.fillRect(0, 0, layout.width, layout.height);
        break;
      case 'picture': {
        const picture = pictures.get(op.src);
        if (picture !== undefined && picture.naturalWidth > 0 && picture.naturalHeight > 0) {
          drawPicture(context, op, picture);
        }
        break;
      }
      case 'fade': {
        const gradient = context.createLinearGradient(0, op.y, 0, op.y + op.height);
        gradient.addColorStop(0, op.from);
        gradient.addColorStop(op.stop, op.to);
        gradient.addColorStop(1, op.to);
        context.fillStyle = gradient;
        context.fillRect(op.x, op.y, op.width, op.height);
        break;
      }
      case 'box':
        roundedPath(context, op);
        context.fillStyle = op.fill;
        context.fill();
        context.strokeStyle = op.stroke;
        context.lineWidth = 2;
        context.stroke();
        break;
      case 'text':
        context.font = wrappedImageFont(op.style);
        context.letterSpacing = op.style.letterSpacing + 'px';
        context.textAlign = op.align;
        context.textBaseline = 'alphabetic';
        context.fillStyle = op.color;
        context.fillText(op.text, op.x, op.y);
        break;
    }
  }
}
