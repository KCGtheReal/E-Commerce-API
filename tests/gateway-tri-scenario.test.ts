import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  CAMBODIA_PROVINCES,
  DEFAULT_PRODUCT_IMAGE_URL,
  EXPRESS_SHIPPING_FEE_KHR,
  EXPRESS_SHIPPING_PROVINCE,
  SETTINGS_PUBLIC_ALLOWLIST,
  type BootstrapResponse,
  type CategoriesListResponse,
  type CategoryDetailResponse,
  type HomeResponse,
  type ProductDetailResponse,
  type ProductReviewsResponse,
  type ProductsResponse,
  type PublicSettingsResponse,
  type ReviewsListResponse,
  type SearchSuggestResponse,
} from '../contracts/firebase-api.js';
import { buildGatewayApp, type GatewayAppContext } from '../src/app.js';
import { loadEnvConfig } from '../src/config/env.js';
import { MockFirestoreDataSource } from '../src/data/mock-firestore-datasource.js';

const TEST_API_KEY = 'vitest-gateway-test-key-32-chars';

describe('Tri-Scenario Integration Suite (clean, demo, stress)', () => {
  describe('Scenario 1: clean (0 documents)', () => {
    let ctx: GatewayAppContext;

    beforeAll(async () => {
      const config = loadEnvConfig({
        NODE_ENV: 'test',
        LOG_LEVEL: 'silent',
        FIRESTORE_MODE: 'clean',
        GATEWAY_API_KEY: TEST_API_KEY,
      });
      ctx = await buildGatewayApp({
        config,
        dataSource: new MockFirestoreDataSource('clean'),
        enableRateLimit: false,
      });
    });

    afterAll(async () => {
      await ctx.app.close();
    });

    it('handles empty collections gracefully on health, bootstrap, home, products, search & orders', async () => {
      const health = await ctx.app.inject({ method: 'GET', url: '/health?ping=1' });
      expect(health.statusCode).toBe(200);
      expect(health.json()).toMatchObject({
        status: 'ok',
        source: 'firebase',
        firestore_connected: true,
      });

      const bootstrap = await ctx.app.inject({ method: 'GET', url: '/api/firebase/bootstrap' });
      expect(bootstrap.statusCode).toBe(200);
      const bootstrapBody = bootstrap.json() as BootstrapResponse;
      expect(bootstrapBody.source).toBe('firebase');
      expect(bootstrapBody.categories).toEqual([]);
      expect(bootstrapBody.authenticated).toBe(false);
      expect(bootstrapBody.user).toBeNull();
      expect(bootstrapBody.cart).toBeNull();
      expect(bootstrapBody.size_guide.tables).toHaveLength(2);
      expect(bootstrapBody.pages).toHaveLength(6);
      expect(bootstrapBody.settings.provinces).toHaveLength(CAMBODIA_PROVINCES.length);

      const home = await ctx.app.inject({ method: 'GET', url: '/api/firebase/home' });
      expect(home.statusCode).toBe(200);
      expect(home.json()).toMatchObject({
        source: 'firebase',
        categories: [],
        featured_products: [],
        new_arrivals: [],
        best_sellers: [],
      });

      const products = await ctx.app.inject({ method: 'GET', url: '/api/firebase/products' });
      expect(products.statusCode).toBe(200);
      const productsBody = products.json() as ProductsResponse;
      expect(productsBody.data).toEqual([]);
      expect(productsBody.meta).toEqual({
        current_page: 1,
        last_page: 1,
        per_page: 12,
        total: 0,
        from: null,
        to: null,
        has_more_pages: false,
      });

      const suggest = await ctx.app.inject({ method: 'GET', url: '/api/firebase/search/suggest' });
      expect(suggest.statusCode).toBe(200);
      expect((suggest.json() as SearchSuggestResponse).popular_searches.length).toBeGreaterThan(0);

      const orders = await ctx.app.inject({
        method: 'GET',
        url: '/api/firebase/orders',
        headers: { 'X-API-Key': TEST_API_KEY },
      });
      expect(orders.statusCode).toBe(200);
      expect(orders.json().data).toEqual([]);
    });
  });

  describe('Scenario 2: demo (curated realistic RESET catalog & mirrors)', () => {
    let ctx: GatewayAppContext;

    beforeAll(async () => {
      const config = loadEnvConfig({
        NODE_ENV: 'test',
        LOG_LEVEL: 'silent',
        FIRESTORE_MODE: 'demo',
        GATEWAY_API_KEY: TEST_API_KEY,
      });
      ctx = await buildGatewayApp({
        config,
        dataSource: new MockFirestoreDataSource('demo'),
        enableRateLimit: false,
      });
    });

    afterAll(async () => {
      await ctx.app.close();
    });

    it('serves valid OpenAPI 3.1.0 at /openapi.json and interactive Swagger UI at /docs', async () => {
      const openapiRes = await ctx.app.inject({ method: 'GET', url: '/openapi.json' });
      expect(openapiRes.statusCode).toBe(200);
      const spec = openapiRes.json() as {
        openapi: string;
        paths: Record<string, unknown>;
        components?: { securitySchemes?: Record<string, unknown> };
      };
      expect(spec.openapi).toBe('3.1.0');
      expect(spec.components?.securitySchemes?.['ApiKeyAuth']).toBeDefined();
      expect(spec.paths['/health']).toBeDefined();
      expect(spec.paths['/api/firebase/bootstrap']).toBeDefined();
      expect(spec.paths['/api/firebase/products']).toBeDefined();
      expect(spec.paths['/api/firebase/orders']).toBeDefined();
      expect(spec.paths['/api/firebase/discounts/validate']).toBeDefined();
      expect(spec.paths['/api/firebase/cache/invalidate']).toBeDefined();

      const docsRes = await ctx.app.inject({ method: 'GET', url: '/docs' });
      expect([200, 302]).toContain(docsRes.statusCode);
      if (docsRes.statusCode === 200) {
        expect(docsRes.body).toContain('Swagger UI');
      }
    });

    it('returns canonical BootstrapResponse with bilingual locale & currency precedence', async () => {
      // X-Locale overrides ?lang and Accept-Language; X-Currency overrides ?currency
      const res = await ctx.app.inject({
        method: 'GET',
        url: '/api/firebase/bootstrap?lang=en&currency=KHR',
        headers: {
          'X-Locale': 'km',
          'Accept-Language': 'en-US,en;q=0.9',
          'X-Currency': 'USD',
        },
      });
      expect(res.statusCode).toBe(200);
      const body = res.json() as BootstrapResponse;
      expect(body.locale).toBe('km');
      expect(body.currency).toBe('USD');
      expect(body.settings.announcement_banner).toBe(body.settings.announcement_banner_km);
      expect(body.settings.formatted_free_shipping_threshold).toBe('$48.78');
      expect(body.settings.express_shipping_fee_khr).toBe(EXPRESS_SHIPPING_FEE_KHR);
      expect(body.settings.express_shipping_province).toBe(EXPRESS_SHIPPING_PROVINCE);
      expect(body.categories).toHaveLength(4); // Inactive category #5 excluded
      expect(body.categories[0]?.name).toBe(body.categories[0]?.name_km);
      expect(body.size_guide.tables[0]?.id).toBe('tees');
      expect(body.size_guide.tables[1]?.id).toBe('hoodies');
      expect(body.pages).toHaveLength(6);

      // Query fallback when headers omitted
      const fallbackRes = await ctx.app.inject({
        method: 'GET',
        url: '/api/firebase/bootstrap?lang=km&currency=USD',
      });
      expect(fallbackRes.statusCode).toBe(200);
      expect((fallbackRes.json() as BootstrapResponse).locale).toBe('km');
      expect((fallbackRes.json() as BootstrapResponse).currency).toBe('USD');
    });

    it('enforces SETTINGS_PUBLIC_ALLOWLIST on /api/firebase/settings', async () => {
      const res = await ctx.app.inject({ method: 'GET', url: '/api/firebase/settings' });
      expect(res.statusCode).toBe(200);
      const body = res.json() as PublicSettingsResponse;
      const keys = Object.keys(body.raw);
      expect(keys).not.toContain('internal_admin_webhook');
      for (const key of keys) {
        expect((SETTINGS_PUBLIC_ALLOWLIST as readonly string[]).includes(key)).toBe(true);
      }
    });

    it('returns /home, /categories, and /categories/:slug while hiding inactive categories', async () => {
      const home = await ctx.app.inject({ method: 'GET', url: '/api/firebase/home' });
      expect(home.statusCode).toBe(200);
      const homeBody = home.json() as HomeResponse;
      expect(homeBody.categories).toHaveLength(4);
      expect(homeBody.featured_products.length).toBeGreaterThan(0);
      expect(homeBody.featured_products.length).toBeLessThanOrEqual(8);
      expect(homeBody.new_arrivals.length).toBeLessThanOrEqual(8);
      expect(homeBody.best_sellers.length).toBeLessThanOrEqual(8);

      const categories = await ctx.app.inject({ method: 'GET', url: '/api/firebase/categories' });
      expect(categories.statusCode).toBe(200);
      const catBody = categories.json() as CategoriesListResponse;
      expect(catBody.meta.total).toBe(4);

      const catDetail = await ctx.app.inject({
        method: 'GET',
        url: '/api/firebase/categories/tees-and-tops?in_stock=1&sort=price_low',
      });
      expect(catDetail.statusCode).toBe(200);
      const detailBody = catDetail.json() as CategoryDetailResponse;
      expect(detailBody.data.slug).toBe('tees-and-tops');
      expect(detailBody.products).toHaveLength(3);
      expect(detailBody.products[0]!.base_price_cents).toBeLessThanOrEqual(
        detailBody.products[1]!.base_price_cents,
      );

      const inactive = await ctx.app.inject({
        method: 'GET',
        url: '/api/firebase/categories/archived-capsule',
      });
      expect(inactive.statusCode).toBe(404);
      expect(inactive.json()).toMatchObject({ success: false, code: 'NOT_FOUND' });
    });

    it('supports full /products search, multi-size, color, USD price range, flags, sorting & facets', async () => {
      const allRes = await ctx.app.inject({ method: 'GET', url: '/api/firebase/products' });
      expect(allRes.statusCode).toBe(200);
      const allBody = allRes.json() as ProductsResponse;
      expect(allBody.meta.total).toBe(10); // Unpublished #99 excluded
      expect(allBody.facets.all_products_count).toBe(10);
      expect(allBody.facets.available_sizes).toEqual(['S', 'M', 'L', 'XL', 'ONE SIZE']);

      // Multi-term bilingual + SKU search + CSV sizes
      const filteredRes = await ctx.app.inject({
        method: 'GET',
        url: '/api/firebase/products?q=Onyx+Black&size=S,M&in_stock=1&sort=price_low',
      });
      expect(filteredRes.statusCode).toBe(200);
      const filteredBody = filteredRes.json() as ProductsResponse;
      expect(filteredBody.data.length).toBeGreaterThanOrEqual(3);
      expect(filteredBody.facets.active_filter_count).toBeGreaterThanOrEqual(4);

      // Array size query param & USD price bounds
      const usdFiltered = await ctx.app.inject({
        method: 'GET',
        url: '/api/firebase/products?size[]=M&size[]=L&min_price=50&max_price=65',
        headers: { 'X-Currency': 'USD' },
      });
      expect(usdFiltered.statusCode).toBe(200);
      const usdBody = usdFiltered.json() as ProductsResponse;
      expect(usdBody.facets.currency).toBe('USD');
      for (const item of usdBody.data) {
        expect(item.converted_price).toBeGreaterThanOrEqual(50);
        expect(item.converted_price).toBeLessThanOrEqual(65);
        expect(item.formatted_price.startsWith('$')).toBe(true);
      }

      // Boolean attribute flags
      const featuredOnly = await ctx.app.inject({
        method: 'GET',
        url: '/api/firebase/products?featured=1&best_seller=1',
      });
      expect(featuredOnly.statusCode).toBe(200);
      for (const item of (featuredOnly.json() as ProductsResponse).data) {
        expect(item.is_featured).toBe(true);
        expect(item.is_best_seller).toBe(true);
      }
    });

    it('serves /products/:slugOrId by slug & ID, normalizes empty details [], and builds 5 localized detail_tabs', async () => {
      // By slug in Khmer + USD
      const bySlug = await ctx.app.inject({
        method: 'GET',
        url: '/api/firebase/products/reset-raw-edge-heavyweight-tee',
        headers: { 'X-Locale': 'km', 'X-Currency': 'USD' },
      });
      expect(bySlug.statusCode).toBe(200);
      const detail = bySlug.json() as ProductDetailResponse;
      expect(detail.product.name).toBe('អាវយឺត RESET សាច់ក្រាស់គែមឆៅ');
      expect(detail.product.detail_tabs).toHaveLength(5);
      expect(detail.product.detail_tabs.map((t) => t.key)).toEqual([
        'description',
        'fabric',
        'care',
        'fit',
        'shipping',
      ]);
      expect(detail.product.detail_tabs[4]?.content).toContain('$48.78');
      expect(detail.product.reviews).toHaveLength(2); // Unapproved review #99 excluded
      expect(detail.product.reviews[0]?.user_id).toBeNull();
      expect(detail.has_purchased).toBe(false);
      expect(detail.in_wishlist).toBe(false);
      expect(detail.related_products.length).toBeGreaterThan(0);

      // By numeric ID for product #2 which has `details: []` and `images: []`
      const byId = await ctx.app.inject({
        method: 'GET',
        url: '/api/firebase/products/2',
      });
      expect(byId.statusCode).toBe(200);
      const p2 = (byId.json() as ProductDetailResponse).product;
      expect(p2.primary_image_url).toBe(DEFAULT_PRODUCT_IMAGE_URL);
      expect(p2.details).toEqual({ fabric: null, care: null, fit: null, shipping: null });
      expect(p2.detail_tabs).toHaveLength(5);

      // Unpublished product #99 returns 404
      const draft = await ctx.app.inject({
        method: 'GET',
        url: '/api/firebase/products/99',
      });
      expect(draft.statusCode).toBe(404);
    });

    it('serves approved /products/:slugOrId/reviews, /reviews, and /search/suggest', async () => {
      const prodReviews = await ctx.app.inject({
        method: 'GET',
        url: '/api/firebase/products/1/reviews?verified_only=1',
      });
      expect(prodReviews.statusCode).toBe(200);
      const prBody = prodReviews.json() as ProductReviewsResponse;
      expect(prBody.data).toHaveLength(2);
      expect(prBody.data[0]?.created_at >= prBody.data[1]!.created_at).toBe(true);
      expect(prBody.data[0]?.formatted_date).toMatch(/^[A-Z][a-z]{2} \d{2}, \d{4}$/);

      const allReviews = await ctx.app.inject({
        method: 'GET',
        url: '/api/firebase/reviews?rating=5',
      });
      expect(allReviews.statusCode).toBe(200);
      expect((allReviews.json() as ReviewsListResponse).meta.total).toBe(5);

      const suggestEmpty = await ctx.app.inject({
        method: 'GET',
        url: '/api/firebase/search/suggest',
      });
      expect(suggestEmpty.statusCode).toBe(200);
      expect((suggestEmpty.json() as SearchSuggestResponse).categories).toHaveLength(4);

      const suggestQuery = await ctx.app.inject({
        method: 'GET',
        url: '/api/firebase/search/suggest?q=Hoodie&currency=USD',
      });
      expect(suggestQuery.statusCode).toBe(200);
      const sqBody = suggestQuery.json() as SearchSuggestResponse;
      expect(sqBody.total).toBeGreaterThanOrEqual(1);
      expect(sqBody.products[0]?.price.startsWith('$')).toBe(true);
    });
  });

  describe('Scenario 3: stress (520 products + adversarial Unicode/XSS/220-char strings)', () => {
    let ctx: GatewayAppContext;

    beforeAll(async () => {
      const config = loadEnvConfig({
        NODE_ENV: 'test',
        LOG_LEVEL: 'silent',
        FIRESTORE_MODE: 'stress',
        GATEWAY_API_KEY: TEST_API_KEY,
      });
      ctx = await buildGatewayApp({
        config,
        dataSource: new MockFirestoreDataSource('stress'),
        enableRateLimit: false,
      });
    });

    afterAll(async () => {
      await ctx.app.close();
    });

    it('handles 520+ products, 220-char unbroken strings, Khmer emojis, and XSS probe payloads safely', async () => {
      const res = await ctx.app.inject({
        method: 'GET',
        url: '/api/firebase/products?per_page=50&page=1',
      });
      expect(res.statusCode).toBe(200);
      const body = res.json() as ProductsResponse;
      expect(body.meta.total).toBe(520);
      expect(body.meta.last_page).toBe(11);
      expect(body.data).toHaveLength(50);

      // Adversarial product #1 (220+ char unbroken string, price 0)
      const p1 = await ctx.app.inject({ method: 'GET', url: '/api/firebase/products/1' });
      expect(p1.statusCode).toBe(200);
      const p1Body = p1.json() as ProductDetailResponse;
      expect(p1Body.product.name.length).toBeGreaterThan(200);
      expect(p1Body.product.formatted_price).toBe('0 ៛');

      // Adversarial product #2 (XSS probe string preserved cleanly inside JSON)
      const p2 = await ctx.app.inject({ method: 'GET', url: '/api/firebase/products/2' });
      expect(p2.statusCode).toBe(200);
      const p2Body = p2.json() as ProductDetailResponse;
      expect(p2Body.product.name).toContain("<script>alert('xss')</script>");
      expect(p2Body.product.name).toContain('O\'Reilly & "Quotes"');

      // Adversarial product #3 (Khmer Unicode + emojis, price 999,999,999)
      const p3 = await ctx.app.inject({ method: 'GET', url: '/api/firebase/products/3' });
      expect(p3.statusCode).toBe(200);
      const p3Body = p3.json() as ProductDetailResponse;
      expect(p3Body.product.name).toContain('🔥🖤🇰🇭');
      expect(p3Body.product.formatted_price).toBe('999,999,999 ៛');
    });
  });
});
