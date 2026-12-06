import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/**
 * Points `TMPDIR` at a per-run folder before the test workers start, so every
 * `mkdtemp` and Miniflare scratch folder lands inside it, and removes the
 * folder when the run ends, whether the tests passed or failed.
 */
export default function setup(): () => void {
  const root = mkdtempSync(join(tmpdir(), 'metrack-test-run-'));
  process.env.TMPDIR = root;
  return () => {
    rmSync(root, { recursive: true, force: true });
  };
}
