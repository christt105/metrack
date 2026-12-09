import type { WrappedImageBlob } from './WrappedImageBlob.js';
import type { WrappedImageCanvasContext } from './WrappedImageCanvasContext.js';
import type { WrappedImageFile } from './WrappedImageFile.js';
import type { WrappedImagePicture } from './WrappedImagePicture.js';

/** The browser APIs the shared image uses, as window provides them; tests pass a fake. */
export interface WrappedImageHost {
  document: {
    createElement(tagName: 'canvas'): {
      width: number;
      height: number;
      getContext(contextId: '2d'): WrappedImageCanvasContext | null;
      toBlob(callback: (blob: WrappedImageBlob | null) => void, type?: string): void;
    };
    createElement(tagName: 'a'): {
      href: string;
      download: string;
      click(): void;
      remove(): void;
    };
    body: { appendChild(node: never): unknown };
    fonts?: { load(font: string, text?: string): Promise<unknown> };
  };
  navigator: {
    canShare?(data: { files: never[] }): boolean;
    share?(data: { files: never[]; title: string }): Promise<void>;
  };
  location: { origin: string };
  Image: new () => WrappedImagePicture;
  File: new (bits: never[], name: string, options: { type: string }) => WrappedImageFile;
  URL: {
    new (
      url: string,
      base: string,
    ): {
      origin: string;
      href: string;
      searchParams: { set(name: string, value: string): void };
    };
    createObjectURL(blob: never): string;
    revokeObjectURL(url: string): void;
  };
  setTimeout(handler: () => void, timeout: number): unknown;
}
