/** The identity the server signs push requests with: a P-256 key pair as unpadded base64url text, and who to contact. */
export interface VapidConfig {
  /** The 65-byte uncompressed public key, which browsers subscribe with. */
  publicKey: string;
  /** The 32-byte private scalar. A secret. */
  privateKey: string;
  /** A `mailto:` or `https:` address the push services may use to reach the operator. */
  subject: string;
}
