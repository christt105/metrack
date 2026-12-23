import { readFileSync } from 'node:fs';
import type { D1Result } from '../src/storage/d1/D1Result.js';
import { databaseOf, isolateOf, type Recording } from './workerRecording.js';

const WARM_UP = 40;

const [file = '', index = '0'] = process.argv.slice(2);
const recordings = JSON.parse(readFileSync(file, 'utf8')) as Recording[];
const baseline = recordings[0]!;
const recording = recordings[Number(index)]!;
let left: string[] = [];
const send = isolateOf(
  databaseOf(async () => JSON.parse(left.shift() ?? '{"results":[]}') as D1Result),
);

/** CPU in ms of one request, the parsing of the answers of D1 included. */
async function measure({ path, answers }: Recording): Promise<number> {
  left = [...answers];
  const before = process.threadCpuUsage();
  await send(path);
  const { user, system } = process.threadCpuUsage(before);
  return (user + system) / 1000;
}

const building = await measure(baseline);
const first = await measure(recording);
const warm: number[] = [];
for (let run = 0; run < 2 * WARM_UP; run += 1) {
  const ms = await measure(recording);
  if (run >= WARM_UP) warm.push(ms);
}
warm.sort((a, b) => a - b);
process.stdout.write(JSON.stringify([building, first, warm[WARM_UP / 2]]));
