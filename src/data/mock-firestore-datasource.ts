import {
  FIREBASE_DATABASE_ID,
  FIREBASE_PROJECT_ID,
  FIREBASE_REGION,
  type FirestoreCollectionName,
} from '../../contracts/firebase-api.js';
import type {
  FirestoreDataSource,
  RawFirestoreDocument,
} from './firestore-datasource.js';
import {
  createScenarioDataset,
  type SeedScenarioName,
  type TriScenarioDataset,
} from '../fixtures/tri-scenario.js';

export class MockFirestoreDataSource implements FirestoreDataSource {
  public readonly mode: SeedScenarioName;
  public readonly projectId: string;
  public readonly databaseId: string;
  public readonly region: string;

  private readonly dataset: TriScenarioDataset;
  private readonly readCounts: Record<FirestoreCollectionName, number> = {
    categories: 0,
    products: 0,
    discounts: 0,
    settings: 0,
    reviews: 0,
    orders: 0,
    payments: 0,
  };
  private simulatedLatencyMs = 0;

  constructor(
    scenario: SeedScenarioName = 'demo',
    options: {
      dataset?: TriScenarioDataset;
      projectId?: string;
      databaseId?: string;
      region?: string;
      simulatedLatencyMs?: number;
    } = {},
  ) {
    this.mode = scenario;
    this.projectId = options.projectId ?? FIREBASE_PROJECT_ID;
    this.databaseId = options.databaseId ?? FIREBASE_DATABASE_ID;
    this.region = options.region ?? FIREBASE_REGION;
    this.dataset = options.dataset ?? createScenarioDataset(scenario);
    this.simulatedLatencyMs = options.simulatedLatencyMs ?? 0;
  }

  public isConfigured(): boolean {
    return true;
  }

  public async ping(): Promise<boolean> {
    return true;
  }

  public getReadCount(collection?: FirestoreCollectionName): number {
    if (collection) {
      return this.readCounts[collection];
    }
    return Object.values(this.readCounts).reduce((sum, count) => sum + count, 0);
  }

  public resetReadCounts(): void {
    for (const key of Object.keys(this.readCounts) as FirestoreCollectionName[]) {
      this.readCounts[key] = 0;
    }
  }

  public async getCollection(
    collection: FirestoreCollectionName,
  ): Promise<RawFirestoreDocument[]> {
    this.readCounts[collection] += 1;
    if (this.simulatedLatencyMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, this.simulatedLatencyMs));
    }
    return this.dataset[collection].map((doc) => structuredClone(doc));
  }

  public async getDocumentById(
    collection: FirestoreCollectionName,
    docId: string,
  ): Promise<RawFirestoreDocument | null> {
    this.readCounts[collection] += 1;
    if (this.simulatedLatencyMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, this.simulatedLatencyMs));
    }
    const found = this.dataset[collection].find((doc) => {
      if (collection === 'orders') {
        return String(doc['number'] ?? '') === docId || String(doc['id'] ?? '') === docId;
      }
      if (collection === 'settings') {
        return String(doc['key'] ?? '') === docId;
      }
      return String(doc['id'] ?? '') === docId;
    });

    return found ? structuredClone(found) : null;
  }
}
