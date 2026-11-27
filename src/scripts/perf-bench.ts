import { performance } from 'node:perf_hooks';
import { buildGatewayApp } from '../app.js';
import { loadEnvConfig } from '../config/env.js';
import { MockFirestoreDataSource } from '../data/mock-firestore-datasource.js';

interface BenchStats {
  readonly endpoint: string;
  readonly coldMs: number;
  readonly warmAvgMs: number;
  readonly warmP95Ms: number;
  readonly warmMaxMs: number;
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return Math.round((sorted[idx] ?? 0) * 100) / 100;
}

function roundMs(value: number): number {
  return Math.round(value * 100) / 100;
}

async function main(): Promise<void> {
  const benchKey = 'perf-bench-local-key';
  const config = loadEnvConfig({
    NODE_ENV: 'test',
    LOG_LEVEL: 'silent',
    FIRESTORE_MODE: 'stress',
    GATEWAY_API_KEY: benchKey,
    CACHE_TTL_PUBLIC_SECONDS: '60',
    CACHE_TTL_PROTECTED_SECONDS: '15',
  });

  const dataSource = new MockFirestoreDataSource('stress');
  const { app, cache } = await buildGatewayApp({
    config,
    dataSource,
    enableRateLimit: false,
  });

  const targets: Array<{ url: string; headers?: Record<string, string> }> = [
    { url: '/api/firebase/products?page=1&per_page=12' },
    { url: '/api/firebase/products?q=Archive&size=M&sort=price_low' },
    { url: '/api/firebase/home' },
    { url: '/api/firebase/search/suggest?q=Archive' },
    { url: '/api/firebase/bootstrap' },
    { url: '/api/firebase/orders?page=1&per_page=20', headers: { 'X-API-Key': benchKey } },
  ];

  const results: BenchStats[] = [];

  try {
    // 1. Cold & Warm latency benchmarks under 520+ products stress dataset
    for (const target of targets) {
      cache.invalidate(['all']);
      const coldStart = performance.now();
      const coldRes = await app.inject({
        method: 'GET',
        url: target.url,
        headers: target.headers,
      });
      const coldMs = roundMs(performance.now() - coldStart);
      if (coldRes.statusCode !== 200) {
        throw new Error(`Benchmark target ${target.url} failed with HTTP ${coldRes.statusCode}`);
      }

      const warmLatencies: number[] = [];
      for (let i = 0; i < 40; i += 1) {
        const start = performance.now();
        const res = await app.inject({
          method: 'GET',
          url: target.url,
          headers: target.headers,
        });
        warmLatencies.push(performance.now() - start);
        if (res.statusCode !== 200) {
          throw new Error(`Warm benchmark ${target.url} failed with HTTP ${res.statusCode}`);
        }
      }

      const sorted = [...warmLatencies].sort((a, b) => a - b);
      const warmAvg =
        warmLatencies.reduce((sum, val) => sum + val, 0) / warmLatencies.length;

      results.push({
        endpoint: target.url,
        coldMs,
        warmAvgMs: roundMs(warmAvg),
        warmP95Ms: percentile(sorted, 95),
        warmMaxMs: roundMs(sorted[sorted.length - 1] ?? 0),
      });
    }

    // 2. Verify singleflight coalescing on 25 simultaneous cold misses
    cache.invalidate(['all']);
    dataSource.resetReadCounts();
    const burst = await Promise.all(
      Array.from({ length: 25 }, () =>
        app.inject({ method: 'GET', url: '/api/firebase/products?page=1&per_page=12' }),
      ),
    );
    if (burst.some((r) => r.statusCode !== 200)) {
      throw new Error('Singleflight burst test had non-200 response');
    }
    const productsReadsDuringBurst = dataSource.getReadCount('products');
    if (productsReadsDuringBurst !== 1) {
      throw new Error(
        `Expected 1 Firestore collection read during 25-way burst, got ${productsReadsDuringBurst}`,
      );
    }

    const slowWarm = results.filter((r) => r.warmP95Ms >= 50);
    if (slowWarm.length > 0) {
      throw new Error(`Warm p95 exceeded 50ms threshold on: ${slowWarm.map((r) => r.endpoint).join(', ')}`);
    }

    console.log(
      JSON.stringify(
        {
          ok: true,
          scenario: 'stress (520 products)',
          singleflight_25_burst_product_reads: productsReadsDuringBurst,
          results,
        },
        null,
        2,
      ),
    );
  } finally {
    await app.close();
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`Performance benchmark failed: ${message}`);
  process.exit(1);
});
