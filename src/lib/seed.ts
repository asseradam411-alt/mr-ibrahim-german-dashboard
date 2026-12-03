import { generateHexSalt } from './webCrypto.ts';
import type { ClientDatabaseState, ServerDatabaseState } from './types.ts';

export function createEmptyServerDatabase(serverPepper?: string): ServerDatabaseState {
  return {
    serverPepper: serverPepper ?? generateHexSalt(32),
    studentLevels: [],
    students: [],
    credentials: [],
    guys: [],
    courses: [],
    attendance: [],
  };
}

export function createEmptyClientDatabase(): ClientDatabaseState {
  return {
    studentLevels: [],
    students: [],
    credentials: [],
    guys: [],
    courses: [],
    attendance: [],
  };
}
