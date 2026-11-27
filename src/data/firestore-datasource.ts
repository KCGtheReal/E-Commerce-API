import type { FirestoreCollectionName } from '../../contracts/firebase-api.js';
import type { FirestoreMode } from '../config/env.js';

export type RawFirestoreDocument = Record<string, unknown>;

export interface FirestoreDataSource {
  readonly mode: FirestoreMode;
  readonly projectId: string;
  readonly databaseId: string;
  readonly region: string;
  isConfigured(): boolean;
  ping(): Promise<boolean>;
  getCollection(collection: FirestoreCollectionName): Promise<RawFirestoreDocument[]>;
  getDocumentById(
    collection: FirestoreCollectionName,
    docId: string,
  ): Promise<RawFirestoreDocument | null>;
}

export function prefixedCollectionName(
  collection: FirestoreCollectionName,
  prefix: string,
): string {
  const trimmed = prefix.trim();
  if (!trimmed) {
    return collection;
  }
  const normalizedPrefix = trimmed.replace(/[_-]+$/, '');
  return normalizedPrefix ? `${normalizedPrefix}_${collection}` : collection;
}
