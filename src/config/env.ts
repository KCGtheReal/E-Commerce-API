import path from 'node:path';
import dotenv from 'dotenv';
import { z } from 'zod/v4';
import {
  DEFAULT_CREDENTIALS_RELATIVE_PATH,
  FIREBASE_DATABASE_ID,
  FIREBASE_PROJECT_ID,
  FIREBASE_REGION,
  GATEWAY_DEFAULT_PORT,
  type Currency,
} from '../../contracts/firebase-api.js';

export type FirestoreMode = 'live' | 'clean' | 'demo' | 'stress';
export type LogLevel = 'fatal' | 'error' | 'warn' | 'info' | 'debug' | 'trace' | 'silent';

export interface GatewayConfig {
  readonly nodeEnv: string;
  readonly host: string;
  readonly port: number;
  readonly corsOrigin: string;
  readonly logLevel: LogLevel;
  readonly firebaseProjectId: string;
  readonly firebaseDatabaseId: string;
  readonly firebaseRegion: string;
  readonly firebaseCollectionsPrefix: string;
  readonly firebaseCredentialsPath: string;
  readonly firebaseCredentialsJson: string | undefined;
  readonly firestoreMode: FirestoreMode;
  readonly gatewayApiKey: string | undefined;
  readonly cacheTtlPublicSeconds: number;
  readonly cacheTtlProtectedSeconds: number;
  readonly cacheMaxEntries: number;
  readonly rateLimitMax: number;
  readonly rateLimitWindowMs: number;
  readonly bakongMock: boolean;
  readonly bakongCurrency: Currency;
  readonly qrTtlSeconds: number;
}

const EnvSchema = z.object({
  NODE_ENV: z.string().default('development'),
  HOST: z.string().default('0.0.0.0'),
  PORT: z.coerce.number().int().min(1).max(65535).default(GATEWAY_DEFAULT_PORT),
  CORS_ORIGIN: z.string().default('*'),
  LOG_LEVEL: z
    .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
    .default('info'),
  FIREBASE_PROJECT_ID: z.string().trim().min(1).default(FIREBASE_PROJECT_ID),
  FIREBASE_DATABASE_ID: z.string().trim().min(1).default(FIREBASE_DATABASE_ID),
  FIREBASE_REGION: z.string().trim().min(1).default(FIREBASE_REGION),
  FIREBASE_COLLECTIONS_PREFIX: z.string().default(''),
  FIREBASE_CREDENTIALS_PATH: z.string().optional(),
  FIREBASE_CREDENTIALS: z.string().optional(),
  FIREBASE_SERVICE_ACCOUNT_JSON: z.string().optional(),
  FIREBASE_CREDENTIALS_JSON: z.string().optional(),
  FIRESTORE_MODE: z.enum(['live', 'clean', 'demo', 'stress']).default('live'),
  GATEWAY_API_KEY: z.string().optional(),
  FIREBASE_API_SERVICE_KEY: z.string().optional(),
  SERVICE_API_KEY: z.string().optional(),
  CACHE_TTL_PUBLIC_SECONDS: z.coerce.number().int().min(0).max(86400).default(60),
  CACHE_TTL_PROTECTED_SECONDS: z.coerce.number().int().min(0).max(86400).default(15),
  CACHE_MAX_ENTRIES: z.coerce.number().int().min(10).max(10000).default(500),
  RATE_LIMIT_MAX: z.coerce.number().int().min(10).max(100000).default(300),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().min(1000).max(3600000).default(60000),
  BAKONG_MOCK: z
    .union([z.boolean(), z.string()])
    .optional()
    .transform((v) => {
      if (typeof v === 'boolean') return v;
      if (!v) return false;
      return ['1', 'true', 'yes', 'on'].includes(v.trim().toLowerCase());
    }),
  BAKONG_CURRENCY: z
    .string()
    .default('KHR')
    .transform((v): Currency => (v.trim().toUpperCase() === 'USD' ? 'USD' : 'KHR')),
  QR_TTL_SECONDS: z.coerce.number().int().min(30).max(86400).default(600),
});

let dotenvLoaded = false;

export function loadEnvConfig(
  overrides: Partial<Record<string, string | undefined>> = {},
): GatewayConfig {
  if (!dotenvLoaded) {
    dotenv.config({ quiet: true });
    dotenvLoaded = true;
  }

  const merged: Record<string, string | undefined> = {
    ...process.env,
    ...overrides,
  };

  const parsed = EnvSchema.parse(merged);

  const rawCredsPath =
    nonEmpty(parsed.FIREBASE_CREDENTIALS_PATH) ??
    nonEmpty(parsed.FIREBASE_CREDENTIALS) ??
    DEFAULT_CREDENTIALS_RELATIVE_PATH;

  const resolvedCredsPath = path.isAbsolute(rawCredsPath)
    ? rawCredsPath
    : path.resolve(process.cwd(), rawCredsPath);

  const rawCredsJson =
    nonEmpty(parsed.FIREBASE_SERVICE_ACCOUNT_JSON) ??
    nonEmpty(parsed.FIREBASE_CREDENTIALS_JSON);

  const gatewayApiKey =
    nonEmpty(parsed.GATEWAY_API_KEY) ??
    nonEmpty(parsed.FIREBASE_API_SERVICE_KEY) ??
    nonEmpty(parsed.SERVICE_API_KEY);

  return {
    nodeEnv: parsed.NODE_ENV,
    host: parsed.HOST,
    port: parsed.PORT,
    corsOrigin: parsed.CORS_ORIGIN,
    logLevel: parsed.LOG_LEVEL,
    firebaseProjectId: parsed.FIREBASE_PROJECT_ID,
    firebaseDatabaseId: parsed.FIREBASE_DATABASE_ID,
    firebaseRegion: parsed.FIREBASE_REGION,
    firebaseCollectionsPrefix: parsed.FIREBASE_COLLECTIONS_PREFIX.trim(),
    firebaseCredentialsPath: resolvedCredsPath,
    firebaseCredentialsJson: rawCredsJson,
    firestoreMode: parsed.FIRESTORE_MODE,
    gatewayApiKey,
    cacheTtlPublicSeconds: parsed.CACHE_TTL_PUBLIC_SECONDS,
    cacheTtlProtectedSeconds: parsed.CACHE_TTL_PROTECTED_SECONDS,
    cacheMaxEntries: parsed.CACHE_MAX_ENTRIES,
    rateLimitMax: parsed.RATE_LIMIT_MAX,
    rateLimitWindowMs: parsed.RATE_LIMIT_WINDOW_MS,
    bakongMock: parsed.BAKONG_MOCK ?? false,
    bakongCurrency: parsed.BAKONG_CURRENCY,
    qrTtlSeconds: parsed.QR_TTL_SECONDS,
  };
}

function nonEmpty(value: string | undefined): string | undefined {
  if (typeof value !== 'string') {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}
