import fs from 'node:fs/promises';
import path from 'node:path';
import { buildGatewayApp } from '../app.js';
import { loadEnvConfig } from '../config/env.js';
import { MockFirestoreDataSource } from '../data/mock-firestore-datasource.js';

async function main(): Promise<void> {
  const baseConfig = loadEnvConfig({
    NODE_ENV: 'production',
    LOG_LEVEL: 'silent',
    FIRESTORE_MODE: 'demo',
    GATEWAY_API_KEY: 'openapi-export-placeholder',
  });

  const { app } = await buildGatewayApp({
    config: baseConfig,
    dataSource: new MockFirestoreDataSource('demo'),
    enableRateLimit: false,
  });

  try {
    const document = app.swagger();
    const outPath = path.resolve(process.cwd(), 'openapi.json');
    await fs.writeFile(outPath, `${JSON.stringify(document, null, 2)}\n`, 'utf8');

    const pathCount = Object.keys(document.paths ?? {}).length;
    console.log(
      JSON.stringify(
        {
          ok: true,
          file: 'openapi.json',
          openapi: (document as { openapi?: string }).openapi ?? '3.1.0',
          paths: pathCount,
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
  console.error(`Failed to export OpenAPI schema: ${message}`);
  process.exit(1);
});
