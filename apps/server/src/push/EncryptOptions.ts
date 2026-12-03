/** Fixed inputs for `encryptPayload`, to reproduce a known message. Without them, both are random. */
export interface EncryptOptions {
  salt?: Uint8Array<ArrayBuffer>;
  ephemeral?: CryptoKeyPair;
}
