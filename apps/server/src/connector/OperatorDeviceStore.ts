import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { writeFileAtomic } from '../mirror/writeFileAtomic.js';
import type { OperatorDevice } from '../push/OperatorDevice.js';

const FILE = 'operator-devices.json';

function isDevice(value: unknown): value is OperatorDevice {
  const device = value as Partial<OperatorDevice> | null;
  return (
    typeof device?.id === 'number' &&
    typeof device.endpoint === 'string' &&
    typeof device.p256dh === 'string' &&
    typeof device.auth === 'string'
  );
}

/** The owner's push devices in the connector's data directory, written atomically. A missing or unreadable file reads as empty. */
export class OperatorDeviceStore {
  private readonly path: string;

  constructor(dataDir: string) {
    this.path = join(dataDir, FILE);
  }

  read(): OperatorDevice[] {
    if (!existsSync(this.path)) return [];
    try {
      const parsed: unknown = JSON.parse(readFileSync(this.path, 'utf8'));
      return Array.isArray(parsed) ? parsed.filter(isDevice) : [];
    } catch {
      return [];
    }
  }

  write(devices: OperatorDevice[]): void {
    writeFileAtomic(this.path, `${JSON.stringify(devices, null, 2)}\n`);
  }

  remove(endpoint: string): void {
    this.write(this.read().filter((device) => device.endpoint !== endpoint));
  }
}
