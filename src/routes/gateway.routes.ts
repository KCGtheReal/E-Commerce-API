import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import {
  API_ROUTES,
  GATEWAY_SERVICE_NAME,
  HTTP_STATUS,
  RESPONSE_SOURCE,
  type HealthResponse,
} from '../../contracts/firebase-api.js';
import type { SingleflightTtlCache } from '../cache/ttl-cache.js';
import type { GatewayConfig } from '../config/env.js';
import type { FirestoreDataSource } from '../data/firestore-datasource.js';
import { createApiKeyGuard } from '../plugins/api-key-auth.js';
import {
  ApiErrorResponseSchema,
  BootstrapResponseSchema,
  CacheInvalidateBodySchema,
  CacheInvalidateResponseSchema,
  CategoriesListResponseSchema,
  CategoryDetailResponseSchema,
  CategoryProductsQuerySchema,
  CategorySlugParamsSchema,
  DiscountsListResponseSchema,
  DiscountsQuerySchema,
  GatewayContextQuerySchema,
  HealthQuerySchema,
  HealthResponseSchema,
  HomeResponseSchema,
  OrderDetailResponseSchema,
  OrderNumberParamsSchema,
  OrdersListResponseSchema,
  OrdersQuerySchema,
  PaymentsListResponseSchema,
  PaymentsQuerySchema,
  ProductDetailResponseSchema,
  ProductReviewsQuerySchema,
  ProductReviewsResponseSchema,
  ProductSlugOrIdParamsSchema,
  ProductsQuerySchema,
  ProductsResponseSchema,
  PublicSettingsResponseSchema,
  ReviewsListResponseSchema,
  ReviewsQuerySchema,
  SearchSuggestQuerySchema,
  SearchSuggestResponseSchema,
  ValidateDiscountQuerySchema,
  ValidateDiscountResponseSchema,
} from '../schemas/gateway.schemas.js';
import type { GatewayService } from '../services/gateway.service.js';
import { parseBooleanParam, resolveRequestContext } from '../utils/context.js';

export interface RouteDependencies {
  readonly config: GatewayConfig;
  readonly dataSource: FirestoreDataSource;
  readonly cache: SingleflightTtlCache;
  readonly gatewayService: GatewayService;
}

export function registerGatewayRoutes(
  app: FastifyInstance,
  deps: RouteDependencies,
): void {
  const typedApp = app.withTypeProvider<ZodTypeProvider>();
  const apiKeyGuard = createApiKeyGuard(deps.config.gatewayApiKey);

  // ---------------------------------------------------------------------------
  // 1. Operational & Interactive API Docs
  // ---------------------------------------------------------------------------

  typedApp.get(
    API_ROUTES.HEALTH,
    {
      schema: {
        tags: ['Operational'],
        summary: 'Gateway health & Firestore connectivity status',
        description:
          'Reports runtime service status, Firebase project metadata, in-memory cache metrics, and process uptime. Pass ?ping=1 to run a live Firestore connectivity probe.',
        querystring: HealthQuerySchema,
        response: {
          [HTTP_STATUS.OK]: HealthResponseSchema,
          [HTTP_STATUS.SERVICE_UNAVAILABLE]: HealthResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const shouldPing = parseBooleanParam(request.query.ping) === true;
      const configured = deps.dataSource.isConfigured();
      const connected = shouldPing ? await deps.dataSource.ping() : configured;
      const cacheStats = deps.cache.getStats();
      const isOk = configured && connected;

      const payload: HealthResponse = {
        status: isOk ? 'ok' : 'degraded',
        service: GATEWAY_SERVICE_NAME,
        source: RESPONSE_SOURCE,
        project_id: deps.dataSource.projectId,
        database_id: deps.dataSource.databaseId,
        region: deps.dataSource.region,
        firestore_connected: connected,
        cache_enabled: cacheStats.enabled,
        cache_entries: cacheStats.entries,
        uptime_seconds: Math.round(process.uptime() * 100) / 100,
        timestamp: new Date().toISOString(),
      };

      return reply.code(isOk ? HTTP_STATUS.OK : HTTP_STATUS.SERVICE_UNAVAILABLE).send(payload);
    },
  );

  // ---------------------------------------------------------------------------
  // 2. Public Storefront Read Endpoints (Non-PII)
  // ---------------------------------------------------------------------------

  typedApp.get(
    API_ROUTES.BOOTSTRAP,
    {
      schema: {
        tags: ['Storefront'],
        summary: 'Storefront bootstrap configuration, categories, size guide & pages',
        querystring: GatewayContextQuerySchema,
        response: {
          [HTTP_STATUS.OK]: BootstrapResponseSchema,
          [HTTP_STATUS.SERVICE_UNAVAILABLE]: ApiErrorResponseSchema,
        },
      },
    },
    async (request) => {
      const ctx = resolveRequestContext(request, request.query, deps.config.bakongCurrency);
      return deps.gatewayService.getBootstrap(ctx);
    },
  );

  typedApp.get(
    API_ROUTES.HOME,
    {
      schema: {
        tags: ['Storefront'],
        summary: 'Storefront home payload (categories, featured, new arrivals, best sellers)',
        querystring: GatewayContextQuerySchema,
        response: {
          [HTTP_STATUS.OK]: HomeResponseSchema,
          [HTTP_STATUS.SERVICE_UNAVAILABLE]: ApiErrorResponseSchema,
        },
      },
    },
    async (request) => {
      const ctx = resolveRequestContext(request, request.query, deps.config.bakongCurrency);
      return deps.gatewayService.getHome(ctx);
    },
  );

  typedApp.get(
    API_ROUTES.CATEGORIES,
    {
      schema: {
        tags: ['Storefront'],
        summary: 'List active storefront categories with published product counts',
        querystring: GatewayContextQuerySchema,
        response: {
          [HTTP_STATUS.OK]: CategoriesListResponseSchema,
          [HTTP_STATUS.SERVICE_UNAVAILABLE]: ApiErrorResponseSchema,
        },
      },
    },
    async (request) => {
      const ctx = resolveRequestContext(request, request.query, deps.config.bakongCurrency);
      return deps.gatewayService.getCategories(ctx);
    },
  );

  typedApp.get(
    `${API_ROUTES.CATEGORIES}/:slug`,
    {
      schema: {
        tags: ['Storefront'],
        summary: 'Get active category by slug with paginated published products',
        params: CategorySlugParamsSchema,
        querystring: CategoryProductsQuerySchema,
        response: {
          [HTTP_STATUS.OK]: CategoryDetailResponseSchema,
          [HTTP_STATUS.NOT_FOUND]: ApiErrorResponseSchema,
          [HTTP_STATUS.SERVICE_UNAVAILABLE]: ApiErrorResponseSchema,
        },
      },
    },
    async (request) => {
      const ctx = resolveRequestContext(request, request.query, deps.config.bakongCurrency);
      return deps.gatewayService.getCategoryDetail(request.params.slug, request.query, ctx);
    },
  );

  typedApp.get(
    API_ROUTES.PRODUCTS,
    {
      schema: {
        tags: ['Storefront'],
        summary: 'Filter, search, sort & paginate published products with live shop facets',
        querystring: ProductsQuerySchema,
        response: {
          [HTTP_STATUS.OK]: ProductsResponseSchema,
          [HTTP_STATUS.UNPROCESSABLE_ENTITY]: ApiErrorResponseSchema,
          [HTTP_STATUS.SERVICE_UNAVAILABLE]: ApiErrorResponseSchema,
        },
      },
    },
    async (request) => {
      const ctx = resolveRequestContext(request, request.query, deps.config.bakongCurrency);
      const rawQuery = request.query;
      const mergedSize = rawQuery.size ?? rawQuery['size[]'];
      return deps.gatewayService.getProducts(
        {
          ...rawQuery,
          size: mergedSize,
        },
        ctx,
      );
    },
  );

  typedApp.get(
    `${API_ROUTES.PRODUCTS}/:slugOrId`,
    {
      schema: {
        tags: ['Storefront'],
        summary: 'Get published product detail by slug or numeric ID',
        params: ProductSlugOrIdParamsSchema,
        querystring: GatewayContextQuerySchema,
        response: {
          [HTTP_STATUS.OK]: ProductDetailResponseSchema,
          [HTTP_STATUS.NOT_FOUND]: ApiErrorResponseSchema,
          [HTTP_STATUS.SERVICE_UNAVAILABLE]: ApiErrorResponseSchema,
        },
      },
    },
    async (request) => {
      const ctx = resolveRequestContext(request, request.query, deps.config.bakongCurrency);
      return deps.gatewayService.getProductDetail(request.params.slugOrId, ctx);
    },
  );

  typedApp.get(
    `${API_ROUTES.PRODUCTS}/:slugOrId/reviews`,
    {
      schema: {
        tags: ['Storefront'],
        summary: 'List approved zero-PII reviews for a published product',
        params: ProductSlugOrIdParamsSchema,
        querystring: ProductReviewsQuerySchema,
        response: {
          [HTTP_STATUS.OK]: ProductReviewsResponseSchema,
          [HTTP_STATUS.NOT_FOUND]: ApiErrorResponseSchema,
          [HTTP_STATUS.SERVICE_UNAVAILABLE]: ApiErrorResponseSchema,
        },
      },
    },
    async (request) => {
      const ctx = resolveRequestContext(request, request.query, deps.config.bakongCurrency);
      return deps.gatewayService.getProductReviews(
        request.params.slugOrId,
        {
          ...request.query,
          rating: request.query.rating as 1 | 2 | 3 | 4 | 5 | undefined,
        },
        ctx,
      );
    },
  );

  typedApp.get(
    API_ROUTES.SEARCH_SUGGEST,
    {
      schema: {
        tags: ['Storefront'],
        summary: 'Instant storefront autocomplete suggestions',
        querystring: SearchSuggestQuerySchema,
        response: {
          [HTTP_STATUS.OK]: SearchSuggestResponseSchema,
          [HTTP_STATUS.SERVICE_UNAVAILABLE]: ApiErrorResponseSchema,
        },
      },
    },
    async (request) => {
      const ctx = resolveRequestContext(request, request.query, deps.config.bakongCurrency);
      return deps.gatewayService.getSearchSuggest(request.query, ctx);
    },
  );

  typedApp.get(
    API_ROUTES.SETTINGS,
    {
      schema: {
        tags: ['Storefront'],
        summary: 'Public allowlisted store settings & currency/shipping configuration',
        querystring: GatewayContextQuerySchema,
        response: {
          [HTTP_STATUS.OK]: PublicSettingsResponseSchema,
          [HTTP_STATUS.SERVICE_UNAVAILABLE]: ApiErrorResponseSchema,
        },
      },
    },
    async (request) => {
      const ctx = resolveRequestContext(request, request.query, deps.config.bakongCurrency);
      return deps.gatewayService.getSettings(ctx);
    },
  );

  typedApp.get(
    API_ROUTES.REVIEWS,
    {
      schema: {
        tags: ['Storefront'],
        summary: 'Paginated approved zero-PII storefront reviews across products',
        querystring: ReviewsQuerySchema,
        response: {
          [HTTP_STATUS.OK]: ReviewsListResponseSchema,
          [HTTP_STATUS.SERVICE_UNAVAILABLE]: ApiErrorResponseSchema,
        },
      },
    },
    async (request) => {
      const ctx = resolveRequestContext(request, request.query, deps.config.bakongCurrency);
      return deps.gatewayService.getReviews(
        {
          ...request.query,
          rating: request.query.rating as 1 | 2 | 3 | 4 | 5 | undefined,
        },
        ctx,
      );
    },
  );

  // ---------------------------------------------------------------------------
  // 3. Protected Back-Office & Service Endpoints (Requires X-API-Key)
  // ---------------------------------------------------------------------------

  const protectedSecurity = [{ ApiKeyAuth: [] }];

  typedApp.get(
    API_ROUTES.ORDERS,
    {
      preHandler: apiKeyGuard,
      schema: {
        tags: ['Back-Office (API Key)'],
        security: protectedSecurity,
        summary: 'List PII-sanitized mirrored orders',
        querystring: OrdersQuerySchema,
        response: {
          [HTTP_STATUS.OK]: OrdersListResponseSchema,
          [HTTP_STATUS.UNAUTHORIZED]: ApiErrorResponseSchema,
          [HTTP_STATUS.FORBIDDEN]: ApiErrorResponseSchema,
          [HTTP_STATUS.SERVICE_UNAVAILABLE]: ApiErrorResponseSchema,
        },
      },
    },
    async (request) => {
      const ctx = resolveRequestContext(request, request.query, deps.config.bakongCurrency);
      return deps.gatewayService.getOrders(request.query, ctx);
    },
  );

  typedApp.get(
    `${API_ROUTES.ORDERS}/:number`,
    {
      preHandler: apiKeyGuard,
      schema: {
        tags: ['Back-Office (API Key)'],
        security: protectedSecurity,
        summary: 'Get single PII-sanitized mirrored order and secret-redacted payments',
        params: OrderNumberParamsSchema,
        querystring: GatewayContextQuerySchema,
        response: {
          [HTTP_STATUS.OK]: OrderDetailResponseSchema,
          [HTTP_STATUS.UNAUTHORIZED]: ApiErrorResponseSchema,
          [HTTP_STATUS.FORBIDDEN]: ApiErrorResponseSchema,
          [HTTP_STATUS.NOT_FOUND]: ApiErrorResponseSchema,
          [HTTP_STATUS.SERVICE_UNAVAILABLE]: ApiErrorResponseSchema,
        },
      },
    },
    async (request) => {
      const ctx = resolveRequestContext(request, request.query, deps.config.bakongCurrency);
      return deps.gatewayService.getOrderDetail(request.params.number, ctx);
    },
  );

  typedApp.get(
    API_ROUTES.PAYMENTS,
    {
      preHandler: apiKeyGuard,
      schema: {
        tags: ['Back-Office (API Key)'],
        security: protectedSecurity,
        summary: 'List secret-redacted mirrored Bakong KHQR payment records',
        querystring: PaymentsQuerySchema,
        response: {
          [HTTP_STATUS.OK]: PaymentsListResponseSchema,
          [HTTP_STATUS.UNAUTHORIZED]: ApiErrorResponseSchema,
          [HTTP_STATUS.FORBIDDEN]: ApiErrorResponseSchema,
          [HTTP_STATUS.SERVICE_UNAVAILABLE]: ApiErrorResponseSchema,
        },
      },
    },
    async (request) => {
      const ctx = resolveRequestContext(request, request.query, deps.config.bakongCurrency);
      return deps.gatewayService.getPayments(request.query, ctx);
    },
  );

  typedApp.get(
    API_ROUTES.DISCOUNTS,
    {
      preHandler: apiKeyGuard,
      schema: {
        tags: ['Back-Office (API Key)'],
        security: protectedSecurity,
        summary: 'List mirrored discount/promo rules',
        querystring: DiscountsQuerySchema,
        response: {
          [HTTP_STATUS.OK]: DiscountsListResponseSchema,
          [HTTP_STATUS.UNAUTHORIZED]: ApiErrorResponseSchema,
          [HTTP_STATUS.FORBIDDEN]: ApiErrorResponseSchema,
          [HTTP_STATUS.SERVICE_UNAVAILABLE]: ApiErrorResponseSchema,
        },
      },
    },
    async (request) => {
      const ctx = resolveRequestContext(request, request.query, deps.config.bakongCurrency);
      return deps.gatewayService.getDiscounts(request.query, ctx);
    },
  );

  typedApp.get(
    API_ROUTES.DISCOUNT_VALIDATE,
    {
      preHandler: apiKeyGuard,
      schema: {
        tags: ['Back-Office (API Key)'],
        security: protectedSecurity,
        summary: 'Validate promo code and compute base KHR discount parity amount',
        querystring: ValidateDiscountQuerySchema,
        response: {
          [HTTP_STATUS.OK]: ValidateDiscountResponseSchema,
          [HTTP_STATUS.UNAUTHORIZED]: ApiErrorResponseSchema,
          [HTTP_STATUS.FORBIDDEN]: ApiErrorResponseSchema,
          [HTTP_STATUS.UNPROCESSABLE_ENTITY]: ApiErrorResponseSchema,
          [HTTP_STATUS.SERVICE_UNAVAILABLE]: ApiErrorResponseSchema,
        },
      },
    },
    async (request) => {
      const ctx = resolveRequestContext(request, request.query, deps.config.bakongCurrency);
      return deps.gatewayService.validateDiscount(request.query, ctx);
    },
  );

  typedApp.post(
    API_ROUTES.CACHE_INVALIDATE,
    {
      preHandler: apiKeyGuard,
      schema: {
        tags: ['Back-Office (API Key)'],
        security: protectedSecurity,
        summary: 'Invalidate selected or all in-memory Firestore cache scopes',
        body: CacheInvalidateBodySchema,
        response: {
          [HTTP_STATUS.OK]: CacheInvalidateResponseSchema,
          [HTTP_STATUS.UNAUTHORIZED]: ApiErrorResponseSchema,
          [HTTP_STATUS.FORBIDDEN]: ApiErrorResponseSchema,
          [HTTP_STATUS.UNPROCESSABLE_ENTITY]: ApiErrorResponseSchema,
          [HTTP_STATUS.SERVICE_UNAVAILABLE]: ApiErrorResponseSchema,
        },
      },
    },
    async (request) => {
      return deps.gatewayService.invalidateCache(request.body ?? {});
    },
  );
}
