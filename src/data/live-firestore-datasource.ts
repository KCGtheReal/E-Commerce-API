import crypto from 'node:crypto';
import fs from 'node:fs';
import {
  cert,
  getApps,
  initializeApp,
  type App,
  type ServiceAccount,
} from 'firebase-admin/app';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';
import type { FirestoreCollectionName } from '../../contracts/firebase-api.js';
import type { GatewayConfig } from '../config/env.js';
import { normalizeFirestoreValue } from '../utils/firestore-normalize.js';
import {
  prefixedCollectionName,
  type FirestoreDataSource,
  type RawFirestoreDocument,
} from './firestore-datasource.js';

interface RawServiceAccountJson {
  project_id?: string;
  client_email?: string;
  private_key?: string;
}

export class FirestoreConnectionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'FirestoreConnectionError';
  }
}

export class LiveFirestoreDataSource implements FirestoreDataSource {
  public readonly mode = 'live' as const;
  public readonly projectId: string;
  public readonly databaseId: string;
  public readonly region: string;

  private readonly collectionsPrefix: string;
  private readonly credentialsPath: string;
  private readonly credentialsJson: string | undefined;
  private firestoreClient: Firestore | null = null;
  private initAttempted = false;
  private initErrorMessage: string | null = null;

  constructor(config: GatewayConfig) {
    this.projectId = config.firebaseProjectId;
    this.databaseId = config.firebaseDatabaseId;
    this.region = config.firebaseRegion;
    this.collectionsPrefix = config.firebaseCollectionsPrefix;
    this.credentialsPath = config.firebaseCredentialsPath;
    this.credentialsJson = config.firebaseCredentialsJson;
  }

  public isConfigured(): boolean {
    if (this.credentialsJson && this.parseServiceAccountJson(this.credentialsJson) !== null) {
      return true;
    }
    try {
      return fs.existsSync(this.credentialsPath) && fs.statSync(this.credentialsPath).isFile();
    } catch {
      return false;
    }
  }

  public async ping(): Promise<boolean> {
    try {
      const db = this.getDb();
      const targetCollection = prefixedCollectionName('settings', this.collectionsPrefix);
      await db.collection(targetCollection).limit(1).get();
      return true;
    } catch {
      return false;
    }
  }

  public async getCollection(
    collection: FirestoreCollectionName,
  ): Promise<RawFirestoreDocument[]> {
    try {
      const db = this.getDb();
      const targetCollection = prefixedCollectionName(collection, this.collectionsPrefix);
      const snapshot = await db.collection(targetCollection).get();

      return snapshot.docs.map((doc) => {
        const normalized = normalizeFirestoreValue(doc.data()) as RawFirestoreDocument;
        return this.enrichDocIdentity(collection, doc.id, normalized);
      });
    } catch (error) {
      if (error instanceof FirestoreConnectionError) {
        throw error;
      }
      const message =
        error instanceof Error ? error.message : 'Unable to query Cloud Firestore collection.';
      throw new FirestoreConnectionError(`Firestore read failed for '${collection}': ${message}`);
    }
  }

  public async getDocumentById(
    collection: FirestoreCollectionName,
    docId: string,
  ): Promise<RawFirestoreDocument | null> {
    try {
      const db = this.getDb();
      const targetCollection = prefixedCollectionName(collection, this.collectionsPrefix);
      const snapshot = await db.collection(targetCollection).doc(docId).get();

      if (!snapshot.exists) {
        return null;
      }

      const data = snapshot.data();
      if (!data) {
        return null;
      }

      const normalized = normalizeFirestoreValue(data) as RawFirestoreDocument;
      return this.enrichDocIdentity(collection, snapshot.id, normalized);
    } catch (error) {
      if (error instanceof FirestoreConnectionError) {
        throw error;
      }
      const message =
        error instanceof Error ? error.message : 'Unable to read Cloud Firestore document.';
      throw new FirestoreConnectionError(
        `Firestore document read failed for '${collection}/${docId}': ${message}`,
      );
    }
  }

  private enrichDocIdentity(
    collection: FirestoreCollectionName,
    docId: string,
    doc: RawFirestoreDocument,
  ): RawFirestoreDocument {
    if (collection === 'settings' && doc['key'] === undefined) {
      return { ...doc, key: docId };
    }
    if (collection === 'orders' && doc['number'] === undefined) {
      return { ...doc, number: docId };
    }
    return doc;
  }

  private getDb(): Firestore {
    if (this.firestoreClient) {
      return this.firestoreClient;
    }

    if (this.initAttempted && this.initErrorMessage) {
      throw new FirestoreConnectionError(this.initErrorMessage);
    }

    this.initAttempted = true;

    const serviceAccount = this.loadServiceAccount();
    if (!serviceAccount) {
      this.initErrorMessage =
        'Firebase Service Account credentials are missing or unreadable at configured path.';
      throw new FirestoreConnectionError(this.initErrorMessage);
    }

    const appName = this.computeAppName(serviceAccount);
    const existingApp = getApps().find((candidate) => candidate.name === appName);
    const app: App =
      existingApp ??
      initializeApp(
        {
          credential: cert(serviceAccount),
          projectId: this.projectId || serviceAccount.projectId,
        },
        appName,
      );

    this.firestoreClient =
      this.databaseId && this.databaseId !== '(default)'
        ? getFirestore(app, this.databaseId)
        : getFirestore(app);

    return this.firestoreClient;
  }

  private loadServiceAccount(): ServiceAccount | null {
    if (this.credentialsJson) {
      const parsed = this.parseServiceAccountJson(this.credentialsJson);
      if (parsed) {
        return parsed;
      }
    }

    try {
      if (!fs.existsSync(this.credentialsPath)) {
        return null;
      }
      const raw = fs.readFileSync(this.credentialsPath, 'utf8');
      return this.parseServiceAccountJson(raw);
    } catch {
      return null;
    }
  }

  private parseServiceAccountJson(raw: string): ServiceAccount | null {
    try {
      const parsed = JSON.parse(raw) as RawServiceAccountJson;
      if (
        typeof parsed.client_email !== 'string' ||
        parsed.client_email.trim() === '' ||
        typeof parsed.private_key !== 'string' ||
        parsed.private_key.trim() === ''
      ) {
        return null;
      }

      return {
        projectId: parsed.project_id ?? this.projectId,
        clientEmail: parsed.client_email,
        privateKey: parsed.private_key,
      };
    } catch {
      return null;
    }
  }

  private computeAppName(serviceAccount: ServiceAccount): string {
    const hash = crypto
      .createHash('sha256')
      .update(`${this.projectId}|${this.databaseId}|${serviceAccount.clientEmail ?? ''}`)
      .digest('hex')
      .slice(0, 12);
    return `reset-gateway-${hash}`;
  }
}
