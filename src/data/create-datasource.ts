import type { GatewayConfig } from '../config/env.js';
import type { FirestoreDataSource } from './firestore-datasource.js';
import { LiveFirestoreDataSource } from './live-firestore-datasource.js';
import { MockFirestoreDataSource } from './mock-firestore-datasource.js';

export function createFirestoreDataSource(config: GatewayConfig): FirestoreDataSource {
  if (config.firestoreMode === 'live') {
    return new LiveFirestoreDataSource(config);
  }

  return new MockFirestoreDataSource(config.firestoreMode, {
    projectId: config.firebaseProjectId,
    databaseId: config.firebaseDatabaseId,
    region: config.firebaseRegion,
  });
}
