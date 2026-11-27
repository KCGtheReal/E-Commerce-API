import type { FastifyRequest } from 'fastify';
import type { Currency, Locale } from '../../contracts/firebase-api.js';

export interface ResolvedRequestContext {
  readonly locale: Locale;
  readonly currency: Currency;
  readonly fresh: boolean;
}

export function parseBooleanParam(value: unknown): boolean | undefined {
  if (value === undefined || value === null || value === '') {
    return undefined;
  }
  if (typeof value === 'boolean') {
    return value;
  }
  if (typeof value === 'number') {
    if (value === 1) return true;
    if (value === 0) return false;
    return undefined;
  }
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    if (['1', 'true', 'yes', 'on'].includes(normalized)) return true;
    if (['0', 'false', 'no', 'off'].includes(normalized)) return false;
  }
  return undefined;
}

export function resolveLocale(
  request: Pick<FastifyRequest, 'headers'>,
  queryLang?: unknown,
): Locale {
  const candidates: unknown[] = [
    request.headers['x-locale'],
    queryLang,
    request.headers['accept-language'],
  ];

  for (const raw of candidates) {
    const str = Array.isArray(raw) ? raw[0] : raw;
    if (typeof str !== 'string') {
      continue;
    }
    const trimmed = str.trim().toLowerCase();
    if (!trimmed) {
      continue;
    }
    const firstTag = trimmed.split(',')[0]?.trim() ?? '';
    const primary = firstTag.slice(0, 2);
    if (primary === 'en' || primary === 'km') {
      return primary;
    }
  }

  return 'en';
}

export function resolveCurrency(
  request: Pick<FastifyRequest, 'headers'>,
  queryCurrency?: unknown,
  fallbackCurrency: Currency = 'KHR',
): Currency {
  const candidates: unknown[] = [
    request.headers['x-currency'],
    queryCurrency,
    fallbackCurrency,
  ];

  for (const raw of candidates) {
    const str = Array.isArray(raw) ? raw[0] : raw;
    if (typeof str !== 'string') {
      continue;
    }
    const normalized = str.trim().toUpperCase();
    if (normalized === 'KHR' || normalized === 'USD') {
      return normalized;
    }
  }

  return 'KHR';
}

export function resolveRequestContext(
  request: Pick<FastifyRequest, 'headers'>,
  query: { lang?: unknown; currency?: unknown; fresh?: unknown } = {},
  fallbackCurrency: Currency = 'KHR',
): ResolvedRequestContext {
  return {
    locale: resolveLocale(request, query.lang),
    currency: resolveCurrency(request, query.currency, fallbackCurrency),
    fresh: parseBooleanParam(query.fresh) === true,
  };
}
