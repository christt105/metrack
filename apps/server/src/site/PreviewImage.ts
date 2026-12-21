export interface PreviewImage {
  bytes(): Promise<Uint8Array>;
  etag: string;
}
