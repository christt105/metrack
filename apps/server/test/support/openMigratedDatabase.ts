import type { DatabaseSync } from 'node:sqlite';
import { MigratedDatabaseFile } from './MigratedDatabaseFile.js';

let template: MigratedDatabaseFile | undefined;

export function openMigratedDatabase(path: string): DatabaseSync {
  template ??= new MigratedDatabaseFile();
  return template.open(path);
}
