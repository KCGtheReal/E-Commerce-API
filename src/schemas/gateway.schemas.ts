import { z } from 'zod/v4';
import {
  EXPRESS_SHIPPING_FEE_KHR,
  EXPRESS_SHIPPING_PROVINCE,
  GATEWAY_SERVICE_NAME,
  RESPONSE_SOURCE,
} from '../../contracts/firebase-api.js';

export const BooleanFlagQuerySchema = z.union([
  z.boolean(),
  z.literal(0),
  z.literal(1),
  z.enum(['0', '1', 'true', 'false']),
]);

export const LocaleSchema = z.enum(['en', 'km']);
export const CurrencySchema = z.enum(['KHR', 'USD']);
export const ShippingMethodSchema = z.enum(['standard', 'express']);
export const ProductSortSchema = z.enum(['featured', 'newest', 'price_low', 'price_high']);
export const DiscountTypeSchema = z.enum(['percentage', 'fixed_amount', 'free_shipping']);

export const OrderStatusSchema = z.enum([
  'pending_payment',
  'paid',
  'packed',
  'shipped',
  'delivered',
  'cancelled',
  'expired',
  'refunded',
]);

export const OrderStatusColorSchema = z.enum([
  'warning',
  'success',
  'info',
  'primary',
  'danger',
  'gray',
]);

export const PaymentStatusSchema = z.enum(['pending', 'paid', 'expired', 'failed']);

export const CacheScopeSchema = z.enum([
  'all',
  'categories',
  'products',
  'settings',
  'reviews',
  'orders',
  'payments',
  'discounts',
  'bootstrap',
  'home',
]);

export const ApiErrorCodeSchema = z.enum([
  'UNAUTHORIZED',
  'FORBIDDEN',
  'NOT_FOUND',
  'VALIDATION_ERROR',
  'BAD_REQUEST',
  'RATE_LIMITED',
  'FIRESTORE_UNAVAILABLE',
  'SERVER_ERROR',
]);

export const ApiErrorResponseSchema = z.object({
  success: z.literal(false),
  source: z.literal(RESPONSE_SOURCE),
  message: z.string(),
  code: ApiErrorCodeSchema,
  errors: z.record(z.string(), z.array(z.string())).optional(),
});

export const PaginationMetaSchema = z.object({
  current_page: z.number().int(),
  last_page: z.number().int(),
  per_page: z.number().int(),
  total: z.number().int(),
  from: z.number().int().nullable(),
  to: z.number().int().nullable(),
  has_more_pages: z.boolean(),
});

export const GatewayContextQuerySchema = z.object({
  lang: LocaleSchema.optional(),
  currency: CurrencySchema.optional(),
  fresh: BooleanFlagQuerySchema.optional(),
});

export const HealthQuerySchema = z.object({
  ping: BooleanFlagQuerySchema.optional(),
});

export const HealthResponseSchema = z.object({
  status: z.enum(['ok', 'degraded']),
  service: z.literal(GATEWAY_SERVICE_NAME),
  source: z.literal(RESPONSE_SOURCE),
  project_id: z.string(),
  database_id: z.string(),
  region: z.string(),
  firestore_connected: z.boolean(),
  cache_enabled: z.boolean(),
  cache_entries: z.number().int(),
  uptime_seconds: z.number(),
  timestamp: z.string(),
});

export const CategorySummaryDtoSchema = z.object({
  id: z.number().int(),
  name: z.string(),
  name_en: z.string(),
  name_km: z.string().nullable(),
  slug: z.string(),
});

export const CategoryDtoSchema = CategorySummaryDtoSchema.extend({
  description: z.string().nullable(),
  description_en: z.string().nullable(),
  description_km: z.string().nullable(),
  image_url: z.string().nullable(),
  sort_order: z.number().int(),
  products_count: z.number().int().optional(),
});

export const ProductImageDtoSchema = z.object({
  id: z.number().int(),
  image_url: z.string(),
  alt_text: z.string().nullable(),
  is_primary: z.boolean(),
  sort_order: z.number().int(),
});

export const ProductColorSwatchDtoSchema = z.object({
  name: z.string(),
  code: z.string(),
});

export const ProductVariantDtoSchema = z.object({
  id: z.number().int(),
  product_id: z.number().int(),
  sku: z.string(),
  size: z.string(),
  color: z.string(),
  color_code: z.string(),
  label: z.string(),
  price_cents: z.number().int(),
  formatted_price: z.string(),
  converted_price: z.number(),
  stock_quantity: z.number().int(),
  reserved_quantity: z.number().int(),
  available_stock: z.number().int(),
  is_in_stock: z.boolean(),
});

export const ProductDetailsRawDtoSchema = z.object({
  fabric: z.string().nullable(),
  care: z.string().nullable(),
  fit: z.string().nullable(),
  shipping: z.string().nullable(),
});

export const ProductDetailTabDtoSchema = z.object({
  key: z.enum(['description', 'fabric', 'care', 'fit', 'shipping']),
  title: z.string(),
  content: z.string(),
});

export const FirebaseReviewDtoSchema = z.object({
  id: z.number().int(),
  product_id: z.number().int(),
  user_id: z.null(),
  author_name: z.string(),
  rating: z.union([
    z.literal(1),
    z.literal(2),
    z.literal(3),
    z.literal(4),
    z.literal(5),
  ]),
  title: z.string().nullable(),
  body: z.string(),
  is_verified_purchase: z.boolean(),
  created_at: z.string(),
  formatted_date: z.string(),
});

export const ProductCardDtoSchema = z.object({
  id: z.number().int(),
  name: z.string(),
  name_en: z.string(),
  name_km: z.string().nullable(),
  slug: z.string(),
  sku_prefix: z.string(),
  tagline: z.string().nullable(),
  tagline_en: z.string().nullable(),
  tagline_km: z.string().nullable(),
  category: CategorySummaryDtoSchema.nullable(),
  primary_image_url: z.string(),
  base_price_cents: z.number().int(),
  compare_at_price_cents: z.number().int().nullable(),
  formatted_price: z.string(),
  formatted_compare_at_price: z.string().nullable(),
  converted_price: z.number(),
  converted_compare_at_price: z.number().nullable(),
  is_on_sale: z.boolean(),
  is_featured: z.boolean(),
  is_new_arrival: z.boolean(),
  is_best_seller: z.boolean(),
  is_in_stock: z.boolean(),
  total_stock: z.number().int(),
  average_rating: z.number(),
  review_count: z.number().int(),
  colors: z.array(ProductColorSwatchDtoSchema),
});

export const ProductDetailDtoSchema = ProductCardDtoSchema.extend({
  description: z.string(),
  description_en: z.string(),
  description_km: z.string().nullable(),
  images: z.array(ProductImageDtoSchema),
  variants: z.array(ProductVariantDtoSchema),
  available_sizes: z.array(z.string()),
  available_colors: z.array(ProductColorSwatchDtoSchema),
  details: ProductDetailsRawDtoSchema,
  detail_tabs: z.array(ProductDetailTabDtoSchema),
  reviews: z.array(FirebaseReviewDtoSchema),
});

export const SizeGuideDataDtoSchema = z.object({
  title: z.string(),
  subtitle: z.string(),
  fit_note_title: z.string(),
  fit_note_body: z.string(),
  tip: z.string(),
  tables: z.array(
    z.object({
      id: z.enum(['tees', 'hoodies']),
      title: z.string(),
      columns: z.object({
        size: z.string(),
        chest: z.string(),
        length: z.string(),
        shoulder: z.string(),
        sleeve: z.string(),
      }),
      rows: z.array(
        z.object({
          size: z.string(),
          chest_cm: z.number(),
          length_cm: z.number(),
          shoulder_cm: z.number(),
          sleeve_cm: z.number(),
        }),
      ),
    }),
  ),
  how_to_measure_title: z.string(),
  how_to_measure: z.array(
    z.object({
      key: z.enum(['chest', 'length', 'shoulder', 'sleeve']),
      label: z.string(),
      description: z.string(),
    }),
  ),
});

export const PageSummaryDtoSchema = z.object({
  slug: z.enum(['about', 'faq', 'shipping', 'privacy', 'terms', 'size-guide']),
  title: z.string(),
  subtitle: z.string().nullable(),
  endpoint: z.string(),
});

export const StoreBootstrapSettingsDtoSchema = z.object({
  store_name: z.string(),
  store_tagline: z.string(),
  store_tagline_km: z.string(),
  store_email: z.string(),
  store_phone: z.string(),
  store_address: z.string(),
  announcement_banner_en: z.string(),
  announcement_banner_km: z.string(),
  announcement_banner: z.string(),
  exchange_rate: z.number().int(),
  free_shipping_threshold: z.number().int(),
  formatted_free_shipping_threshold: z.string(),
  express_shipping_fee_khr: z.literal(EXPRESS_SHIPPING_FEE_KHR),
  express_shipping_province: z.literal(EXPRESS_SHIPPING_PROVINCE),
  province_shipping_fees: z.record(z.string(), z.number()),
  provinces: z.array(z.string()),
  bakong_mock: z.boolean(),
  bakong_currency: CurrencySchema,
  qr_ttl_seconds: z.number().int(),
});

export const BootstrapResponseSchema = z.object({
  source: z.literal(RESPONSE_SOURCE),
  cached: z.boolean(),
  locale: LocaleSchema,
  currency: CurrencySchema,
  settings: StoreBootstrapSettingsDtoSchema,
  categories: z.array(CategoryDtoSchema),
  size_guide: SizeGuideDataDtoSchema,
  pages: z.array(PageSummaryDtoSchema),
  authenticated: z.literal(false),
  user: z.null(),
  cart: z.null(),
});

export const HomeResponseSchema = z.object({
  source: z.literal(RESPONSE_SOURCE),
  cached: z.boolean(),
  categories: z.array(CategoryDtoSchema),
  featured_products: z.array(ProductCardDtoSchema),
  new_arrivals: z.array(ProductCardDtoSchema),
  best_sellers: z.array(ProductCardDtoSchema),
});

export const CategoriesListResponseSchema = z.object({
  source: z.literal(RESPONSE_SOURCE),
  cached: z.boolean(),
  data: z.array(CategoryDtoSchema),
  meta: z.object({ total: z.number().int() }),
});

export const CategorySlugParamsSchema = z.object({
  slug: z.string().min(1),
});

export const CategoryProductsQuerySchema = GatewayContextQuerySchema.extend({
  in_stock: BooleanFlagQuerySchema.optional(),
  sort: ProductSortSchema.optional(),
  page: z.coerce.number().int().min(1).optional(),
  per_page: z.coerce.number().int().min(1).max(50).optional(),
});

export const CategoryDetailResponseSchema = z.object({
  source: z.literal(RESPONSE_SOURCE),
  cached: z.boolean(),
  data: CategoryDtoSchema,
  products: z.array(ProductCardDtoSchema),
  meta: PaginationMetaSchema,
});

export const ProductsQuerySchema = GatewayContextQuerySchema.extend({
  q: z.string().optional(),
  category: z.string().optional(),
  size: z.union([z.string(), z.array(z.string())]).optional(),
  'size[]': z.union([z.string(), z.array(z.string())]).optional(),
  color: z.string().optional(),
  min_price: z.coerce.number().min(0).optional(),
  max_price: z.coerce.number().min(0).optional(),
  in_stock: BooleanFlagQuerySchema.optional(),
  featured: BooleanFlagQuerySchema.optional(),
  new_arrival: BooleanFlagQuerySchema.optional(),
  best_seller: BooleanFlagQuerySchema.optional(),
  sort: ProductSortSchema.optional(),
  page: z.coerce.number().int().min(1).optional(),
  per_page: z.coerce.number().int().min(1).max(50).optional(),
});

export const ShopFacetsDtoSchema = z.object({
  all_products_count: z.number().int(),
  categories: z.array(
    z.object({
      id: z.number().int(),
      name: z.string(),
      slug: z.string(),
      products_count: z.number().int(),
    }),
  ),
  available_sizes: z.array(z.string()),
  available_colors: z.array(
    z.object({
      color: z.string(),
      color_code: z.string(),
    }),
  ),
  active_filter_count: z.number().int(),
  currency: CurrencySchema,
  exchange_rate: z.number().int(),
});

export const ProductsResponseSchema = z.object({
  source: z.literal(RESPONSE_SOURCE),
  cached: z.boolean(),
  data: z.array(ProductCardDtoSchema),
  meta: PaginationMetaSchema,
  facets: ShopFacetsDtoSchema,
});

export const ProductSlugOrIdParamsSchema = z.object({
  slugOrId: z.string().min(1),
});

export const ProductDetailResponseSchema = z.object({
  source: z.literal(RESPONSE_SOURCE),
  cached: z.boolean(),
  product: ProductDetailDtoSchema,
  has_purchased: z.literal(false),
  in_wishlist: z.literal(false),
  related_products: z.array(ProductCardDtoSchema),
});

export const ProductReviewsQuerySchema = GatewayContextQuerySchema.extend({
  rating: z.coerce.number().int().min(1).max(5).optional(),
  verified_only: BooleanFlagQuerySchema.optional(),
  page: z.coerce.number().int().min(1).optional(),
  per_page: z.coerce.number().int().min(1).max(50).optional(),
});

export const ProductReviewsResponseSchema = z.object({
  source: z.literal(RESPONSE_SOURCE),
  cached: z.boolean(),
  product: z.object({
    id: z.number().int(),
    slug: z.string(),
    name: z.string(),
    average_rating: z.number(),
    review_count: z.number().int(),
  }),
  data: z.array(FirebaseReviewDtoSchema),
  meta: PaginationMetaSchema,
});

export const SearchSuggestQuerySchema = GatewayContextQuerySchema.extend({
  q: z.string().optional(),
});

export const SearchSuggestResponseSchema = z.object({
  source: z.literal(RESPONSE_SOURCE),
  cached: z.boolean(),
  query: z.string(),
  popular_searches: z.array(z.string()),
  categories: z.array(
    z.object({
      name: z.string(),
      slug: z.string(),
    }),
  ),
  products: z.array(
    z.object({
      id: z.number().int(),
      name: z.string(),
      slug: z.string(),
      image_url: z.string(),
      price: z.string(),
      compare_at_price: z.string().nullable(),
      price_cents: z.number().int(),
      compare_at_price_cents: z.number().int().nullable(),
      category: z.string().nullable(),
      is_in_stock: z.boolean(),
    }),
  ),
  total: z.number().int(),
});

export const SettingValueSchema = z.union([
  z.string(),
  z.number(),
  z.boolean(),
  z.record(z.string(), z.number()),
]);

export const PublicSettingsResponseSchema = z.object({
  source: z.literal(RESPONSE_SOURCE),
  cached: z.boolean(),
  locale: LocaleSchema,
  currency: CurrencySchema,
  data: StoreBootstrapSettingsDtoSchema,
  raw: z.record(z.string(), SettingValueSchema),
});

export const ReviewsQuerySchema = GatewayContextQuerySchema.extend({
  product_id: z.coerce.number().int().min(1).optional(),
  rating: z.coerce.number().int().min(1).max(5).optional(),
  verified_only: BooleanFlagQuerySchema.optional(),
  page: z.coerce.number().int().min(1).optional(),
  per_page: z.coerce.number().int().min(1).max(50).optional(),
});

export const ReviewsListResponseSchema = z.object({
  source: z.literal(RESPONSE_SOURCE),
  cached: z.boolean(),
  data: z.array(FirebaseReviewDtoSchema),
  meta: PaginationMetaSchema,
});

// --- Protected Back-Office Mirror Schemas ---

export const FirestoreOrderMirrorDtoSchema = z.object({
  id: z.number().int(),
  number: z.string(),
  status: OrderStatusSchema,
  currency: CurrencySchema,
  exchange_rate: z.number().int(),
  subtotal_cents: z.number().int(),
  discount_cents: z.number().int(),
  discount_code: z.string().nullable(),
  shipping_fee_cents: z.number().int(),
  shipping_method: ShippingMethodSchema,
  total_cents: z.number().int(),
  total_charged_currency_amount: z.number(),
  province: z.string().nullable(),
  items_count: z.number().int(),
  shipping_carrier: z.string().nullable(),
  tracking_number: z.string().nullable(),
  paid_at: z.string().nullable(),
  shipped_at: z.string().nullable(),
  delivered_at: z.string().nullable(),
  cancelled_at: z.string().nullable(),
  updated_at: z.string(),
  status_label: z.string(),
  status_color: OrderStatusColorSchema,
  formatted_subtotal: z.string(),
  formatted_discount: z.string(),
  formatted_shipping: z.string(),
  formatted_total: z.string(),
  formatted_charged_total: z.string(),
  equivalent_khr_amount: z.number().int(),
  formatted_equivalent_khr: z.string(),
  equivalent_usd_amount: z.number(),
  formatted_equivalent_usd: z.string(),
});

export const FirestorePaymentMirrorDtoSchema = z.object({
  id: z.number().int(),
  order_id: z.number().int(),
  order_number: z.string().nullable(),
  provider: z.literal('bakong_khqr'),
  currency: CurrencySchema,
  amount: z.number(),
  status: PaymentStatusSchema,
  expires_at: z.string().nullable(),
  paid_at: z.string().nullable(),
  updated_at: z.string(),
  status_label: z.string(),
  formatted_amount: z.string(),
  is_expired: z.boolean(),
  time_remaining_seconds: z.number().int(),
});

export const FirestoreDiscountDtoSchema = z.object({
  id: z.number().int(),
  code: z.string(),
  type: DiscountTypeSchema,
  value: z.number().int(),
  min_spend_cents: z.number().int(),
  max_uses: z.number().int().nullable(),
  used_count: z.number().int(),
  starts_at: z.string().nullable(),
  expires_at: z.string().nullable(),
  is_active: z.boolean(),
  updated_at: z.string(),
  formatted_value: z.string(),
  formatted_min_spend: z.string(),
  is_currently_valid: z.boolean(),
  remaining_uses: z.number().int().nullable(),
});

export const OrdersQuerySchema = GatewayContextQuerySchema.extend({
  status: OrderStatusSchema.optional(),
  order_currency: CurrencySchema.optional(),
  province: z.string().optional(),
  shipping_method: ShippingMethodSchema.optional(),
  q: z.string().optional(),
  page: z.coerce.number().int().min(1).optional(),
  per_page: z.coerce.number().int().min(1).max(100).optional(),
});

export const OrdersListResponseSchema = z.object({
  source: z.literal(RESPONSE_SOURCE),
  cached: z.boolean(),
  data: z.array(FirestoreOrderMirrorDtoSchema),
  meta: PaginationMetaSchema,
});

export const OrderNumberParamsSchema = z.object({
  number: z.string().min(1),
});

export const OrderDetailResponseSchema = z.object({
  source: z.literal(RESPONSE_SOURCE),
  cached: z.boolean(),
  data: FirestoreOrderMirrorDtoSchema,
  payments: z.array(FirestorePaymentMirrorDtoSchema),
});

export const PaymentsQuerySchema = GatewayContextQuerySchema.extend({
  status: PaymentStatusSchema.optional(),
  order_number: z.string().optional(),
  order_id: z.coerce.number().int().min(1).optional(),
  payment_currency: CurrencySchema.optional(),
  page: z.coerce.number().int().min(1).optional(),
  per_page: z.coerce.number().int().min(1).max(100).optional(),
});

export const PaymentsListResponseSchema = z.object({
  source: z.literal(RESPONSE_SOURCE),
  cached: z.boolean(),
  data: z.array(FirestorePaymentMirrorDtoSchema),
  meta: PaginationMetaSchema,
});

export const DiscountsQuerySchema = GatewayContextQuerySchema.extend({
  active_only: BooleanFlagQuerySchema.optional(),
  type: DiscountTypeSchema.optional(),
  page: z.coerce.number().int().min(1).optional(),
  per_page: z.coerce.number().int().min(1).max(100).optional(),
});

export const DiscountsListResponseSchema = z.object({
  source: z.literal(RESPONSE_SOURCE),
  cached: z.boolean(),
  data: z.array(FirestoreDiscountDtoSchema),
  meta: PaginationMetaSchema,
});

export const ValidateDiscountQuerySchema = GatewayContextQuerySchema.extend({
  code: z.string().trim().min(1, 'Promo code is required.'),
  subtotal_cents: z.coerce.number().int().min(0).optional(),
  shipping_fee_cents: z.coerce.number().int().min(0).optional(),
  shipping_method: ShippingMethodSchema.optional(),
  province: z.string().optional(),
});

export const ValidateDiscountResponseSchema = z.object({
  source: z.literal(RESPONSE_SOURCE),
  cached: z.boolean(),
  valid: z.boolean(),
  reason: z
    .enum([
      'NOT_FOUND',
      'INACTIVE',
      'NOT_STARTED',
      'EXPIRED',
      'USAGE_LIMIT_REACHED',
      'MIN_SPEND_NOT_MET',
    ])
    .nullable(),
  code: z.string(),
  discount: FirestoreDiscountDtoSchema.nullable(),
  calculated_discount_cents: z.number().int(),
  formatted_calculated_discount: z.string(),
  min_spend_cents: z.number().int(),
  formatted_min_spend: z.string(),
});

export const CacheInvalidateBodySchema = z
  .object({
    scopes: z.array(CacheScopeSchema).optional(),
  })
  .optional();

export const CacheInvalidateResponseSchema = z.object({
  source: z.literal(RESPONSE_SOURCE),
  invalidated_scopes: z.array(CacheScopeSchema),
  cleared_entries: z.number().int(),
  timestamp: z.string(),
});

let schemasRegistered = false;

export function registerOpenApiSchemaComponents(): void {
  if (schemasRegistered) {
    return;
  }
  schemasRegistered = true;

  z.globalRegistry.add(ApiErrorResponseSchema, { id: 'ApiErrorResponse' });
  z.globalRegistry.add(PaginationMetaSchema, { id: 'PaginationMeta' });
  z.globalRegistry.add(HealthResponseSchema, { id: 'HealthResponse' });
  z.globalRegistry.add(CategoryDtoSchema, { id: 'CategoryDto' });
  z.globalRegistry.add(ProductCardDtoSchema, { id: 'ProductCardDto' });
  z.globalRegistry.add(ProductDetailDtoSchema, { id: 'ProductDetailDto' });
  z.globalRegistry.add(FirebaseReviewDtoSchema, { id: 'FirebaseReviewDto' });
  z.globalRegistry.add(StoreBootstrapSettingsDtoSchema, { id: 'StoreBootstrapSettingsDto' });
  z.globalRegistry.add(BootstrapResponseSchema, { id: 'BootstrapResponse' });
  z.globalRegistry.add(HomeResponseSchema, { id: 'HomeResponse' });
  z.globalRegistry.add(ProductsResponseSchema, { id: 'ProductsResponse' });
  z.globalRegistry.add(ProductDetailResponseSchema, { id: 'ProductDetailResponse' });
  z.globalRegistry.add(SearchSuggestResponseSchema, { id: 'SearchSuggestResponse' });
  z.globalRegistry.add(FirestoreOrderMirrorDtoSchema, { id: 'FirestoreOrderMirrorDto' });
  z.globalRegistry.add(FirestorePaymentMirrorDtoSchema, { id: 'FirestorePaymentMirrorDto' });
  z.globalRegistry.add(FirestoreDiscountDtoSchema, { id: 'FirestoreDiscountDto' });
  z.globalRegistry.add(ValidateDiscountResponseSchema, { id: 'ValidateDiscountResponse' });
  z.globalRegistry.add(CacheInvalidateResponseSchema, { id: 'CacheInvalidateResponse' });
}
