import type {
  ProductDetailsRawDto,
} from '../../contracts/firebase-api.js';

const MONTHS_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

interface TimestampLike {
  toDate: () => Date;
}

interface RawTimestampShape {
  _seconds: number;
  _nanoseconds?: number;
}

function isTimestampLike(value: unknown): value is TimestampLike {
  return (
    typeof value === 'object' &&
    value !== null &&
    'toDate' in value &&
    typeof (value as TimestampLike).toDate === 'function'
  );
}

function isRawTimestampShape(value: unknown): value is RawTimestampShape {
  return (
    typeof value === 'object' &&
    value !== null &&
    '_seconds' in value &&
    typeof (value as RawTimestampShape)._seconds === 'number'
  );
}

/**
 * Recursively converts Cloud Firestore Timestamp instances and Dates
 * into plain ISO-8601 UTC strings for safe caching and Zod validation.
 */
export function normalizeFirestoreValue(value: unknown): unknown {
  if (value === null || value === undefined) {
    return value;
  }

  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? new Date().toISOString() : value.toISOString();
  }

  if (isTimestampLike(value)) {
    const date = value.toDate();
    return Number.isNaN(date.getTime()) ? new Date().toISOString() : date.toISOString();
  }

  if (isRawTimestampShape(value)) {
    const ms = value._seconds * 1000 + Math.floor((value._nanoseconds ?? 0) / 1_000_000);
    return new Date(ms).toISOString();
  }

  if (Array.isArray(value)) {
    return value.map((item) => normalizeFirestoreValue(item));
  }

  if (typeof value === 'object') {
    const input = value as Record<string, unknown>;
    const normalized: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(input)) {
      normalized[k] = normalizeFirestoreValue(v);
    }
    return normalized;
  }

  return value;
}

export function toIsoStringOrNull(value: unknown): string | null {
  if (value === null || value === undefined || value === '') {
    return null;
  }

  const normalized = normalizeFirestoreValue(value);
  if (typeof normalized === 'string') {
    const parsed = Date.parse(normalized);
    return Number.isNaN(parsed) ? null : new Date(parsed).toISOString();
  }

  if (typeof normalized === 'number' && Number.isFinite(normalized)) {
    return new Date(normalized).toISOString();
  }

  return null;
}

export function toIsoStringOrNow(value: unknown): string {
  return toIsoStringOrNull(value) ?? new Date().toISOString();
}

/**
 * Matches PHP `Carbon::format('M d, Y')` (e.g. `Nov 27, 2026`, `Nov 05, 2026`).
 */
export function formatShortDate(isoTimestamp: string): string {
  const parsed = new Date(isoTimestamp);
  const safeDate = Number.isNaN(parsed.getTime()) ? new Date() : parsed;
  const month = MONTHS_SHORT[safeDate.getUTCMonth()] ?? 'Jan';
  const day = String(safeDate.getUTCDate()).padStart(2, '0');
  const year = safeDate.getUTCFullYear();
  return `${month} ${day}, ${year}`;
}

/**
 * Normalizes Firestore product `details`, which `FirebaseFirestoreService.php`
 * serializes as `[]` when empty or `{ fabric, care, fit, shipping }` when populated.
 */
export function normalizeProductDetails(raw: unknown): ProductDetailsRawDto {
  if (!raw || Array.isArray(raw) || typeof raw !== 'object') {
    return {
      fabric: null,
      care: null,
      fit: null,
      shipping: null,
    };
  }

  const map = raw as Record<string, unknown>;
  return {
    fabric: asNullableNonEmptyString(map['fabric']),
    care: asNullableNonEmptyString(map['care']),
    fit: asNullableNonEmptyString(map['fit']),
    shipping: asNullableNonEmptyString(map['shipping']),
  };
}

export function asNullableNonEmptyString(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function asString(value: unknown, fallback = ''): string {
  if (typeof value === 'string') {
    return value;
  }
  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  return fallback;
}

export function asNullableString(value: unknown): string | null {
  if (value === null || value === undefined) {
    return null;
  }
  return asString(value);
}

export function asInt(value: unknown, fallback = 0): number {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return Math.trunc(value);
  }
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) {
      return Math.trunc(parsed);
    }
  }
  return fallback;
}

export function asNullableInt(value: unknown): number | null {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    return Math.trunc(value);
  }
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) {
      return Math.trunc(parsed);
    }
  }
  return null;
}

export function asFloat(value: unknown, fallback = 0): number {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) {
      return parsed;
    }
  }
  return fallback;
}

export function asBoolean(value: unknown, fallback = false): boolean {
  if (typeof value === 'boolean') {
    return value;
  }
  if (typeof value === 'number') {
    return value !== 0;
  }
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    if (['1', 'true', 'yes', 'on'].includes(normalized)) return true;
    if (['0', 'false', 'no', 'off', ''].includes(normalized)) return false;
  }
  return fallback;
}
