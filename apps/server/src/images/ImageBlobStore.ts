/** Where image bytes live, addressed by file name (`<hash>.<extension>`). */
export interface ImageBlobStore {
  has(name: string): Promise<boolean>;
  read(name: string): Promise<Uint8Array>;
  /** The bytes of a file, or undefined when there is none. */
  readIfPresent(name: string): Promise<Uint8Array | undefined>;
  /** Writes the whole file or nothing. */
  write(name: string, bytes: Uint8Array): Promise<void>;
  delete(name: string): Promise<void>;
}
