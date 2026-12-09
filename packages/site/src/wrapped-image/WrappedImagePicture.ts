/** The part of an HTMLImageElement the shared image loads and draws. */
export interface WrappedImagePicture {
  crossOrigin: string | null;
  src: string;
  naturalWidth: number;
  naturalHeight: number;
  decode(): Promise<void>;
}
