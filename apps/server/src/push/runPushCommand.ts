import { generateVapidKeys } from './generateVapidKeys.js';

/** Runs `metrack push keys`: prints a fresh VAPID key pair as the variables the server and the Worker read. */
export async function runPushCommand(): Promise<string> {
  const { publicKey, privateKey } = await generateVapidKeys();
  return [
    `VAPID_PUBLIC_KEY=${publicKey}`,
    `VAPID_PRIVATE_KEY=${privateKey}`,
    'VAPID_SUBJECT=mailto:you@example.com',
  ].join('\n');
}
