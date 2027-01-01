import type { ImportWorkWanted } from './ImportWorkWanted.js';
import type { ImportWorkKind } from './ImportWorkKind.js';

export interface ImportWorkMatchRequest extends ImportWorkWanted {
  kind: ImportWorkKind;
}
