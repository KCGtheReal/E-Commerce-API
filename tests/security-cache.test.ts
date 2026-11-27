import { describe, expect, it } from 'vitest';
import type {
  CacheInvalidateResponse,
  DiscountsListResponse,
  OrderDetailResponse,
  OrdersListResponse,
  PaymentsListResponse,
  ValidateDiscountResponse,
} from '../contracts/firebase-api.js';
import { buildGatewayApp } from '../src/app.js';
import { SingleflightTtlCache } from '../src/cache/ttl-cache.js';
import { loadEnvConfig } from '../src/config/env.js';
import { LiveFirestoreDataSource } from '../src/data/live-firestore-datasource.js';
import { MockFirestoreDataSource } from '../src/data/mock-firestore-datasource.js';
import { createDemoDataset } from '../src/fixtures/tri-scenario.js';
import { normalizeFirestoreValue } from '../src/utils/firestore-normalize.js';
import { containsForbiddenKeys } from '../src/utils/sanitizer.js';

const SECRET_KEY = 'super-secure-local-gateway-key-01';

describe('Security, Zero-PII, Discount Parity & Singleflight Cache Suite', () => {
  it('enforces X-API-Key (401 missing, 403 invalid, 200 valid) and fail-closed 503 when unconfigured', async () => {
    const protectedEndpoints: Array<{ method: 'GET' | 'POST'; url: string; payload?: object }> = [
      { method: 'GET', url: '/api/firebase/orders' },
      { method: 'GET', url: '/api/firebase/orders/RST-20261127-0001' },
      { method: 'GET', url: '/api/firebase/payments' },
      { method: 'GET', url: '/api/firebase/discounts' },
      { method: 'GET', url: '/api/firebase/discounts/validate?code=RESET10' },
      { method: 'POST', url: '/api/firebase/cache/invalidate', payload: { scopes: ['all'] } },
    ];

    // 1. Fail-closed 503 when GATEWAY_API_KEY is unset
    const unconfiguredCtx = await buildGatewayApp({
      config: loadEnvConfig({
        NODE_ENV: 'test',
        LOG_LEVEL: 'silent',
        FIRESTORE_MODE: 'demo',
        GATEWAY_API_KEY: '',
        FIREBASE_API_SERVICE_KEY: '',
        SERVICE_API_KEY: '',
      }),
      dataSource: new MockFirestoreDataSource('demo'),
      enableRateLimit: false,
    });

    for (const ep of protectedEndpoints) {
      const res = await unconfiguredCtx.app.inject({
        method: ep.method,
        url: ep.url,
        headers: { 'X-API-Key': 'any-key' },
        payload: ep.payload,
      });
      expect(res.statusCode).toBe(503);
    }
    await unconfiguredCtx.app.close();

    // 2. Configured key checks (401, 403, 200)
    const configuredCtx = await buildGatewayApp({
      config: loadEnvConfig({
        NODE_ENV: 'test',
        LOG_LEVEL: 'silent',
        FIRESTORE_MODE: 'demo',
        GATEWAY_API_KEY: SECRET_KEY,
      }),
      dataSource: new MockFirestoreDataSource('demo'),
      enableRateLimit: false,
    });

    try {
      for (const ep of protectedEndpoints) {
        const missingRes = await configuredCtx.app.inject({
          method: ep.method,
          url: ep.url,
          payload: ep.payload,
        });
        expect(missingRes.statusCode).toBe(401);

        const wrongRes = await configuredCtx.app.inject({
          method: ep.method,
          url: ep.url,
          headers: { 'X-API-Key': 'wrong-key-value' },
          payload: ep.payload,
        });
        expect(wrongRes.statusCode).toBe(403);

        const validRes = await configuredCtx.app.inject({
          method: ep.method,
          url: ep.url,
          headers: { 'X-API-Key': SECRET_KEY },
          payload: ep.payload,
        });
        expect(validRes.statusCode).toBe(200);
      }
    } finally {
      await configuredCtx.app.close();
    }
  });

  it('strips all FORBIDDEN_SENSITIVE_KEYS recursively and returns formatted Order/Payment/Discount DTOs', async () => {
    const ctx = await buildGatewayApp({
      config: loadEnvConfig({
        NODE_ENV: 'test',
        LOG_LEVEL: 'silent',
        FIRESTORE_MODE: 'demo',
        GATEWAY_API_KEY: SECRET_KEY,
      }),
      dataSource: new MockFirestoreDataSource('demo'),
      enableRateLimit: false,
    });

    try {
      const ordersRes = await ctx.app.inject({
        method: 'GET',
        url: '/api/firebase/orders?status=paid&province=Phnom%20Penh',
        headers: { 'X-API-Key': SECRET_KEY, 'X-Locale': 'km' },
      });
      expect(ordersRes.statusCode).toBe(200);
      const ordersBody = ordersRes.json() as OrdersListResponse;
      expect(ordersBody.data).toHaveLength(1);
      expect(containsForbiddenKeys(ordersBody)).toEqual([]);
      expect(ordersBody.data[0]?.status_label).toBe('បានទូទាត់រួចរាល់');
      expect(ordersBody.data[0]?.status_color).toBe('success');

      const orderDetailRes = await ctx.app.inject({
        method: 'GET',
        url: '/api/firebase/orders/RST-20261127-0001',
        headers: { 'X-API-Key': SECRET_KEY },
      });
      expect(orderDetailRes.statusCode).toBe(200);
      const detailBody = orderDetailRes.json() as OrderDetailResponse;
      expect(containsForbiddenKeys(detailBody)).toEqual([]);
      expect(detailBody.payments).toHaveLength(1);
      expect(detailBody.payments[0]?.formatted_amount).toBe('232,500 ៛');

      const paymentsRes = await ctx.app.inject({
        method: 'GET',
        url: '/api/firebase/payments?status=pending',
        headers: { 'X-API-Key': SECRET_KEY },
      });
      expect(paymentsRes.statusCode).toBe(200);
      const paymentsBody = paymentsRes.json() as PaymentsListResponse;
      expect(containsForbiddenKeys(paymentsBody)).toEqual([]);
      expect(paymentsBody.data[0]?.is_expired).toBe(false);
      expect(paymentsBody.data[0]?.time_remaining_seconds).toBeGreaterThan(0);

      const reviewsRes = await ctx.app.inject({ method: 'GET', url: '/api/firebase/reviews' });
      expect(reviewsRes.statusCode).toBe(200);
      expect(containsForbiddenKeys(reviewsRes.json())).toEqual([]);
    } finally {
      await ctx.app.close();
    }
  });

  it('validates discounts with exact Discount.php parity (percentage, fixed_amount, free_shipping & failure reasons)', async () => {
    const dataset = createDemoDataset();
    dataset.discounts.push(
      {
        id: 10,
        code: 'PASTEXPIRED',
        type: 'percentage',
        value: 20,
        min_spend_cents: 0,
        max_uses: 10,
        used_count: 1,
        starts_at: '2025-01-01T00:00:00.000Z',
        expires_at: '2025-02-01T00:00:00.000Z',
        is_active: true,
        updated_at: '2025-01-01T00:00:00.000Z',
      },
      {
        id: 11,
        code: 'MAXEDOUT',
        type: 'percentage',
        value: 20,
        min_spend_cents: 0,
        max_uses: 5,
        used_count: 5,
        starts_at: null,
        expires_at: null,
        is_active: true,
        updated_at: '2026-01-01T00:00:00.000Z',
      },
      {
        id: 12,
        code: 'FUTURECODE',
        type: 'percentage',
        value: 20,
        min_spend_cents: 0,
        max_uses: null,
        used_count: 0,
        starts_at: '2099-01-01T00:00:00.000Z',
        expires_at: null,
        is_active: true,
        updated_at: '2026-01-01T00:00:00.000Z',
      },
    );

    const ctx = await buildGatewayApp({
      config: loadEnvConfig({
        NODE_ENV: 'test',
        LOG_LEVEL: 'silent',
        FIRESTORE_MODE: 'demo',
        GATEWAY_API_KEY: SECRET_KEY,
      }),
      dataSource: new MockFirestoreDataSource('demo', { dataset }),
      enableRateLimit: false,
    });

    try {
      const listRes = await ctx.app.inject({
        method: 'GET',
        url: '/api/firebase/discounts?active_only=1',
        headers: { 'X-API-Key': SECRET_KEY },
      });
      expect(listRes.statusCode).toBe(200);
      const listBody = listRes.json() as DiscountsListResponse;
      expect(listBody.data.map((d) => d.code)).toEqual(['RESET10', 'FREESHIP', 'STARTFRESH']);

      // Valid percentage
      const v1 = await ctx.app.inject({
        method: 'GET',
        url: '/api/firebase/discounts/validate?code=reset10&subtotal_cents=250000',
        headers: { 'X-API-Key': SECRET_KEY },
      });
      expect(v1.statusCode).toBe(200);
      expect((v1.json() as ValidateDiscountResponse)).toMatchObject({
        valid: true,
        reason: null,
        code: 'RESET10',
        calculated_discount_cents: 25000,
        formatted_calculated_discount: '25,000 ៛',
      });

      // Min spend not met
      const v2 = await ctx.app.inject({
        method: 'GET',
        url: '/api/firebase/discounts/validate?code=RESET10&subtotal_cents=50000',
        headers: { 'X-API-Key': SECRET_KEY },
      });
      expect((v2.json() as ValidateDiscountResponse)).toMatchObject({
        valid: false,
        reason: 'MIN_SPEND_NOT_MET',
        calculated_discount_cents: 0,
      });

      // Free shipping Phnom Penh express -> 12,000 KHR
      const v3 = await ctx.app.inject({
        method: 'GET',
        url: '/api/firebase/discounts/validate?code=FREESHIP&subtotal_cents=100000&shipping_method=express&province=Phnom%20Penh',
        headers: { 'X-API-Key': SECRET_KEY },
      });
      expect((v3.json() as ValidateDiscountResponse)).toMatchObject({
        valid: true,
        calculated_discount_cents: 12000,
      });

      // Fixed amount
      const v4 = await ctx.app.inject({
        method: 'GET',
        url: '/api/firebase/discounts/validate?code=STARTFRESH&subtotal_cents=300000',
        headers: { 'X-API-Key': SECRET_KEY },
      });
      expect((v4.json() as ValidateDiscountResponse)).toMatchObject({
        valid: true,
        calculated_discount_cents: 60000,
      });

      // Failure modes
      const checks: Array<[string, string]> = [
        ['DOESNOTEXIST', 'NOT_FOUND'],
        ['EXPIRED50', 'INACTIVE'],
        ['PASTEXPIRED', 'EXPIRED'],
        ['MAXEDOUT', 'USAGE_LIMIT_REACHED'],
        ['FUTURECODE', 'NOT_STARTED'],
      ];
      for (const [code, expectedReason] of checks) {
        const res = await ctx.app.inject({
          method: 'GET',
          url: `/api/firebase/discounts/validate?code=${code}`,
          headers: { 'X-API-Key': SECRET_KEY },
        });
        expect((res.json() as ValidateDiscountResponse).reason).toBe(expectedReason);
      }

      // Missing code -> 422 VALIDATION_ERROR
      const missingCode = await ctx.app.inject({
        method: 'GET',
        url: '/api/firebase/discounts/validate',
        headers: { 'X-API-Key': SECRET_KEY },
      });
      expect(missingCode.statusCode).toBe(422);
      expect(missingCode.json()).toMatchObject({ success: false, code: 'VALIDATION_ERROR' });
    } finally {
      await ctx.app.close();
    }
  });

  it('coalesces concurrent misses via singleflight, honors ?fresh=1, and supports scoped cache invalidation', async () => {
    const dataSource = new MockFirestoreDataSource('demo', { simulatedLatencyMs: 20 });
    const ctx = await buildGatewayApp({
      config: loadEnvConfig({
        NODE_ENV: 'test',
        LOG_LEVEL: 'silent',
        FIRESTORE_MODE: 'demo',
        GATEWAY_API_KEY: SECRET_KEY,
        CACHE_TTL_PUBLIC_SECONDS: '60',
      }),
      dataSource,
      enableRateLimit: false,
    });

    try {
      // 15 concurrent cold requests -> 1 Firestore read per collection
      const burst = await Promise.all(
        Array.from({ length: 15 }, () =>
          ctx.app.inject({ method: 'GET', url: '/api/firebase/products' }),
        ),
      );
      expect(burst.every((r) => r.statusCode === 200)).toBe(true);
      expect(dataSource.getReadCount('products')).toBe(1);
      expect(dataSource.getReadCount('categories')).toBe(1);
      expect(dataSource.getReadCount('settings')).toBe(1);

      // Warm cache hit -> still 1 Firestore read and cached: true
      const warm = await ctx.app.inject({ method: 'GET', url: '/api/firebase/products' });
      expect(warm.json().cached).toBe(true);
      expect(dataSource.getReadCount('products')).toBe(1);

      // ?fresh=1 bypasses cache -> 2 Firestore reads and cached: false
      const fresh = await ctx.app.inject({ method: 'GET', url: '/api/firebase/products?fresh=1' });
      expect(fresh.json().cached).toBe(false);
      expect(dataSource.getReadCount('products')).toBe(2);

      // Scoped invalidation clears products without clearing unrelated scopes
      const invRes = await ctx.app.inject({
        method: 'POST',
        url: '/api/firebase/cache/invalidate',
        headers: { 'X-API-Key': SECRET_KEY },
        payload: { scopes: ['products'] },
      });
      expect(invRes.statusCode).toBe(200);
      const invBody = invRes.json() as CacheInvalidateResponse;
      expect(invBody.invalidated_scopes).toEqual(['products']);
      expect(invBody.cleared_entries).toBe(1);

      const afterInv = await ctx.app.inject({ method: 'GET', url: '/api/firebase/products' });
      expect(afterInv.json().cached).toBe(false);
      expect(dataSource.getReadCount('products')).toBe(3);
    } finally {
      await ctx.app.close();
    }
  });

  it('evicts oldest cache entries under maxEntries ceiling and normalizes Firestore Timestamps', async () => {
    const cache = new SingleflightTtlCache(2);
    await cache.getOrFetch('k1', 'products', 60, async () => 'v1');
    await cache.getOrFetch('k2', 'products', 60, async () => 'v2');
    await cache.getOrFetch('k3', 'products', 60, async () => 'v3');

    const stats = cache.getStats();
    expect(stats.entries).toBe(2);
    expect(stats.evictions).toBe(1);

    const normalized = normalizeFirestoreValue({
      created_at: { toDate: () => new Date('2026-11-27T04:00:00.000Z') },
      updated_at: { _seconds: 1795752000, _nanoseconds: 0 },
    }) as { created_at: string; updated_at: string };
    expect(normalized.created_at).toBe('2026-11-27T04:00:00.000Z');
    expect(normalized.updated_at).toMatch(/^\d{4}-\d{2}-\d{2}T/);

    // Missing service account fails gracefully with 503 FIRESTORE_UNAVAILABLE
    const brokenLiveConfig = loadEnvConfig({
      NODE_ENV: 'test',
      LOG_LEVEL: 'silent',
      FIRESTORE_MODE: 'live',
      FIREBASE_CREDENTIALS_PATH: './non-existent-service-account.json',
      FIREBASE_CREDENTIALS_JSON: '',
      FIREBASE_SERVICE_ACCOUNT_JSON: '',
      GATEWAY_API_KEY: SECRET_KEY,
    });
    const brokenCtx = await buildGatewayApp({
      config: brokenLiveConfig,
      dataSource: new LiveFirestoreDataSource(brokenLiveConfig),
      enableRateLimit: false,
    });
    const health = await brokenCtx.app.inject({ method: 'GET', url: '/health' });
    expect(health.statusCode).toBe(503);
    expect(health.json().status).toBe('degraded');

    const products = await brokenCtx.app.inject({ method: 'GET', url: '/api/firebase/products' });
    expect(products.statusCode).toBe(503);
    expect(products.json()).toMatchObject({
      success: false,
      code: 'FIRESTORE_UNAVAILABLE',
    });
    await brokenCtx.app.close();
  });
});
