import { describe, expect, it } from 'vitest';
import {
  CONNECTOR_SILENCE_THRESHOLD_MS,
  ConnectorSilenceWatch,
} from '../src/alerts/ConnectorSilenceWatch.js';
import type { ConnectorSilenceRepository } from '../src/storage/repositories/ConnectorSilenceRepository.js';
import type { ConnectorSilenceState } from '../src/storage/repositories/ConnectorSilenceState.js';

const SEEN = Date.parse('2026-12-01T00:00:00Z');
const at = (hours: number): Date => new Date(SEEN + hours * 3_600_000);

function setup(options: { lastSeenAt?: string | null; deliver?: boolean; failing?: boolean } = {}) {
  const state: ConnectorSilenceState = {
    lastSeenAt:
      options.lastSeenAt === undefined ? new Date(SEEN).toISOString() : options.lastSeenAt,
    alertedAt: null,
  };
  const sent: string[] = [];
  const lines: string[] = [];
  const repository: ConnectorSilenceRepository = {
    state: async () => {
      if (options.failing) throw new Error('D1 down');
      return { ...state };
    },
    markAlerted: async (_user, time) => {
      state.alertedAt = time;
    },
    clearAlerted: async () => {
      state.alertedAt = null;
    },
  };
  const watch = new ConnectorSilenceWatch(
    1,
    repository,
    {
      notify: async (title) => {
        sent.push(title);
        return options.deliver ?? true;
      },
    },
    { info: (m) => lines.push(m), error: (m) => lines.push(`E ${m}`) },
  );
  return { watch, state, sent, lines };
}

describe('ConnectorSilenceWatch', () => {
  it('sends nothing while the connector is within the threshold', async () => {
    const { watch, sent } = setup();
    await watch.run(at(12));
    expect(sent).toEqual([]);
  });

  it('warns once when the silence crosses the threshold and never repeats', async () => {
    const { watch, sent, state } = setup();
    expect(CONNECTOR_SILENCE_THRESHOLD_MS).toBe(13 * 3_600_000);
    await watch.run(at(13));
    await watch.run(at(14));
    await watch.run(at(40));
    expect(sent).toEqual(['El conector de metrack no da señales']);
    expect(state.alertedAt).not.toBeNull();
  });

  it('warns even when the ticks around the crossing were skipped', async () => {
    const { watch, sent } = setup();
    await watch.run(at(30));
    expect(sent).toHaveLength(1);
  });

  it('sends one recovery notice when the connector talks again', async () => {
    const { watch, sent, state } = setup();
    await watch.run(at(14));
    state.lastSeenAt = at(15).toISOString();
    await watch.run(at(16));
    await watch.run(at(17));
    expect(sent).toEqual([
      'El conector de metrack no da señales',
      'El conector de metrack ha vuelto',
    ]);
    expect(state.alertedAt).toBeNull();
  });

  it('warns again for a second outage', async () => {
    const { watch, sent, state } = setup();
    await watch.run(at(14));
    state.lastSeenAt = at(15).toISOString();
    await watch.run(at(16));
    await watch.run(at(30));
    expect(sent).toHaveLength(3);
  });

  it('does nothing without a connector token', async () => {
    const { watch, sent, state } = setup({ lastSeenAt: null });
    await watch.run(at(100));
    expect(sent).toEqual([]);
    expect(state.alertedAt).toBeNull();
  });

  it('drops a stale warning when the connector token is gone', async () => {
    const { watch, sent, state } = setup();
    await watch.run(at(14));
    state.lastSeenAt = null;
    await watch.run(at(15));
    expect(state.alertedAt).toBeNull();
    expect(sent).toHaveLength(1);
  });

  it('tries again on the next tick when no device took the warning', async () => {
    const { watch, sent, state } = setup({ deliver: false });
    await watch.run(at(14));
    await watch.run(at(15));
    expect(sent).toHaveLength(2);
    expect(state.alertedAt).toBeNull();
  });

  it('says whether the connector is silent', async () => {
    const { watch, state } = setup();
    expect(await watch.run(at(1))).toBe(false);
    expect(await watch.run(at(14))).toBe(true);
    expect(await watch.run(at(15))).toBe(true);
    state.lastSeenAt = at(15).toISOString();
    expect(await watch.run(at(16))).toBe(false);
  });

  it('logs and does not reject when the database fails', async () => {
    const { watch, lines } = setup({ failing: true });
    await expect(watch.run(at(20))).resolves.toBe(false);
    expect(lines[0]).toContain('connector silence check failed: D1 down');
  });
});
