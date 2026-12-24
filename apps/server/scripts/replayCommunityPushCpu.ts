import { readFileSync } from 'node:fs';
import type { D1Result } from '../src/storage/d1/D1Result.js';
import { communityPushIsolate, type CommunityPushRecordings } from './communityPushRecording.js';
import { databaseOf } from './workerRecording.js';

const WARM_UP = 40;

const [file = '', index = '0'] = process.argv.slice(2);
const { vapid, calls } = JSON.parse(readFileSync(file, 'utf8')) as CommunityPushRecordings;
const call = calls[Number(index)]!;
let left: string[] = [];
let pushes = 0;
globalThis.fetch = (async () => {
  pushes += 1;
  return new Response(null, { status: 201 });
}) as typeof fetch;
const send = communityPushIsolate(
  databaseOf(async () => JSON.parse(left.shift() ?? '{"results":[]}') as D1Result),
  vapid,
);

/** CPU in ms of one call, on the main thread and in the whole process, which adds WebCrypto and the compiler. */
async function measure(): Promise<[number, number]> {
  left = [...call.answers];
  pushes = 0;
  const thread = process.threadCpuUsage();
  const whole = process.cpuUsage();
  await send();
  const threadUsed = process.threadCpuUsage(thread);
  const wholeUsed = process.cpuUsage(whole);
  if (pushes !== call.pushes) throw new Error(`sent ${pushes} pushes, not ${call.pushes}`);
  return [(threadUsed.user + threadUsed.system) / 1000, (wholeUsed.user + wholeUsed.system) / 1000];
}

const median = (values: number[]): number =>
  values.sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? 0;

const cold = await measure();
const warm: [number, number][] = [];
for (let run = 0; run < 2 * WARM_UP; run += 1) {
  const used = await measure();
  if (run >= WARM_UP) warm.push(used);
}
process.stdout.write(
  JSON.stringify([...cold, median(warm.map(([ms]) => ms)), median(warm.map(([, ms]) => ms))]),
);
