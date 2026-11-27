import {
  DEFAULT_PRODUCT_IMAGE_URL,
  EXPRESS_SHIPPING_FEE_KHR,
  EXPRESS_SHIPPING_PROVINCE,
  POPULAR_SEARCH_SUGGESTIONS,
  RESPONSE_SOURCE,
  SIZE_SORT_WEIGHTS,
  type BootstrapResponse,
  type CacheInvalidateRequest,
  type CacheInvalidateResponse,
  type CacheScope,
  type CategoriesListResponse,
  type CategoryDetailResponse,
  type CategoryDto,
  type CategoryProductsQueryParams,
  type CategorySummaryDto,
  type Currency,
  type DiscountValidationReason,
  type DiscountsListResponse,
  type DiscountsQueryParams,
  type FirebaseReviewDto,
  type FirestoreCategoryDoc,
  type FirestoreDiscountDoc,
  type FirestoreDiscountDto,
  type FirestoreOrderDoc,
  type FirestoreOrderMirrorDto,
  type FirestorePaymentDoc,
  type FirestorePaymentMirrorDto,
  type FirestoreProductDoc,
  type FirestoreReviewDoc,
  type HomeResponse,
  type Locale,
  type OrderDetailResponse,
  type OrdersListResponse,
  type OrdersQueryParams,
  type PaginationMeta,
  type PaymentsListResponse,
  type PaymentsQueryParams,
  type ProductCardDto,
  type ProductColorSwatchDto,
  type ProductDetailDto,
  type ProductDetailResponse,
  type ProductReviewsQueryParams,
  type ProductReviewsResponse,
  type ProductSort,
  type ProductVariantDto,
  type ProductsQueryParams,
  type ProductsResponse,
  type PublicSettingsResponse,
  type ReviewsListResponse,
  type ReviewsQueryParams,
  type SearchCategorySuggestionDto,
  type SearchProductSuggestionDto,
  type SearchSuggestQueryParams,
  type SearchSuggestResponse,
  type ShopCategoryFacetDto,
  type ShopColorFacetDto,
  type ValidateDiscountQueryParams,
  type ValidateDiscountResponse,
} from '../../contracts/firebase-api.js';
import type {
  FirestoreGatewayRepository,
  RepositoryFetchOptions,
} from '../repositories/firestore-gateway.repository.js';
import { parseBooleanParam } from '../utils/context.js';
import { convertCents, formatAmount, formatCents, roundToTwoDecimals } from '../utils/currency.js';
import { formatShortDate, normalizeProductDetails } from '../utils/firestore-normalize.js';
import { scrubSensitiveKeys } from '../utils/sanitizer.js';
import {
  buildPageSummaries,
  buildProductDetailTabs,
  buildSizeGuide,
  getOrderStatusColor,
  getOrderStatusLabel,
  getPaymentStatusLabel,
} from './store-content.service.js';

export class GatewayNotFoundError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'GatewayNotFoundError';
  }
}

export interface RequestExecutionContext {
  readonly locale: Locale;
  readonly currency: Currency;
  readonly fresh: boolean;
}

export class GatewayService {
  private readonly repository: FirestoreGatewayRepository;

  constructor(repository: FirestoreGatewayRepository) {
    this.repository = repository;
  }

  public async getBootstrap(ctx: RequestExecutionContext): Promise<BootstrapResponse> {
    const fetchOpts: RepositoryFetchOptions = { fresh: ctx.fresh };
    const [settingsRes, categoriesRes, productsRes] = await Promise.all([
      this.repository.getPublicSettings(fetchOpts),
      this.repository.getActiveCategories(fetchOpts),
      this.repository.getPublishedProducts(fetchOpts),
    ]);

    const cached =
      !ctx.fresh && settingsRes.cached && categoriesRes.cached && productsRes.cached;

    const countsByCategoryId = this.countProductsByCategoryId(
      categoriesRes.data,
      productsRes.data,
    );

    const categories = categoriesRes.data.map((cat) =>
      this.toCategoryDto(cat, ctx.locale, countsByCategoryId.get(cat.id) ?? 0),
    );

    return scrubSensitiveKeys({
      source: RESPONSE_SOURCE,
      cached,
      locale: ctx.locale,
      currency: ctx.currency,
      settings: settingsRes.data.buildBootstrapSettings(ctx.locale, ctx.currency),
      categories,
      size_guide: buildSizeGuide(ctx.locale),
      pages: buildPageSummaries(ctx.locale),
      authenticated: false,
      user: null,
      cart: null,
    });
  }

  public async getHome(ctx: RequestExecutionContext): Promise<HomeResponse> {
    const fetchOpts: RepositoryFetchOptions = { fresh: ctx.fresh };
    const [settingsRes, categoriesRes, productsRes] = await Promise.all([
      this.repository.getPublicSettings(fetchOpts),
      this.repository.getActiveCategories(fetchOpts),
      this.repository.getPublishedProducts(fetchOpts),
    ]);

    const cached =
      !ctx.fresh && settingsRes.cached && categoriesRes.cached && productsRes.cached;
    const exchangeRate = settingsRes.data.exchangeRate;
    const categoryById = this.indexCategoriesById(categoriesRes.data);
    const countsByCategoryId = this.countProductsByCategoryId(
      categoriesRes.data,
      productsRes.data,
    );

    const categories = categoriesRes.data.map((cat) =>
      this.toCategoryDto(cat, ctx.locale, countsByCategoryId.get(cat.id) ?? 0),
    );

    const toCard = (p: FirestoreProductDoc): ProductCardDto =>
      this.toProductCardDto(p, categoryById, ctx.locale, ctx.currency, exchangeRate);

    const featured = productsRes.data.filter((p) => p.is_featured).slice(0, 8).map(toCard);
    const newArrivals = productsRes.data.filter((p) => p.is_new_arrival).slice(0, 8).map(toCard);
    const bestSellers = productsRes.data.filter((p) => p.is_best_seller).slice(0, 8).map(toCard);

    return scrubSensitiveKeys({
      source: RESPONSE_SOURCE,
      cached,
      categories,
      featured_products: featured,
      new_arrivals: newArrivals,
      best_sellers: bestSellers,
    });
  }

  public async getCategories(ctx: RequestExecutionContext): Promise<CategoriesListResponse> {
    const fetchOpts: RepositoryFetchOptions = { fresh: ctx.fresh };
    const [categoriesRes, productsRes] = await Promise.all([
      this.repository.getActiveCategories(fetchOpts),
      this.repository.getPublishedProducts(fetchOpts),
    ]);

    const cached = !ctx.fresh && categoriesRes.cached && productsRes.cached;
    const countsByCategoryId = this.countProductsByCategoryId(
      categoriesRes.data,
      productsRes.data,
    );

    const categories = categoriesRes.data.map((cat) =>
      this.toCategoryDto(cat, ctx.locale, countsByCategoryId.get(cat.id) ?? 0),
    );

    return scrubSensitiveKeys({
      source: RESPONSE_SOURCE,
      cached,
      data: categories,
      meta: { total: categories.length },
    });
  }

  public async getCategoryDetail(
    slug: string,
    query: CategoryProductsQueryParams,
    ctx: RequestExecutionContext,
  ): Promise<CategoryDetailResponse> {
    const fetchOpts: RepositoryFetchOptions = { fresh: ctx.fresh };
    const [settingsRes, categoriesRes, productsRes] = await Promise.all([
      this.repository.getPublicSettings(fetchOpts),
      this.repository.getActiveCategories(fetchOpts),
      this.repository.getPublishedProducts(fetchOpts),
    ]);

    const category = categoriesRes.data.find((cat) => cat.slug === slug);
    if (!category) {
      throw new GatewayNotFoundError(`Category '${slug}' was not found.`);
    }

    const cached =
      !ctx.fresh && settingsRes.cached && categoriesRes.cached && productsRes.cached;
    const exchangeRate = settingsRes.data.exchangeRate;
    const categoryById = this.indexCategoriesById(categoriesRes.data);

    let matching = productsRes.data.filter(
      (p) => p.category_id === category.id || p.category_slug === category.slug,
    );

    const totalCategoryProducts = matching.length;
    const inStockFilter = parseBooleanParam(query.in_stock);
    if (inStockFilter === true) {
      matching = matching.filter((p) => p.is_in_stock);
    }

    const sorted = this.sortProducts(matching, query.sort ?? 'featured');
    const paginated = this.paginate(sorted, query.page, query.per_page, 12, 50);

    return scrubSensitiveKeys({
      source: RESPONSE_SOURCE,
      cached,
      data: this.toCategoryDto(category, ctx.locale, totalCategoryProducts),
      products: paginated.items.map((p) =>
        this.toProductCardDto(p, categoryById, ctx.locale, ctx.currency, exchangeRate),
      ),
      meta: paginated.meta,
    });
  }

  public async getProducts(
    query: ProductsQueryParams,
    ctx: RequestExecutionContext,
  ): Promise<ProductsResponse> {
    const fetchOpts: RepositoryFetchOptions = { fresh: ctx.fresh };
    const [settingsRes, categoriesRes, productsRes] = await Promise.all([
      this.repository.getPublicSettings(fetchOpts),
      this.repository.getActiveCategories(fetchOpts),
      this.repository.getPublishedProducts(fetchOpts),
    ]);

    const cached =
      !ctx.fresh && settingsRes.cached && categoriesRes.cached && productsRes.cached;
    const exchangeRate = settingsRes.data.exchangeRate;
    const categoryById = this.indexCategoriesById(categoriesRes.data);
    const categoryBySlug = new Map(categoriesRes.data.map((c) => [c.slug, c]));

    const search = typeof query.q === 'string' ? query.q.trim() : '';
    const searchLower = search.toLowerCase();
    const searchTerms = search
      .split(/\s+/)
      .map((term) => term.trim().toLowerCase())
      .filter((term) => term.length > 0);

    let filtered = productsRes.data;

    if (searchTerms.length > 0) {
      filtered = filtered.filter((product) =>
        this.productMatchesSearchTerms(product, searchTerms, categoryById),
      );
    }

    const categorySlug = typeof query.category === 'string' ? query.category.trim() : '';
    if (categorySlug !== '') {
      const targetCat = categoryBySlug.get(categorySlug);
      filtered = filtered.filter(
        (p) =>
          p.category_slug === categorySlug ||
          (targetCat !== undefined && p.category_id === targetCat.id),
      );
    }

    const sizesFilter = this.normalizeSizesQuery(query.size);
    if (sizesFilter.length > 0) {
      const sizeSet = new Set(sizesFilter.map((s) => s.toUpperCase()));
      filtered = filtered.filter((p) =>
        p.variants.some((v) => sizeSet.has(v.size.trim().toUpperCase())),
      );
    }

    const colorFilter = typeof query.color === 'string' ? query.color.trim().toLowerCase() : '';
    if (colorFilter !== '') {
      filtered = filtered.filter((p) =>
        p.variants.some((v) => v.color.trim().toLowerCase() === colorFilter),
      );
    }

    const hasMinPrice = query.min_price !== undefined && Number.isFinite(query.min_price);
    const hasMaxPrice = query.max_price !== undefined && Number.isFinite(query.max_price);

    if (hasMinPrice) {
      const minCents =
        ctx.currency === 'KHR'
          ? Math.round(query.min_price!)
          : Math.round(query.min_price! * exchangeRate);
      filtered = filtered.filter((p) => p.base_price_cents >= minCents);
    }

    if (hasMaxPrice) {
      const maxCents =
        ctx.currency === 'KHR'
          ? Math.round(query.max_price!)
          : Math.round(query.max_price! * exchangeRate);
      filtered = filtered.filter((p) => p.base_price_cents <= maxCents);
    }

    const inStockFlag = parseBooleanParam(query.in_stock);
    if (inStockFlag === true) {
      filtered = filtered.filter((p) => p.is_in_stock);
    } else if (inStockFlag === false) {
      filtered = filtered.filter((p) => !p.is_in_stock);
    }

    const featuredFlag = parseBooleanParam(query.featured);
    if (featuredFlag !== undefined) {
      filtered = filtered.filter((p) => p.is_featured === featuredFlag);
    }

    const newArrivalFlag = parseBooleanParam(query.new_arrival);
    if (newArrivalFlag !== undefined) {
      filtered = filtered.filter((p) => p.is_new_arrival === newArrivalFlag);
    }

    const bestSellerFlag = parseBooleanParam(query.best_seller);
    if (bestSellerFlag !== undefined) {
      filtered = filtered.filter((p) => p.is_best_seller === bestSellerFlag);
    }

    const sorted = this.sortProducts(filtered, query.sort ?? 'featured', searchLower);
    const paginated = this.paginate(sorted, query.page, query.per_page, 12, 50);

    // Build facets across all published products
    const countsByCategoryId = this.countProductsByCategoryId(
      categoriesRes.data,
      productsRes.data,
    );
    const categoryFacets: ShopCategoryFacetDto[] = categoriesRes.data.map((cat) => ({
      id: cat.id,
      name: this.localize(cat.name, cat.name_km, ctx.locale),
      slug: cat.slug,
      products_count: countsByCategoryId.get(cat.id) ?? 0,
    }));

    const availableSizes = this.extractSortedSizes(productsRes.data);
    const availableColors = this.extractFacetColors(productsRes.data);

    const activeFilterCount = [
      searchTerms.length > 0,
      categorySlug !== '',
      sizesFilter.length > 0,
      colorFilter !== '',
      hasMinPrice || hasMaxPrice,
      inStockFlag === true,
      featuredFlag !== undefined,
      newArrivalFlag !== undefined,
      bestSellerFlag !== undefined,
      query.sort !== undefined && query.sort !== 'featured',
    ].filter(Boolean).length;

    return scrubSensitiveKeys({
      source: RESPONSE_SOURCE,
      cached,
      data: paginated.items.map((p) =>
        this.toProductCardDto(p, categoryById, ctx.locale, ctx.currency, exchangeRate),
      ),
      meta: paginated.meta,
      facets: {
        all_products_count: productsRes.data.length,
        categories: categoryFacets,
        available_sizes: availableSizes,
        available_colors: availableColors,
        active_filter_count: activeFilterCount,
        currency: ctx.currency,
        exchange_rate: exchangeRate,
      },
    });
  }

  public async getProductDetail(
    slugOrId: string,
    ctx: RequestExecutionContext,
  ): Promise<ProductDetailResponse> {
    const fetchOpts: RepositoryFetchOptions = { fresh: ctx.fresh };
    const [settingsRes, categoriesRes, productsRes, reviewsRes] = await Promise.all([
      this.repository.getPublicSettings(fetchOpts),
      this.repository.getActiveCategories(fetchOpts),
      this.repository.getPublishedProducts(fetchOpts),
      this.repository.getApprovedReviews(fetchOpts),
    ]);

    const productDoc = this.findProductBySlugOrId(productsRes.data, slugOrId);
    if (!productDoc) {
      throw new GatewayNotFoundError(`Product '${slugOrId}' was not found.`);
    }

    const cached =
      !ctx.fresh &&
      settingsRes.cached &&
      categoriesRes.cached &&
      productsRes.cached &&
      reviewsRes.cached;

    const exchangeRate = settingsRes.data.exchangeRate;
    const freeThreshold = settingsRes.data.freeShippingThreshold;
    const categoryById = this.indexCategoriesById(categoriesRes.data);

    const productReviews = reviewsRes.data
      .filter((r) => r.product_id === productDoc.id)
      .map((r) => this.toReviewDto(r));

    const productDetail = this.toProductDetailDto(
      productDoc,
      categoryById,
      productReviews,
      ctx.locale,
      ctx.currency,
      exchangeRate,
      freeThreshold,
    );

    const related = productsRes.data
      .filter((p) => p.category_id === productDoc.category_id && p.id !== productDoc.id)
      .slice(0, 4)
      .map((p) =>
        this.toProductCardDto(p, categoryById, ctx.locale, ctx.currency, exchangeRate),
      );

    return scrubSensitiveKeys({
      source: RESPONSE_SOURCE,
      cached,
      product: productDetail,
      has_purchased: false,
      in_wishlist: false,
      related_products: related,
    });
  }

  public async getProductReviews(
    slugOrId: string,
    query: ProductReviewsQueryParams,
    ctx: RequestExecutionContext,
  ): Promise<ProductReviewsResponse> {
    const fetchOpts: RepositoryFetchOptions = { fresh: ctx.fresh };
    const [productsRes, reviewsRes] = await Promise.all([
      this.repository.getPublishedProducts(fetchOpts),
      this.repository.getApprovedReviews(fetchOpts),
    ]);

    const productDoc = this.findProductBySlugOrId(productsRes.data, slugOrId);
    if (!productDoc) {
      throw new GatewayNotFoundError(`Product '${slugOrId}' was not found.`);
    }

    const cached = !ctx.fresh && productsRes.cached && reviewsRes.cached;
    let filtered = reviewsRes.data.filter((r) => r.product_id === productDoc.id);

    if (query.rating !== undefined) {
      filtered = filtered.filter((r) => r.rating === query.rating);
    }

    const verifiedOnly = parseBooleanParam(query.verified_only);
    if (verifiedOnly === true) {
      filtered = filtered.filter((r) => r.is_verified_purchase);
    }

    const paginated = this.paginate(filtered, query.page, query.per_page, 12, 50);

    return scrubSensitiveKeys({
      source: RESPONSE_SOURCE,
      cached,
      product: {
        id: productDoc.id,
        slug: productDoc.slug,
        name: this.localize(productDoc.name, productDoc.name_km, ctx.locale),
        average_rating: productDoc.average_rating,
        review_count: productDoc.review_count,
      },
      data: paginated.items.map((r) => this.toReviewDto(r)),
      meta: paginated.meta,
    });
  }

  public async getSearchSuggest(
    query: SearchSuggestQueryParams,
    ctx: RequestExecutionContext,
  ): Promise<SearchSuggestResponse> {
    const fetchOpts: RepositoryFetchOptions = { fresh: ctx.fresh };
    const [settingsRes, categoriesRes, productsRes] = await Promise.all([
      this.repository.getPublicSettings(fetchOpts),
      this.repository.getActiveCategories(fetchOpts),
      this.repository.getPublishedProducts(fetchOpts),
    ]);

    const cached =
      !ctx.fresh && settingsRes.cached && categoriesRes.cached && productsRes.cached;
    const search = typeof query.q === 'string' ? query.q.trim() : '';

    if (search === '') {
      const topCategories: SearchCategorySuggestionDto[] = categoriesRes.data
        .slice(0, 4)
        .map((cat) => ({
          name: this.localize(cat.name, cat.name_km, ctx.locale),
          slug: cat.slug,
        }));

      return scrubSensitiveKeys({
        source: RESPONSE_SOURCE,
        cached,
        query: '',
        popular_searches: [...POPULAR_SEARCH_SUGGESTIONS],
        categories: topCategories,
        products: [],
        total: 0,
      });
    }

    const searchLower = search.toLowerCase();
    const searchTerms = search
      .split(/\s+/)
      .map((t) => t.trim().toLowerCase())
      .filter((t) => t.length > 0);

    const exchangeRate = settingsRes.data.exchangeRate;
    const categoryById = this.indexCategoriesById(categoriesRes.data);

    const matchingProducts = productsRes.data
      .filter((p) => this.productMatchesSearchTerms(p, searchTerms, categoryById))
      .sort((a, b) => this.compareSearchRelevance(a, b, searchLower));

    const matchingCategories: SearchCategorySuggestionDto[] = categoriesRes.data
      .filter((cat) => {
        const nameMatch = cat.name.toLowerCase().includes(searchLower);
        const nameKmMatch = cat.name_km?.toLowerCase().includes(searchLower) ?? false;
        const slugMatch = cat.slug.toLowerCase().includes(searchLower);
        return nameMatch || nameKmMatch || slugMatch;
      })
      .slice(0, 3)
      .map((cat) => ({
        name: this.localize(cat.name, cat.name_km, ctx.locale),
        slug: cat.slug,
      }));

    const formattedProducts: SearchProductSuggestionDto[] = matchingProducts
      .slice(0, 6)
      .map((p) => {
        const primaryImage =
          p.images.find((img) => img.is_primary)?.image_url ??
          p.images[0]?.image_url ??
          DEFAULT_PRODUCT_IMAGE_URL;
        const category = categoryById.get(p.category_id);

        return {
          id: p.id,
          name: this.localize(p.name, p.name_km, ctx.locale),
          slug: p.slug,
          image_url: primaryImage,
          price: formatCents(p.base_price_cents, ctx.currency, exchangeRate),
          compare_at_price:
            p.compare_at_price_cents !== null
              ? formatCents(p.compare_at_price_cents, ctx.currency, exchangeRate)
              : null,
          price_cents: p.base_price_cents,
          compare_at_price_cents: p.compare_at_price_cents,
          category: category ? this.localize(category.name, category.name_km, ctx.locale) : null,
          is_in_stock: p.is_in_stock,
        };
      });

    return scrubSensitiveKeys({
      source: RESPONSE_SOURCE,
      cached,
      query: search,
      popular_searches: [],
      categories: matchingCategories,
      products: formattedProducts,
      total: matchingProducts.length,
    });
  }

  public async getSettings(ctx: RequestExecutionContext): Promise<PublicSettingsResponse> {
    const settingsRes = await this.repository.getPublicSettings({ fresh: ctx.fresh });

    return scrubSensitiveKeys({
      source: RESPONSE_SOURCE,
      cached: !ctx.fresh && settingsRes.cached,
      locale: ctx.locale,
      currency: ctx.currency,
      data: settingsRes.data.buildBootstrapSettings(ctx.locale, ctx.currency),
      raw: settingsRes.data.raw,
    });
  }

  public async getReviews(
    query: ReviewsQueryParams,
    ctx: RequestExecutionContext,
  ): Promise<ReviewsListResponse> {
    const reviewsRes = await this.repository.getApprovedReviews({ fresh: ctx.fresh });
    let filtered = reviewsRes.data;

    if (query.product_id !== undefined) {
      filtered = filtered.filter((r) => r.product_id === query.product_id);
    }

    if (query.rating !== undefined) {
      filtered = filtered.filter((r) => r.rating === query.rating);
    }

    const verifiedOnly = parseBooleanParam(query.verified_only);
    if (verifiedOnly === true) {
      filtered = filtered.filter((r) => r.is_verified_purchase);
    }

    const paginated = this.paginate(filtered, query.page, query.per_page, 12, 50);

    return scrubSensitiveKeys({
      source: RESPONSE_SOURCE,
      cached: !ctx.fresh && reviewsRes.cached,
      data: paginated.items.map((r) => this.toReviewDto(r)),
      meta: paginated.meta,
    });
  }

  // ---------------------------------------------------------------------------
  // Protected Back-Office Endpoints (Require Valid X-API-Key)
  // ---------------------------------------------------------------------------

  public async getOrders(
    query: OrdersQueryParams,
    ctx: RequestExecutionContext,
  ): Promise<OrdersListResponse> {
    const ordersRes = await this.repository.getOrders({ fresh: ctx.fresh });
    let filtered = ordersRes.data;

    if (query.status !== undefined) {
      filtered = filtered.filter((o) => o.status === query.status);
    }
    if (query.order_currency !== undefined) {
      filtered = filtered.filter((o) => o.currency === query.order_currency);
    }
    if (typeof query.province === 'string' && query.province.trim() !== '') {
      const targetProv = query.province.trim().toLowerCase();
      filtered = filtered.filter((o) => o.province?.toLowerCase() === targetProv);
    }
    if (query.shipping_method !== undefined) {
      filtered = filtered.filter((o) => o.shipping_method === query.shipping_method);
    }
    if (typeof query.q === 'string' && query.q.trim() !== '') {
      const term = query.q.trim().toLowerCase();
      filtered = filtered.filter(
        (o) =>
          o.number.toLowerCase().includes(term) ||
          (o.tracking_number?.toLowerCase().includes(term) ?? false) ||
          (o.discount_code?.toLowerCase().includes(term) ?? false) ||
          (o.province?.toLowerCase().includes(term) ?? false),
      );
    }

    const paginated = this.paginate(filtered, query.page, query.per_page, 15, 100);

    return scrubSensitiveKeys({
      source: RESPONSE_SOURCE,
      cached: !ctx.fresh && ordersRes.cached,
      data: paginated.items.map((o) => this.toOrderMirrorDto(o, ctx.locale)),
      meta: paginated.meta,
    });
  }

  public async getOrderDetail(
    orderNumber: string,
    ctx: RequestExecutionContext,
  ): Promise<OrderDetailResponse> {
    const fetchOpts: RepositoryFetchOptions = { fresh: ctx.fresh };
    const [orderRes, paymentsRes] = await Promise.all([
      this.repository.getOrderByNumber(orderNumber, fetchOpts),
      this.repository.getPayments(fetchOpts),
    ]);

    if (!orderRes.data) {
      throw new GatewayNotFoundError(`Order '${orderNumber}' was not found.`);
    }

    const orderDoc = orderRes.data;
    const matchingPayments = paymentsRes.data
      .filter((p) => p.order_number === orderDoc.number || p.order_id === orderDoc.id)
      .map((p) => this.toPaymentMirrorDto(p, ctx.locale));

    return scrubSensitiveKeys({
      source: RESPONSE_SOURCE,
      cached: !ctx.fresh && orderRes.cached && paymentsRes.cached,
      data: this.toOrderMirrorDto(orderDoc, ctx.locale),
      payments: matchingPayments,
    });
  }

  public async getPayments(
    query: PaymentsQueryParams,
    ctx: RequestExecutionContext,
  ): Promise<PaymentsListResponse> {
    const paymentsRes = await this.repository.getPayments({ fresh: ctx.fresh });
    let filtered = paymentsRes.data;

    if (query.status !== undefined) {
      filtered = filtered.filter((p) => p.status === query.status);
    }
    if (typeof query.order_number === 'string' && query.order_number.trim() !== '') {
      const targetNum = query.order_number.trim().toLowerCase();
      filtered = filtered.filter((p) => p.order_number?.toLowerCase() === targetNum);
    }
    if (query.order_id !== undefined) {
      filtered = filtered.filter((p) => p.order_id === query.order_id);
    }
    if (query.payment_currency !== undefined) {
      filtered = filtered.filter((p) => p.currency === query.payment_currency);
    }

    const paginated = this.paginate(filtered, query.page, query.per_page, 15, 100);

    return scrubSensitiveKeys({
      source: RESPONSE_SOURCE,
      cached: !ctx.fresh && paymentsRes.cached,
      data: paginated.items.map((p) => this.toPaymentMirrorDto(p, ctx.locale)),
      meta: paginated.meta,
    });
  }

  public async getDiscounts(
    query: DiscountsQueryParams,
    ctx: RequestExecutionContext,
  ): Promise<DiscountsListResponse> {
    const fetchOpts: RepositoryFetchOptions = { fresh: ctx.fresh };
    const [settingsRes, discountsRes] = await Promise.all([
      this.repository.getPublicSettings(fetchOpts),
      this.repository.getDiscounts(fetchOpts),
    ]);

    const cached = !ctx.fresh && settingsRes.cached && discountsRes.cached;
    const exchangeRate = settingsRes.data.exchangeRate;
    const nowMs = Date.now();

    let dtos = discountsRes.data.map((d) =>
      this.toDiscountDto(d, ctx.currency, exchangeRate, nowMs),
    );

    const activeOnly = parseBooleanParam(query.active_only);
    if (activeOnly === true) {
      dtos = dtos.filter((d) => d.is_currently_valid);
    }

    if (query.type !== undefined) {
      dtos = dtos.filter((d) => d.type === query.type);
    }

    const paginated = this.paginate(dtos, query.page, query.per_page, 15, 100);

    return scrubSensitiveKeys({
      source: RESPONSE_SOURCE,
      cached,
      data: paginated.items,
      meta: paginated.meta,
    });
  }

  public async validateDiscount(
    query: ValidateDiscountQueryParams,
    ctx: RequestExecutionContext,
  ): Promise<ValidateDiscountResponse> {
    const fetchOpts: RepositoryFetchOptions = { fresh: ctx.fresh };
    const [settingsRes, discountsRes] = await Promise.all([
      this.repository.getPublicSettings(fetchOpts),
      this.repository.getDiscounts(fetchOpts),
    ]);

    const cached = !ctx.fresh && settingsRes.cached && discountsRes.cached;
    const exchangeRate = settingsRes.data.exchangeRate;
    const normalizedCode = query.code.trim().toUpperCase();
    const subtotalCents = Math.max(0, Math.trunc(query.subtotal_cents ?? 0));
    const shippingFeeCents =
      query.shipping_fee_cents !== undefined
        ? Math.max(0, Math.trunc(query.shipping_fee_cents))
        : query.shipping_method === 'express' && query.province === EXPRESS_SHIPPING_PROVINCE
          ? EXPRESS_SHIPPING_FEE_KHR
          : 0;

    const discountDoc =
      discountsRes.data.find((d) => d.code.trim().toUpperCase() === normalizedCode) ?? null;

    if (!discountDoc) {
      return scrubSensitiveKeys({
        source: RESPONSE_SOURCE,
        cached,
        valid: false,
        reason: 'NOT_FOUND',
        code: normalizedCode,
        discount: null,
        calculated_discount_cents: 0,
        formatted_calculated_discount: formatCents(0, ctx.currency, exchangeRate),
        min_spend_cents: 0,
        formatted_min_spend: formatCents(0, ctx.currency, exchangeRate),
      });
    }

    const nowMs = Date.now();
    const discountDto = this.toDiscountDto(discountDoc, ctx.currency, exchangeRate, nowMs);
    const reason = this.evaluateDiscountReason(discountDoc, subtotalCents, nowMs);
    const valid = reason === null;

    let calculatedCents = 0;
    if (valid) {
      if (discountDoc.type === 'percentage') {
        calculatedCents = Math.round((subtotalCents * discountDoc.value) / 100);
      } else if (discountDoc.type === 'fixed_amount') {
        calculatedCents = Math.min(subtotalCents, discountDoc.value);
      } else {
        calculatedCents = shippingFeeCents;
      }
    }

    return scrubSensitiveKeys({
      source: RESPONSE_SOURCE,
      cached,
      valid,
      reason,
      code: discountDoc.code,
      discount: discountDto,
      calculated_discount_cents: calculatedCents,
      formatted_calculated_discount: formatCents(calculatedCents, ctx.currency, exchangeRate),
      min_spend_cents: discountDoc.min_spend_cents,
      formatted_min_spend: formatCents(discountDoc.min_spend_cents, ctx.currency, exchangeRate),
    });
  }

  public invalidateCache(body: CacheInvalidateRequest = {}): CacheInvalidateResponse {
    const scopes: CacheScope[] =
      body.scopes && body.scopes.length > 0 ? [...body.scopes] : ['all'];
    const clearedEntries = this.repository.getCache().invalidate(scopes);

    return {
      source: RESPONSE_SOURCE,
      invalidated_scopes: scopes,
      cleared_entries: clearedEntries,
      timestamp: new Date().toISOString(),
    };
  }

  // ---------------------------------------------------------------------------
  // Private Domain Mapping & Filtering Helpers
  // ---------------------------------------------------------------------------

  private evaluateDiscountReason(
    discount: FirestoreDiscountDoc,
    subtotalCents: number,
    nowMs: number,
  ): DiscountValidationReason | null {
    if (!discount.is_active) {
      return 'INACTIVE';
    }
    if (discount.starts_at && nowMs < Date.parse(discount.starts_at)) {
      return 'NOT_STARTED';
    }
    if (discount.expires_at && nowMs > Date.parse(discount.expires_at)) {
      return 'EXPIRED';
    }
    if (discount.max_uses !== null && discount.max_uses > 0 && discount.used_count >= discount.max_uses) {
      return 'USAGE_LIMIT_REACHED';
    }
    if (subtotalCents < discount.min_spend_cents) {
      return 'MIN_SPEND_NOT_MET';
    }
    return null;
  }

  private toCategoryDto(
    cat: FirestoreCategoryDoc,
    locale: Locale,
    productsCount?: number,
  ): CategoryDto {
    const base: CategoryDto = {
      id: cat.id,
      name: this.localize(cat.name, cat.name_km, locale),
      name_en: cat.name,
      name_km: cat.name_km,
      slug: cat.slug,
      description: this.localizeNullable(cat.description, cat.description_km, locale),
      description_en: cat.description,
      description_km: cat.description_km,
      image_url: cat.image_url,
      sort_order: cat.sort_order,
    };

    if (productsCount !== undefined) {
      base.products_count = productsCount;
    }

    return base;
  }

  private toCategorySummaryDto(
    cat: FirestoreCategoryDoc,
    locale: Locale,
  ): CategorySummaryDto {
    return {
      id: cat.id,
      name: this.localize(cat.name, cat.name_km, locale),
      name_en: cat.name,
      name_km: cat.name_km,
      slug: cat.slug,
    };
  }

  private toProductCardDto(
    product: FirestoreProductDoc,
    categoryById: Map<number, FirestoreCategoryDoc>,
    locale: Locale,
    currency: Currency,
    exchangeRate: number,
  ): ProductCardDto {
    const category = categoryById.get(product.category_id);
    const primaryImageUrl =
      product.images.find((img) => img.is_primary)?.image_url ??
      product.images[0]?.image_url ??
      DEFAULT_PRODUCT_IMAGE_URL;

    const colors = this.extractProductColorSwatches(product);
    const compareAt = product.compare_at_price_cents;

    return {
      id: product.id,
      name: this.localize(product.name, product.name_km, locale),
      name_en: product.name,
      name_km: product.name_km,
      slug: product.slug,
      sku_prefix: product.sku_prefix,
      tagline: this.localizeNullable(product.tagline, product.tagline_km, locale),
      tagline_en: product.tagline,
      tagline_km: product.tagline_km,
      category: category ? this.toCategorySummaryDto(category, locale) : null,
      primary_image_url: primaryImageUrl,
      base_price_cents: product.base_price_cents,
      compare_at_price_cents: compareAt,
      formatted_price: formatCents(product.base_price_cents, currency, exchangeRate),
      formatted_compare_at_price:
        compareAt !== null ? formatCents(compareAt, currency, exchangeRate) : null,
      converted_price: convertCents(product.base_price_cents, currency, exchangeRate),
      converted_compare_at_price:
        compareAt !== null ? convertCents(compareAt, currency, exchangeRate) : null,
      is_on_sale: compareAt !== null && compareAt > product.base_price_cents,
      is_featured: product.is_featured,
      is_new_arrival: product.is_new_arrival,
      is_best_seller: product.is_best_seller,
      is_in_stock: product.is_in_stock,
      total_stock: product.total_stock,
      average_rating: product.average_rating,
      review_count: product.review_count,
      colors,
    };
  }

  private toProductDetailDto(
    product: FirestoreProductDoc,
    categoryById: Map<number, FirestoreCategoryDoc>,
    reviews: FirebaseReviewDto[],
    locale: Locale,
    currency: Currency,
    exchangeRate: number,
    freeShippingThreshold: number,
  ): ProductDetailDto {
    const card = this.toProductCardDto(
      product,
      categoryById,
      locale,
      currency,
      exchangeRate,
    );
    const details = normalizeProductDetails(product.details);

    const variants: ProductVariantDto[] = product.variants.map((v) => ({
      id: v.id,
      product_id: product.id,
      sku: v.sku,
      size: v.size,
      color: v.color,
      color_code: v.color_code || '#111111',
      label: `${v.size} / ${v.color}`,
      price_cents: v.price_cents,
      formatted_price: formatCents(v.price_cents, currency, exchangeRate),
      converted_price: convertCents(v.price_cents, currency, exchangeRate),
      stock_quantity: v.stock_quantity,
      reserved_quantity: v.reserved_quantity,
      available_stock: v.available_stock,
      is_in_stock: v.available_stock > 0,
    }));

    const availableSizes = this.extractSortedSizes([product]);
    const availableColors = this.extractProductColorSwatches(product);

    return {
      ...card,
      description: this.localize(product.description, product.description_km, locale),
      description_en: product.description,
      description_km: product.description_km,
      images: product.images,
      variants,
      available_sizes: availableSizes,
      available_colors: availableColors,
      details,
      detail_tabs: buildProductDetailTabs({
        descriptionEn: product.description,
        descriptionKm: product.description_km,
        details,
        locale,
        currency,
        freeShippingThresholdKhr: freeShippingThreshold,
        exchangeRate,
      }),
      reviews,
    };
  }

  private toReviewDto(review: FirestoreReviewDoc): FirebaseReviewDto {
    return {
      id: review.id,
      product_id: review.product_id,
      user_id: null,
      author_name: review.author_name,
      rating: review.rating,
      title: review.title,
      body: review.body,
      is_verified_purchase: review.is_verified_purchase,
      created_at: review.created_at,
      formatted_date: formatShortDate(review.created_at),
    };
  }

  private toOrderMirrorDto(
    order: FirestoreOrderDoc,
    locale: Locale,
  ): FirestoreOrderMirrorDto {
    const rate = order.exchange_rate > 0 ? order.exchange_rate : 4100;
    const equivalentUsd = roundToTwoDecimals(order.total_cents / rate);

    return {
      ...order,
      status_label: getOrderStatusLabel(order.status, locale),
      status_color: getOrderStatusColor(order.status),
      formatted_subtotal: formatCents(order.subtotal_cents, order.currency, rate),
      formatted_discount:
        order.discount_cents > 0
          ? `-${formatCents(order.discount_cents, order.currency, rate)}`
          : formatCents(0, order.currency, rate),
      formatted_shipping:
        order.shipping_fee_cents === 0
          ? order.currency === 'USD'
            ? 'FREE'
            : '0 ៛'
          : formatCents(order.shipping_fee_cents, order.currency, rate),
      formatted_total: formatCents(order.total_cents, order.currency, rate),
      formatted_charged_total: formatAmount(
        order.total_charged_currency_amount,
        order.currency,
      ),
      equivalent_khr_amount: order.total_cents,
      formatted_equivalent_khr: formatCents(order.total_cents, 'KHR', rate),
      equivalent_usd_amount: equivalentUsd,
      formatted_equivalent_usd: formatAmount(equivalentUsd, 'USD'),
    };
  }

  private toPaymentMirrorDto(
    payment: FirestorePaymentDoc,
    locale: Locale,
    nowMs: number = Date.now(),
  ): FirestorePaymentMirrorDto {
    const expiresMs = payment.expires_at ? Date.parse(payment.expires_at) : null;
    const isExpired =
      payment.status === 'expired' ||
      (payment.status === 'pending' && expiresMs !== null && nowMs >= expiresMs);
    const timeRemainingSeconds =
      payment.status === 'pending' && expiresMs !== null
        ? Math.max(0, Math.floor((expiresMs - nowMs) / 1000))
        : 0;

    return {
      ...payment,
      status_label: getPaymentStatusLabel(payment.status, locale),
      formatted_amount: formatAmount(payment.amount, payment.currency),
      is_expired: isExpired,
      time_remaining_seconds: timeRemainingSeconds,
    };
  }

  private toDiscountDto(
    discount: FirestoreDiscountDoc,
    currency: Currency,
    exchangeRate: number,
    nowMs: number,
  ): FirestoreDiscountDto {
    const isCurrentlyValid =
      this.evaluateDiscountReason(discount, discount.min_spend_cents, nowMs) === null;

    const remainingUses =
      discount.max_uses !== null && discount.max_uses > 0
        ? Math.max(0, discount.max_uses - discount.used_count)
        : null;

    let formattedValue: string;
    if (discount.type === 'percentage') {
      formattedValue = `${discount.value}%`;
    } else if (discount.type === 'fixed_amount') {
      formattedValue = formatCents(discount.value, currency, exchangeRate);
    } else {
      formattedValue = 'Free Shipping';
    }

    return {
      ...discount,
      formatted_value: formattedValue,
      formatted_min_spend: formatCents(discount.min_spend_cents, currency, exchangeRate),
      is_currently_valid: isCurrentlyValid,
      remaining_uses: remainingUses,
    };
  }

  private findProductBySlugOrId(
    products: FirestoreProductDoc[],
    slugOrId: string,
  ): FirestoreProductDoc | null {
    const trimmed = slugOrId.trim();
    if (!trimmed) {
      return null;
    }
    const bySlug = products.find((p) => p.slug === trimmed);
    if (bySlug) {
      return bySlug;
    }
    if (/^\d+$/.test(trimmed)) {
      const numericId = Number(trimmed);
      return products.find((p) => p.id === numericId) ?? null;
    }
    return null;
  }

  private productMatchesSearchTerms(
    product: FirestoreProductDoc,
    terms: string[],
    categoryById: Map<number, FirestoreCategoryDoc>,
  ): boolean {
    const category = categoryById.get(product.category_id);
    const haystackParts: string[] = [
      product.name,
      product.name_km ?? '',
      product.tagline ?? '',
      product.tagline_km ?? '',
      product.description,
      product.sku_prefix,
      product.category_slug ?? '',
      category?.name ?? '',
      category?.name_km ?? '',
      category?.slug ?? '',
    ];

    for (const variant of product.variants) {
      haystackParts.push(variant.color, variant.sku, variant.size);
    }

    const haystack = haystackParts.join('\n').toLowerCase();
    return terms.every((term) => haystack.includes(term));
  }

  private compareSearchRelevance(
    a: FirestoreProductDoc,
    b: FirestoreProductDoc,
    searchLower: string,
  ): number {
    const rank = (name: string): number => {
      const lower = name.toLowerCase();
      if (lower.startsWith(searchLower)) return 1;
      if (lower.includes(searchLower)) return 2;
      return 3;
    };

    const diff = rank(a.name) - rank(b.name);
    return diff !== 0 ? diff : a.id - b.id;
  }

  private sortProducts(
    products: FirestoreProductDoc[],
    sort: ProductSort,
    searchLower = '',
  ): FirestoreProductDoc[] {
    const copy = [...products];

    copy.sort((a, b) => {
      if (searchLower !== '') {
        const relevanceDiff = this.compareSearchRelevance(a, b, searchLower);
        if (relevanceDiff !== 0) {
          return relevanceDiff;
        }
      }

      switch (sort) {
        case 'price_low':
          return a.base_price_cents - b.base_price_cents || a.id - b.id;
        case 'price_high':
          return b.base_price_cents - a.base_price_cents || a.id - b.id;
        case 'newest':
          return b.id - a.id;
        case 'featured':
        default: {
          if (a.is_featured !== b.is_featured) {
            return a.is_featured ? -1 : 1;
          }
          return b.id - a.id;
        }
      }
    });

    return copy;
  }

  private extractProductColorSwatches(
    product: FirestoreProductDoc,
  ): ProductColorSwatchDto[] {
    const seen = new Set<string>();
    const swatches: ProductColorSwatchDto[] = [];

    for (const v of product.variants) {
      const colorName = v.color.trim();
      if (!colorName || seen.has(colorName)) {
        continue;
      }
      seen.add(colorName);
      swatches.push({
        name: colorName,
        code: v.color_code || '#111111',
      });
    }

    return swatches;
  }

  private extractSortedSizes(products: FirestoreProductDoc[]): string[] {
    const uniqueSizes = new Set<string>();
    for (const p of products) {
      for (const v of p.variants) {
        const s = v.size.trim();
        if (s) {
          uniqueSizes.add(s);
        }
      }
    }

    return [...uniqueSizes].sort((a, b) => {
      const wa = SIZE_SORT_WEIGHTS[a.toUpperCase()] ?? 50;
      const wb = SIZE_SORT_WEIGHTS[b.toUpperCase()] ?? 50;
      return wa !== wb ? wa - wb : a.localeCompare(b);
    });
  }

  private extractFacetColors(products: FirestoreProductDoc[]): ShopColorFacetDto[] {
    const seen = new Set<string>();
    const colors: ShopColorFacetDto[] = [];

    for (const p of products) {
      for (const v of p.variants) {
        const color = v.color.trim();
        if (!color || seen.has(color)) {
          continue;
        }
        seen.add(color);
        colors.push({
          color,
          color_code: v.color_code || '#111111',
        });
      }
    }

    return colors;
  }

  private normalizeSizesQuery(size: string | string[] | undefined): string[] {
    if (!size) {
      return [];
    }
    const rawList = Array.isArray(size) ? size : [size];
    return rawList
      .flatMap((item) => item.split(','))
      .map((item) => item.trim())
      .filter((item) => item.length > 0);
  }

  private indexCategoriesById(
    categories: FirestoreCategoryDoc[],
  ): Map<number, FirestoreCategoryDoc> {
    return new Map(categories.map((c) => [c.id, c]));
  }

  private countProductsByCategoryId(
    categories: FirestoreCategoryDoc[],
    products: FirestoreProductDoc[],
  ): Map<number, number> {
    const slugToId = new Map(categories.map((c) => [c.slug, c.id]));
    const counts = new Map<number, number>();

    for (const product of products) {
      const catId =
        slugToId.has(product.category_slug ?? '') && product.category_id === 0
          ? slugToId.get(product.category_slug ?? '')!
          : product.category_id;
      counts.set(catId, (counts.get(catId) ?? 0) + 1);
    }

    return counts;
  }

  private localize(en: string, km: string | null, locale: Locale): string {
    if (locale === 'km' && km && km.trim() !== '') {
      return km;
    }
    return en;
  }

  private localizeNullable(
    en: string | null,
    km: string | null,
    locale: Locale,
  ): string | null {
    if (locale === 'km' && km && km.trim() !== '') {
      return km;
    }
    return en;
  }

  private paginate<T>(
    items: readonly T[],
    pageInput: number | undefined,
    perPageInput: number | undefined,
    defaultPerPage: number,
    maxPerPage: number,
  ): { items: T[]; meta: PaginationMeta } {
    const perPage = Math.max(
      1,
      Math.min(maxPerPage, Math.trunc(perPageInput ?? defaultPerPage)),
    );
    const currentPage = Math.max(1, Math.trunc(pageInput ?? 1));
    const total = items.length;
    const lastPage = Math.max(1, Math.ceil(total / perPage));
    const offset = (currentPage - 1) * perPage;
    const slice = items.slice(offset, offset + perPage);

    return {
      items: slice,
      meta: {
        current_page: currentPage,
        last_page: lastPage,
        per_page: perPage,
        total,
        from: slice.length > 0 ? offset + 1 : null,
        to: slice.length > 0 ? offset + slice.length : null,
        has_more_pages: currentPage < lastPage,
      },
    };
  }
}
