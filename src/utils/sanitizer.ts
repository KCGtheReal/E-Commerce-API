import { FORBIDDEN_SENSITIVE_KEYS } from '../../contracts/firebase-api.js';

const FORBIDDEN_KEY_SET: ReadonlySet<string> = new Set(
  FORBIDDEN_SENSITIVE_KEYS.map((key) => key.toLowerCase()),
);

/**
 * Defense-in-depth recursive PII and secret key scrubber.
 * Strips any object key matching `FORBIDDEN_SENSITIVE_KEYS` (case-insensitive)
 * at any nesting depth before responses leave the gateway.
 */
export function scrubSensitiveKeys<T>(value: T): T {
  if (value === null || value === undefined || typeof value !== 'object') {
    return value;
  }

  if (Array.isArray(value)) {
    return value.map((item) => scrubSensitiveKeys(item)) as unknown as T;
  }

  if (value instanceof Date) {
    return value;
  }

  const input = value as Record<string, unknown>;
  const output: Record<string, unknown> = {};

  for (const [key, entry] of Object.entries(input)) {
    if (FORBIDDEN_KEY_SET.has(key.toLowerCase())) {
      continue;
    }
    output[key] = scrubSensitiveKeys(entry);
  }

  return output as T;
}

export function containsForbiddenKeys(value: unknown): string[] {
  const found: string[] = [];

  function walk(node: unknown, pathPrefix: string): void {
    if (node === null || node === undefined || typeof node !== 'object') {
      return;
    }
    if (Array.isArray(node)) {
      node.forEach((item, idx) => walk(item, `${pathPrefix}[${idx}]`));
      return;
    }
    const record = node as Record<string, unknown>;
    for (const [key, entry] of Object.entries(record)) {
      const currentPath = pathPrefix ? `${pathPrefix}.${key}` : key;
      if (FORBIDDEN_KEY_SET.has(key.toLowerCase())) {
        found.push(currentPath);
      }
      walk(entry, currentPath);
    }
  }

  walk(value, '');
  return found;
}
