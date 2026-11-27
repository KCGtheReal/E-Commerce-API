import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import fastifySwagger from '@fastify/swagger';
import fastifySwaggerUi from '@fastify/swagger-ui';
import Fastify, { type FastifyError, type FastifyInstance } from 'fastify';
import {
  hasZodFastifySchemaValidationErrors,
  isResponseSerializationError,
  jsonSchemaTransform,
  jsonSchemaTransformObject,
  serializerCompiler,
  validatorCompiler,
} from 'fastify-type-provider-zod';
import {
  API_HEADERS,
  HTTP_STATUS,
  OPENAPI_SPEC_PATH,
  RESPONSE_SOURCE,
  SWAGGER_DOCS_PATH,
  type ApiErrorResponse,
} from '../contracts/firebase-api.js';
import { SingleflightTtlCache } from './cache/ttl-cache.js';
import { loadEnvConfig, type GatewayConfig } from './config/env.js';
import { createFirestoreDataSource } from './data/create-datasource.js';
import type { FirestoreDataSource } from './data/firestore-datasource.js';
import { FirestoreConnectionError } from './data/live-firestore-datasource.js';
import { FirestoreGatewayRepository } from './repositories/firestore-gateway.repository.js';
import { registerGatewayRoutes } from './routes/gateway.routes.js';
import { registerOpenApiSchemaComponents } from './schemas/gateway.schemas.js';
import { GatewayNotFoundError, GatewayService } from './services/gateway.service.js';

export interface BuildAppOptions {
  readonly config?: GatewayConfig;
  readonly dataSource?: FirestoreDataSource;
  readonly cache?: SingleflightTtlCache;
  readonly enableRateLimit?: boolean;
}

export interface GatewayAppContext {
  readonly app: FastifyInstance;
  readonly config: GatewayConfig;
  readonly dataSource: FirestoreDataSource;
  readonly cache: SingleflightTtlCache;
}

export async function buildGatewayApp(
  options: BuildAppOptions = {},
): Promise<GatewayAppContext> {
  const config = options.config ?? loadEnvConfig();
  const dataSource = options.dataSource ?? createFirestoreDataSource(config);
  const cache = options.cache ?? new SingleflightTtlCache(config.cacheMaxEntries);

  const repository = new FirestoreGatewayRepository(dataSource, cache, config);
  const gatewayService = new GatewayService(repository);

  registerOpenApiSchemaComponents();

  const app = Fastify({
    logger: config.logLevel === 'silent' ? false : { level: config.logLevel },
  });

  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

  await app.register(cors, {
    origin:
      config.corsOrigin === '*'
        ? true
        : config.corsOrigin
            .split(',')
            .map((entry) => entry.trim())
            .filter((entry) => entry.length > 0),
    methods: ['GET', 'POST', 'OPTIONS'],
    allowedHeaders: [
      API_HEADERS.API_KEY,
      API_HEADERS.LOCALE,
      API_HEADERS.ACCEPT_LANGUAGE,
      API_HEADERS.CURRENCY,
      API_HEADERS.ACCEPT,
      API_HEADERS.CONTENT_TYPE,
    ],
  });

  await app.register(helmet, {
    // Allow interactive Swagger UI inline scripts/styles on /docs
    contentSecurityPolicy: false,
  });

  if (options.enableRateLimit !== false) {
    await app.register(rateLimit, {
      max: config.rateLimitMax,
      timeWindow: config.rateLimitWindowMs,
      allowList: (req) => req.url.startsWith('/health') || req.url.startsWith('/docs'),
      errorResponseBuilder: (_req, context): ApiErrorResponse => ({
        success: false,
        source: RESPONSE_SOURCE,
        message: `Rate limit exceeded. Retry in ${Math.ceil(context.ttl / 1000)} seconds.`,
        code: 'RATE_LIMITED',
      }),
    });
  }

  await app.register(fastifySwagger, {
    openapi: {
      openapi: '3.1.0',
      info: {
        title: 'RESET Store — Firebase Cloud Firestore Gateway API',
        description:
          'Read-only Fastify v5 + TypeScript + Zod gateway reading non-PII mirrored RESET Store collections from Google Cloud Firestore (`reset-store-ecommerce`, `asia-southeast1`) with short-TTL singleflight caching and `X-API-Key` isolation for back-office collections.',
        version: '1.0.0',
      },
      servers: [
        {
          url: `http://127.0.0.1:${config.port}`,
          description: 'Local Development Gateway',
        },
      ],
      tags: [
        { name: 'Operational', description: 'Health & readiness diagnostics' },
        { name: 'Storefront', description: 'Public zero-PII catalog, bootstrap & review reads' },
        {
          name: 'Back-Office (API Key)',
          description: 'Protected orders, payments, discounts & cache controls (requires X-API-Key)',
        },
      ],
      components: {
        securitySchemes: {
          ApiKeyAuth: {
            type: 'apiKey',
            in: 'header',
            name: API_HEADERS.API_KEY,
            description: 'Service API key configured via GATEWAY_API_KEY',
          },
        },
      },
    },
    transform: jsonSchemaTransform,
    transformObject: jsonSchemaTransformObject,
  });

  await app.register(fastifySwaggerUi, {
    routePrefix: SWAGGER_DOCS_PATH,
    uiConfig: {
      docExpansion: 'list',
      deepLinking: true,
      displayRequestDuration: true,
      persistAuthorization: true,
    },
  });

  app.get(
    OPENAPI_SPEC_PATH,
    {
      schema: {
        hide: true,
      },
    },
    async () => app.swagger(),
  );

  registerGatewayRoutes(app, {
    config,
    dataSource,
    cache,
    gatewayService,
  });

  app.setNotFoundHandler((request, reply) => {
    const payload: ApiErrorResponse = {
      success: false,
      source: RESPONSE_SOURCE,
      message: `Route '${request.method} ${request.url}' not found.`,
      code: 'NOT_FOUND',
    };
    return reply.code(HTTP_STATUS.NOT_FOUND).send(payload);
  });

  app.setErrorHandler((err: FastifyError | Error, request, reply) => {
    if (hasZodFastifySchemaValidationErrors(err)) {
      const errors: Record<string, string[]> = {};
      for (const issue of err.validation) {
        const rawPath = issue.instancePath?.replace(/^\//, '').replace(/\//g, '.') ?? '';
        const field = rawPath || 'request';
        const list = errors[field] ?? [];
        list.push(issue.message ?? 'Invalid value.');
        errors[field] = list;
      }

      const payload: ApiErrorResponse = {
        success: false,
        source: RESPONSE_SOURCE,
        message: 'Validation failed.',
        code: 'VALIDATION_ERROR',
        errors,
      };
      return reply.code(HTTP_STATUS.UNPROCESSABLE_ENTITY).send(payload);
    }

    if (err instanceof GatewayNotFoundError) {
      const payload: ApiErrorResponse = {
        success: false,
        source: RESPONSE_SOURCE,
        message: err.message,
        code: 'NOT_FOUND',
      };
      return reply.code(HTTP_STATUS.NOT_FOUND).send(payload);
    }

    if (err instanceof FirestoreConnectionError) {
      request.log.error({ err: err.message }, 'Firestore unavailable');
      const payload: ApiErrorResponse = {
        success: false,
        source: RESPONSE_SOURCE,
        message: 'Cloud Firestore is temporarily unavailable.',
        code: 'FIRESTORE_UNAVAILABLE',
      };
      return reply.code(HTTP_STATUS.SERVICE_UNAVAILABLE).send(payload);
    }

    const fastifyErr = err as FastifyError;
    if (fastifyErr.statusCode === HTTP_STATUS.TOO_MANY_REQUESTS) {
      const payload: ApiErrorResponse = {
        success: false,
        source: RESPONSE_SOURCE,
        message: fastifyErr.message || 'Too many requests.',
        code: 'RATE_LIMITED',
      };
      return reply.code(HTTP_STATUS.TOO_MANY_REQUESTS).send(payload);
    }

    if (
      typeof fastifyErr.statusCode === 'number' &&
      fastifyErr.statusCode >= 400 &&
      fastifyErr.statusCode < 500
    ) {
      const payload: ApiErrorResponse = {
        success: false,
        source: RESPONSE_SOURCE,
        message: fastifyErr.message || 'Bad request.',
        code: 'BAD_REQUEST',
      };
      return reply.code(fastifyErr.statusCode).send(payload);
    }

    if (isResponseSerializationError(err)) {
      request.log.error({ issues: err.cause?.issues }, 'Response schema serialization error');
    } else {
      request.log.error({ err: err.message }, 'Unhandled gateway error');
    }

    const payload: ApiErrorResponse = {
      success: false,
      source: RESPONSE_SOURCE,
      message: 'An unexpected gateway error occurred.',
      code: 'SERVER_ERROR',
    };
    return reply.code(HTTP_STATUS.INTERNAL_SERVER_ERROR).send(payload);
  });

  await app.ready();

  return {
    app,
    config,
    dataSource,
    cache,
  };
}

export function buildGatewayAppSimple(): Promise<GatewayAppContext> {
  return buildGatewayApp();
}
