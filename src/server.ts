import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildGatewayApp } from './app.js';
import { loadEnvConfig } from './config/env.js';

export async function startServer(): Promise<void> {
  const config = loadEnvConfig();
  const { app } = await buildGatewayApp({ config });

  const shutdown = async (signal: string): Promise<void> => {
    app.log.info({ signal }, 'Shutting down RESET Firebase Gateway API');
    await app.close();
    process.exit(0);
  };

  process.once('SIGINT', () => {
    void shutdown('SIGINT');
  });
  process.once('SIGTERM', () => {
    void shutdown('SIGTERM');
  });

  await app.listen({
    host: config.host,
    port: config.port,
  });

  app.log.info(
    {
      service: 'reset-firebase-gateway',
      mode: config.firestoreMode,
      projectId: config.firebaseProjectId,
      databaseId: config.firebaseDatabaseId,
      port: config.port,
    },
    `RESET Firebase Gateway listening on http://127.0.0.1:${config.port}`,
  );
}

function isDirectExecution(): boolean {
  const entryArg = process.argv[1];
  if (!entryArg) {
    return false;
  }
  const currentFile = path.resolve(fileURLToPath(import.meta.url));
  const invokedFile = path.resolve(entryArg);
  return currentFile === invokedFile;
}

if (isDirectExecution()) {
  startServer().catch((error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`Failed to start RESET Firebase Gateway: ${message}`);
    process.exit(1);
  });
}
