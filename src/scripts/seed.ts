import { buildGatewayApp } from '../app.js';
import { loadEnvConfig } from '../config/env.js';
import { MockFirestoreDataSource } from '../data/mock-firestore-datasource.js';
import {
  createScenarioDataset,
  type SeedScenarioName,
} from '../fixtures/tri-scenario.js';
import { containsForbiddenKeys } from '../utils/sanitizer.js';

function parseScenario(arg: string | undefined): SeedScenarioName {
  if (arg === 'clean' || arg === 'demo' || arg === 'stress') {
    return arg;
  }
  throw new Error(`Invalid seed scenario '${arg ?? ''}'. Expected: clean | demo | stress.`);
}

async function main(): Promise<void> {
  const scenario = parseScenario(process.argv[2]);
  const dataset = createScenarioDataset(scenario);
  const testApiKey = `seed-verify-${scenario}-key`;

  const config = loadEnvConfig({
    NODE_ENV: 'test',
    LOG_LEVEL: 'silent',
    FIRESTORE_MODE: scenario,
    GATEWAY_API_KEY: testApiKey,
  });

  const dataSource = new MockFirestoreDataSource(scenario, { dataset });
  const { app } = await buildGatewayApp({
    config,
    dataSource,
    enableRateLimit: false,
  });

  try {
    const [healthRes, bootstrapRes, homeRes, productsRes, ordersRes] = await Promise.all([
      app.inject({ method: 'GET', url: '/health?ping=1' }),
      app.inject({ method: 'GET', url: '/api/firebase/bootstrap' }),
      app.inject({ method: 'GET', url: '/api/firebase/home' }),
      app.inject({ method: 'GET', url: '/api/firebase/products?per_page=12' }),
      app.inject({
        method: 'GET',
        url: '/api/firebase/orders',
        headers: { 'X-API-Key': testApiKey },
      }),
    ]);

    const statusCodes = [
      healthRes.statusCode,
      bootstrapRes.statusCode,
      homeRes.statusCode,
      productsRes.statusCode,
      ordersRes.statusCode,
    ];
    if (statusCodes.some((code) => code !== 200)) {
      throw new Error(`Seed verification returned non-200 status codes: ${statusCodes.join(', ')}`);
    }

    const payloads = [
      bootstrapRes.json(),
      homeRes.json(),
      productsRes.json(),
      ordersRes.json(),
    ];
    for (const payload of payloads) {
      const leaks = containsForbiddenKeys(payload);
      if (leaks.length > 0) {
        throw new Error(`Forbidden sensitive keys leaked: ${leaks.join(', ')}`);
      }
    }

    const productsBody = productsRes.json() as {
      meta: { total: number };
      facets: { all_products_count: number };
    };

    const rawCounts = {
      categories: dataset.categories.length,
      products: dataset.products.length,
      variants: dataset.products.reduce(
        (acc, p) => acc + (Array.isArray(p['variants']) ? p['variants'].length : 0),
        0,
      ),
      reviews: dataset.reviews.length,
      discounts: dataset.discounts.length,
      settings: dataset.settings.length,
      orders: dataset.orders.length,
      payments: dataset.payments.length,
    };

    console.log(
      JSON.stringify(
        {
          ok: true,
          scenario,
          ready: true,
          raw_document_counts: rawCounts,
          published_products_served: productsBody.meta.total,
          security_zero_pii_verified: true,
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
  console.error(`Seed runner failed: ${message}`);
  process.exit(1);
});
