import type { ConnectorSilenceState } from './ConnectorSilenceState.js';

/** The heartbeat of the home connector and whether its silence was already reported. Not user-scoped. */
export interface ConnectorSilenceRepository {
  state(userId: number): Promise<ConnectorSilenceState>;
  markAlerted(userId: number, at: string): Promise<void>;
  clearAlerted(userId: number): Promise<void>;
}
