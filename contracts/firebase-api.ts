/**
 * RESET Store — Firebase Cloud Firestore Gateway API Contract (v1)
 *
 * Strictly typed Single Source of Truth contract for `API/` (Node.js 22 + Fastify v5 + Zod).
 *
 * ALIGNMENT GUARANTEES:
 *  1. Document schemas match `Website Project/app/Services/FirebaseFirestoreService.php` 1:1
 *     for collections: `categories`, `products`, `discounts`, `settings`, `reviews`,
 *     `orders`, and `payments` in Cloud Firestore (`reset-store-ecommerce`, `asia-southeast1`).
 *  2. Storefront response payloads (`/bootstrap`, `/home`, `/products`, `/products/:slugOrId`,
 *     `/search/suggest`) match `Website Project/contracts/api.ts` 1:1 so BOTH `Mobile Project`
 *     (Flutter Dart DTOs) and `Website Project` (Blade/Laravel clients) deserialize responses
 *     with zero structural mismatch.
 *  3. Monetary integer fields (`*_cents`) store BASE CAMBODIAN RIEL (KHR ៛), NEVER USD cents.
 *     Example: `200000` = `200,000 ៛`. USD display divides base KHR by live `exchange_rate`
 *     (default `4100`).
 *  4. Zero `any` types are permitted anywhere in this contract.
 */

// ============================================================================
// 1. PROTOCOL, SERVICE METADATA, HEADERS & ROUTE CONSTANTS
// ============================================================================

export const GATEWAY_SERVICE_NAME = 'reset-firebase-gateway' as const;
export const GATEWAY_DEFAULT_PORT = 4000 as const;
export const FIREBASE_PROJECT_ID = 'reset-store-ecommerce' as const;
export const FIREBASE_DATABASE_ID = '(default)' as const;
export const FIREBASE_REGION = 'asia-southeast1' as const;
export const DEFAULT_CREDENTIALS_RELATIVE_PATH =
  '../Website Project/storage/app/firebase/service-account.json' as const;

export const API_BASE_PREFIX = '/api/firebase' as const;
export const OPENAPI_SPEC_PATH = '/openapi.json' as const;
export const SWAGGER_DOCS_PATH = '/docs' as const;
export const HEALTH_PATH = '/health' as const;
export const RESPONSE_SOURCE = 'firebase' as const;

export const API_HEADERS = {
  API_KEY: 'X-API-Key',
  LOCALE: 'X-Locale',
  ACCEPT_LANGUAGE: 'Accept-Language',
  CURRENCY: 'X-Currency',
  ACCEPT: 'Accept',
  CONTENT_TYPE: 'Content-Type',
} as const;

export const API_ROUTES = {
  // Operational & OpenAPI Docs
  HEALTH: HEALTH_PATH,
  OPENAPI_JSON: OPENAPI_SPEC_PATH,
  SWAGGER_DOCS: SWAGGER_DOCS_PATH,

  // Public Storefront Read Endpoints (Non-PII)
  BOOTSTRAP: `${API_BASE_PREFIX}/bootstrap`,
  HOME: `${API_BASE_PREFIX}/home`,
  CATEGORIES: `${API_BASE_PREFIX}/categories`,
  CATEGORY_DETAIL: (slug: string): string => `${API_BASE_PREFIX}/categories/${slug}`,
  PRODUCTS: `${API_BASE_PREFIX}/products`,
  PRODUCT_DETAIL: (slugOrId: string | number): string =>
    `${API_BASE_PREFIX}/products/${slugOrId}`,
  PRODUCT_REVIEWS: (slugOrId: string | number): string =>
    `${API_BASE_PREFIX}/products/${slugOrId}/reviews`,
  SEARCH_SUGGEST: `${API_BASE_PREFIX}/search/suggest`,
  SETTINGS: `${API_BASE_PREFIX}/settings`,
  REVIEWS: `${API_BASE_PREFIX}/reviews`,

  // Protected Back-Office & Service Endpoints (Requires X-API-Key)
  ORDERS: `${API_BASE_PREFIX}/orders`,
  ORDER_DETAIL: (orderNumber: string): string =>
    `${API_BASE_PREFIX}/orders/${orderNumber}`,
  PAYMENTS: `${API_BASE_PREFIX}/payments`,
  DISCOUNTS: `${API_BASE_PREFIX}/discounts`,
  DISCOUNT_VALIDATE: `${API_BASE_PREFIX}/discounts/validate`,
  CACHE_INVALIDATE: `${API_BASE_PREFIX}/cache/invalidate`,
} as const;

export const HTTP_STATUS = {
  OK: 200,
  BAD_REQUEST: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  UNPROCESSABLE_ENTITY: 422,
  TOO_MANY_REQUESTS: 429,
  INTERNAL_SERVER_ERROR: 500,
  SERVICE_UNAVAILABLE: 503,
} as const;

export type HttpStatusCode = (typeof HTTP_STATUS)[keyof typeof HTTP_STATUS];

// ============================================================================
// 2. DOMAIN CONSTANTS, ALLOWLISTS & SECURITY BOUNDARIES
// ============================================================================

export const FIRESTORE_COLLECTIONS = [
  'categories',
  'products',
  'discounts',
  'settings',
  'reviews',
  'orders',
  'payments',
] as const;

export type FirestoreCollectionName = (typeof FIRESTORE_COLLECTIONS)[number];

/**
 * Exact allowlist mirrored from `FirebaseFirestoreService::SETTINGS_PUBLIC_ALLOWLIST`.
 */
export const SETTINGS_PUBLIC_ALLOWLIST = [
  'store_name',
  'store_tagline',
  'store_tagline_km',
  'exchange_rate',
  'free_shipping_threshold',
  'announcement_banner_en',
  'announcement_banner_km',
  'province_shipping_fees',
  'store_email',
  'store_phone',
  'store_address',
] as const;

export type PublicSettingKey = (typeof SETTINGS_PUBLIC_ALLOWLIST)[number];

/**
 * Defense-in-depth denylist mirrored from `FirebaseFirestoreService::FORBIDDEN_SENSITIVE_KEYS`.
 * Gateway response serializers strip these keys recursively if ever encountered.
 */
export const FORBIDDEN_SENSITIVE_KEYS = [
  'password',
  'remember_token',
  'token_hash',
  'api_tokens',
  'email',
  'phone',
  'street_address',
  'district',
  'commune',
  'billing_address',
  'shipping_address',
  'customer_notes',
  'refund_note',
  'qr_string',
  'md5',
  'account_id',
  'bakong_response',
  'manual_paid_note',
  'manual_paid_by',
  'error_message',
] as const;

export const CAMBODIA_PROVINCES = [
  'Phnom Penh',
  'Kandal',
  'Siem Reap',
  'Battambang',
  'Sihanoukville',
  'Kampot',
  'Kep',
  'Takeo',
  'Kampong Cham',
  'Kampong Chhnang',
  'Kampong Speu',
  'Kampong Thom',
  'Koh Kong',
  'Kratie',
  'Mondulkiri',
  'Oddar Meanchey',
  'Pailin',
  'Preah Vihear',
  'Prey Veng',
  'Pursat',
  'Ratanakiri',
  'Stung Treng',
  'Svay Rieng',
  'Tboung Khmum',
  'Banteay Meanchey',
] as const;

export const DEFAULT_EXCHANGE_RATE_KHR = 4100 as const;
export const DEFAULT_FREE_SHIPPING_THRESHOLD_KHR = 200000 as const;
export const EXPRESS_SHIPPING_FEE_KHR = 12000 as const;
export const EXPRESS_SHIPPING_PROVINCE = 'Phnom Penh' as const;
export const DEFAULT_QR_TTL_SECONDS = 600 as const;
export const DEFAULT_PRODUCT_IMAGE_URL =
  'https://images.unsplash.com/photo-1521572267360-ee0c2909d518?auto=format&fit=crop&w=800&q=80' as const;

export const POPULAR_SEARCH_SUGGESTIONS: readonly string[] = [
  'Heavyweight Boxy Tee',
  'Hoodies & Outerwear',
  'Raw Edge Tee',
  'Tactical Cargo',
  'Oversized',
] as const;

export const SIZE_SORT_WEIGHTS: Readonly<Record<string, number>> = {
  XXS: 1,
  XS: 2,
  S: 3,
  M: 4,
  L: 5,
  XL: 6,
  XXL: 7,
  '2XL': 7,
  '3XL': 8,
  'ONE SIZE': 9,
  ONESIZE: 9,
  FREE: 9,
} as const;

// ============================================================================
// 3. CORE ENUMS & PRIMITIVE UNIONS
// ============================================================================

export type Locale = 'en' | 'km';
export type Currency = 'KHR' | 'USD';
export type ShippingMethod = 'standard' | 'express';
export type ProductSort = 'featured' | 'newest' | 'price_low' | 'price_high';
export type DiscountType = 'percentage' | 'fixed_amount' | 'free_shipping';

export type OrderStatus =
  | 'pending_payment'
  | 'paid'
  | 'packed'
  | 'shipped'
  | 'delivered'
  | 'cancelled'
  | 'expired'
  | 'refunded';

export type OrderStatusColor =
  | 'warning'
  | 'success'
  | 'info'
  | 'primary'
  | 'danger'
  | 'gray';

export type PaymentStatus = 'pending' | 'paid' | 'expired' | 'failed';

export type InfoPageSlug =
  | 'about'
  | 'faq'
  | 'shipping'
  | 'privacy'
  | 'terms'
  | 'size-guide';

export type ProductDetailTabKey =
  | 'description'
  | 'fabric'
  | 'care'
  | 'fit'
  | 'shipping';

export type CacheScope =
  | 'all'
  | 'categories'
  | 'products'
  | 'settings'
  | 'reviews'
  | 'orders'
  | 'payments'
  | 'discounts'
  | 'bootstrap'
  | 'home';

export type DiscountValidationReason =
  | 'NOT_FOUND'
  | 'INACTIVE'
  | 'NOT_STARTED'
  | 'EXPIRED'
  | 'USAGE_LIMIT_REACHED'
  | 'MIN_SPEND_NOT_MET';

export type ApiErrorCode =
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'VALIDATION_ERROR'
  | 'BAD_REQUEST'
  | 'RATE_LIMITED'
  | 'FIRESTORE_UNAVAILABLE'
  | 'SERVER_ERROR';

// ============================================================================
// 4. RAW CLOUD FIRESTORE DOCUMENT SCHEMAS (1:1 WITH FirebaseFirestoreService.php)
// ============================================================================

export type IsoTimestampString = string;

export interface FirestoreCategoryDoc {
  id: number;
  name: string;
  name_km: string | null;
  slug: string;
  description: string | null;
  description_km: string | null;
  image_url: string | null;
  is_active: boolean;
  sort_order: number;
  updated_at: IsoTimestampString;
}

export interface FirestoreProductImageDoc {
  id: number;
  image_url: string;
  alt_text: string | null;
  is_primary: boolean;
  sort_order: number;
}

export interface FirestoreProductVariantDoc {
  id: number;
  sku: string;
  size: string;
  color: string;
  color_code: string;
  price_cents: number;
  stock_quantity: number;
  reserved_quantity: number;
  available_stock: number;
}

export interface FirestoreProductDetailsMap {
  fabric?: string | null;
  care?: string | null;
  fit?: string | null;
  shipping?: string | null;
}

/**
 * PHP `is_array($product->details) ? $product->details : []` serializes empty
 * arrays as Firestore `arrayValue` (`[]`) and associative details as `mapValue`.
 */
export type FirestoreProductDetailsDoc = FirestoreProductDetailsMap | readonly [];

export interface FirestoreProductDoc {
  id: number;
  category_id: number;
  category_slug: string | null;
  name: string;
  name_km: string | null;
  slug: string;
  sku_prefix: string;
  tagline: string | null;
  tagline_km: string | null;
  description: string;
  description_km: string | null;
  details: FirestoreProductDetailsDoc;
  base_price_cents: number;
  compare_at_price_cents: number | null;
  is_featured: boolean;
  is_new_arrival: boolean;
  is_best_seller: boolean;
  is_published: boolean;
  total_stock: number;
  is_in_stock: boolean;
  average_rating: number;
  review_count: number;
  images: FirestoreProductImageDoc[];
  variants: FirestoreProductVariantDoc[];
  updated_at: IsoTimestampString;
}

export interface FirestoreDiscountDoc {
  id: number;
  code: string;
  type: DiscountType;
  value: number;
  min_spend_cents: number;
  max_uses: number | null;
  used_count: number;
  starts_at: IsoTimestampString | null;
  expires_at: IsoTimestampString | null;
  is_active: boolean;
  updated_at: IsoTimestampString;
}

export type FirestoreSettingValue =
  | string
  | number
  | boolean
  | Record<string, number>;

export interface FirestoreSettingDoc {
  key: PublicSettingKey;
  group: string;
  value: FirestoreSettingValue;
  updated_at: IsoTimestampString;
}

export interface FirestoreReviewDoc {
  id: number;
  product_id: number;
  author_name: string;
  rating: 1 | 2 | 3 | 4 | 5;
  title: string | null;
  body: string;
  is_verified_purchase: boolean;
  is_approved: boolean;
  created_at: IsoTimestampString;
  updated_at: IsoTimestampString;
}

export interface FirestoreOrderDoc {
  id: number;
  number: string;
  status: OrderStatus;
  currency: Currency;
  exchange_rate: number;
  subtotal_cents: number;
  discount_cents: number;
  discount_code: string | null;
  shipping_fee_cents: number;
  shipping_method: ShippingMethod;
  total_cents: number;
  total_charged_currency_amount: number;
  province: string | null;
  items_count: number;
  shipping_carrier: string | null;
  tracking_number: string | null;
  paid_at: IsoTimestampString | null;
  shipped_at: IsoTimestampString | null;
  delivered_at: IsoTimestampString | null;
  cancelled_at: IsoTimestampString | null;
  updated_at: IsoTimestampString;
}

export interface FirestorePaymentDoc {
  id: number;
  order_id: number;
  order_number: string | null;
  provider: 'bakong_khqr';
  currency: Currency;
  amount: number;
  status: PaymentStatus;
  expires_at: IsoTimestampString | null;
  paid_at: IsoTimestampString | null;
  updated_at: IsoTimestampString;
}

// ============================================================================
// 5. SHARED HEADERS, ENVELOPES, PAGINATION & ERROR CONTRACTS
// ============================================================================

export interface PublicRequestHeaders {
  'X-Locale'?: Locale;
  'Accept-Language'?: string;
  'X-Currency'?: Currency;
}

export interface ProtectedRequestHeaders extends PublicRequestHeaders {
  'X-API-Key': string;
}

export interface GatewayContextQueryParams {
  lang?: Locale;
  currency?: Currency;
  fresh?: boolean | 0 | 1 | '0' | '1' | 'true' | 'false';
}

export interface GatewayProvenance {
  source: typeof RESPONSE_SOURCE;
  cached: boolean;
}

export interface PaginationMeta {
  current_page: number;
  last_page: number;
  per_page: number;
  total: number;
  from: number | null;
  to: number | null;
  has_more_pages: boolean;
}

export interface CollectionCountMeta {
  total: number;
}

export interface ApiErrorResponse {
  success: false;
  source: typeof RESPONSE_SOURCE;
  message: string;
  code: ApiErrorCode;
  errors?: Record<string, string[]>;
}

// ============================================================================
// 6. CANONICAL RESPONSE DTOs (ALIGNED WITH Website Project/contracts/api.ts)
// ============================================================================

export interface CategorySummaryDto {
  id: number;
  name: string;
  name_en: string;
  name_km: string | null;
  slug: string;
}

export interface CategoryDto extends CategorySummaryDto {
  description: string | null;
  description_en: string | null;
  description_km: string | null;
  image_url: string | null;
  sort_order: number;
  products_count?: number;
}

export interface ProductImageDto {
  id: number;
  image_url: string;
  alt_text: string | null;
  is_primary: boolean;
  sort_order: number;
}

export interface ProductColorSwatchDto {
  name: string;
  code: string;
}

export interface ProductVariantDto {
  id: number;
  product_id: number;
  sku: string;
  size: string;
  color: string;
  color_code: string;
  label: string;
  price_cents: number;
  formatted_price: string;
  converted_price: number;
  stock_quantity: number;
  reserved_quantity: number;
  available_stock: number;
  is_in_stock: boolean;
}

export interface ProductDetailsRawDto {
  fabric: string | null;
  care: string | null;
  fit: string | null;
  shipping: string | null;
}

export interface ProductDetailTabDto {
  key: ProductDetailTabKey;
  title: string;
  content: string;
}

/**
 * Approved storefront review mirrored from Firestore `reviews/{id}`.
 * `user_id` is strictly `null` (zero-PII guarantee) while preserving key
 * compatibility with `Website Project/contracts/api.ts` and Flutter's `ReviewDto`.
 */
export interface FirebaseReviewDto {
  id: number;
  product_id: number;
  user_id: null;
  author_name: string;
  rating: 1 | 2 | 3 | 4 | 5;
  title: string | null;
  body: string;
  is_verified_purchase: boolean;
  created_at: IsoTimestampString;
  formatted_date: string;
}

export interface ProductCardDto {
  id: number;
  name: string;
  name_en: string;
  name_km: string | null;
  slug: string;
  sku_prefix: string;
  tagline: string | null;
  tagline_en: string | null;
  tagline_km: string | null;
  category: CategorySummaryDto | null;
  primary_image_url: string;
  base_price_cents: number;
  compare_at_price_cents: number | null;
  formatted_price: string;
  formatted_compare_at_price: string | null;
  converted_price: number;
  converted_compare_at_price: number | null;
  is_on_sale: boolean;
  is_featured: boolean;
  is_new_arrival: boolean;
  is_best_seller: boolean;
  is_in_stock: boolean;
  total_stock: number;
  average_rating: number;
  review_count: number;
  colors: ProductColorSwatchDto[];
}

export interface ProductDetailDto extends ProductCardDto {
  description: string;
  description_en: string;
  description_km: string | null;
  images: ProductImageDto[];
  variants: ProductVariantDto[];
  available_sizes: string[];
  available_colors: ProductColorSwatchDto[];
  details: ProductDetailsRawDto;
  detail_tabs: ProductDetailTabDto[];
  reviews: FirebaseReviewDto[];
}

export interface SizeGuideRowDto {
  size: string;
  chest_cm: number;
  length_cm: number;
  shoulder_cm: number;
  sleeve_cm: number;
}

export interface SizeGuideTableDto {
  id: 'tees' | 'hoodies';
  title: string;
  columns: {
    size: string;
    chest: string;
    length: string;
    shoulder: string;
    sleeve: string;
  };
  rows: SizeGuideRowDto[];
}

export interface SizeGuideMeasureInstructionDto {
  key: 'chest' | 'length' | 'shoulder' | 'sleeve';
  label: string;
  description: string;
}

export interface SizeGuideDataDto {
  title: string;
  subtitle: string;
  fit_note_title: string;
  fit_note_body: string;
  tip: string;
  tables: SizeGuideTableDto[];
  how_to_measure_title: string;
  how_to_measure: SizeGuideMeasureInstructionDto[];
}

export interface PageSummaryDto {
  slug: InfoPageSlug;
  title: string;
  subtitle: string | null;
  endpoint: string;
}

export interface StoreBootstrapSettingsDto {
  store_name: string;
  store_tagline: string;
  store_tagline_km: string;
  store_email: string;
  store_phone: string;
  store_address: string;
  announcement_banner_en: string;
  announcement_banner_km: string;
  announcement_banner: string;
  exchange_rate: number;
  free_shipping_threshold: number;
  formatted_free_shipping_threshold: string;
  express_shipping_fee_khr: typeof EXPRESS_SHIPPING_FEE_KHR;
  express_shipping_province: typeof EXPRESS_SHIPPING_PROVINCE;
  province_shipping_fees: Record<string, number>;
  provinces: string[];
  bakong_mock: boolean;
  bakong_currency: Currency;
  qr_ttl_seconds: number;
}

export interface ShopCategoryFacetDto {
  id: number;
  name: string;
  slug: string;
  products_count: number;
}

export interface ShopColorFacetDto {
  color: string;
  color_code: string;
}

export interface ShopFacetsDto {
  all_products_count: number;
  categories: ShopCategoryFacetDto[];
  available_sizes: string[];
  available_colors: ShopColorFacetDto[];
  active_filter_count: number;
  currency: Currency;
  exchange_rate: number;
}

export interface SearchCategorySuggestionDto {
  name: string;
  slug: string;
}

export interface SearchProductSuggestionDto {
  id: number;
  name: string;
  slug: string;
  image_url: string;
  price: string;
  compare_at_price: string | null;
  price_cents: number;
  compare_at_price_cents: number | null;
  category: string | null;
  is_in_stock: boolean;
}

// --- Protected Back-Office Mirror DTOs ---

export interface FirestoreOrderMirrorDto extends FirestoreOrderDoc {
  status_label: string;
  status_color: OrderStatusColor;
  formatted_subtotal: string;
  formatted_discount: string;
  formatted_shipping: string;
  formatted_total: string;
  formatted_charged_total: string;
  equivalent_khr_amount: number;
  formatted_equivalent_khr: string;
  equivalent_usd_amount: number;
  formatted_equivalent_usd: string;
}

export interface FirestorePaymentMirrorDto extends FirestorePaymentDoc {
  status_label: string;
  formatted_amount: string;
  is_expired: boolean;
  time_remaining_seconds: number;
}

export interface FirestoreDiscountDto extends FirestoreDiscountDoc {
  formatted_value: string;
  formatted_min_spend: string;
  is_currently_valid: boolean;
  remaining_uses: number | null;
}

// ============================================================================
// 7. ENDPOINT REQUEST & RESPONSE CONTRACTS
// ============================================================================

// --- 7.1 Health & Docs ---

export interface HealthQueryParams {
  ping?: boolean | 0 | 1 | '0' | '1' | 'true' | 'false';
}

export interface HealthResponse {
  status: 'ok' | 'degraded';
  service: typeof GATEWAY_SERVICE_NAME;
  source: typeof RESPONSE_SOURCE;
  project_id: string;
  database_id: string;
  region: string;
  firestore_connected: boolean;
  cache_enabled: boolean;
  cache_entries: number;
  uptime_seconds: number;
  timestamp: IsoTimestampString;
}

// --- 7.2 Public Storefront Endpoints ---

export interface BootstrapResponse extends GatewayProvenance {
  locale: Locale;
  currency: Currency;
  settings: StoreBootstrapSettingsDto;
  categories: CategoryDto[];
  size_guide: SizeGuideDataDto;
  pages: PageSummaryDto[];
  authenticated: false;
  user: null;
  cart: null;
}

export interface HomeResponse extends GatewayProvenance {
  categories: CategoryDto[];
  featured_products: ProductCardDto[];
  new_arrivals: ProductCardDto[];
  best_sellers: ProductCardDto[];
}

export interface CategoriesListResponse extends GatewayProvenance {
  data: CategoryDto[];
  meta: CollectionCountMeta;
}

export interface CategorySlugParams {
  slug: string;
}

export interface CategoryProductsQueryParams extends GatewayContextQueryParams {
  in_stock?: boolean | 0 | 1 | '0' | '1' | 'true' | 'false';
  sort?: ProductSort;
  page?: number;
  per_page?: number;
}

export interface CategoryDetailResponse extends GatewayProvenance {
  data: CategoryDto;
  products: ProductCardDto[];
  meta: PaginationMeta;
}

export interface ProductsQueryParams extends GatewayContextQueryParams {
  q?: string;
  category?: string;
  /** Supports single size (`M`), comma-separated (`S,M`), or array (`size[]=S&size[]=M`) */
  size?: string | string[];
  color?: string;
  /** Interpreted in active X-Currency (`KHR` integer or `USD` float) */
  min_price?: number;
  /** Interpreted in active X-Currency (`KHR` integer or `USD` float) */
  max_price?: number;
  in_stock?: boolean | 0 | 1 | '0' | '1' | 'true' | 'false';
  featured?: boolean | 0 | 1 | '0' | '1' | 'true' | 'false';
  new_arrival?: boolean | 0 | 1 | '0' | '1' | 'true' | 'false';
  best_seller?: boolean | 0 | 1 | '0' | '1' | 'true' | 'false';
  sort?: ProductSort;
  page?: number;
  per_page?: number;
}

export interface ProductsResponse extends GatewayProvenance {
  data: ProductCardDto[];
  meta: PaginationMeta;
  facets: ShopFacetsDto;
}

export interface ProductSlugOrIdParams {
  slugOrId: string;
}

export interface ProductDetailResponse extends GatewayProvenance {
  product: ProductDetailDto;
  has_purchased: false;
  in_wishlist: false;
  related_products: ProductCardDto[];
}

export interface ProductReviewsQueryParams extends GatewayContextQueryParams {
  rating?: 1 | 2 | 3 | 4 | 5;
  verified_only?: boolean | 0 | 1 | '0' | '1' | 'true' | 'false';
  page?: number;
  per_page?: number;
}

export interface ProductReviewsSummaryDto {
  id: number;
  slug: string;
  name: string;
  average_rating: number;
  review_count: number;
}

export interface ProductReviewsResponse extends GatewayProvenance {
  product: ProductReviewsSummaryDto;
  data: FirebaseReviewDto[];
  meta: PaginationMeta;
}

export interface SearchSuggestQueryParams extends GatewayContextQueryParams {
  q?: string;
}

export interface SearchSuggestResponse extends GatewayProvenance {
  query: string;
  popular_searches: string[];
  categories: SearchCategorySuggestionDto[];
  products: SearchProductSuggestionDto[];
  total: number;
}

export interface PublicSettingsResponse extends GatewayProvenance {
  locale: Locale;
  currency: Currency;
  data: StoreBootstrapSettingsDto;
  raw: Partial<Record<PublicSettingKey, FirestoreSettingValue>>;
}

export interface ReviewsQueryParams extends GatewayContextQueryParams {
  product_id?: number;
  rating?: 1 | 2 | 3 | 4 | 5;
  verified_only?: boolean | 0 | 1 | '0' | '1' | 'true' | 'false';
  page?: number;
  per_page?: number;
}

export interface ReviewsListResponse extends GatewayProvenance {
  data: FirebaseReviewDto[];
  meta: PaginationMeta;
}

// --- 7.3 Protected Back-Office & Service Endpoints (Require X-API-Key) ---

export interface OrdersQueryParams extends GatewayContextQueryParams {
  status?: OrderStatus;
  order_currency?: Currency;
  province?: string;
  shipping_method?: ShippingMethod;
  q?: string;
  page?: number;
  per_page?: number;
}

export interface OrdersListResponse extends GatewayProvenance {
  data: FirestoreOrderMirrorDto[];
  meta: PaginationMeta;
}

export interface OrderNumberParams {
  number: string;
}

export interface OrderDetailResponse extends GatewayProvenance {
  data: FirestoreOrderMirrorDto;
  payments: FirestorePaymentMirrorDto[];
}

export interface PaymentsQueryParams extends GatewayContextQueryParams {
  status?: PaymentStatus;
  order_number?: string;
  order_id?: number;
  payment_currency?: Currency;
  page?: number;
  per_page?: number;
}

export interface PaymentsListResponse extends GatewayProvenance {
  data: FirestorePaymentMirrorDto[];
  meta: PaginationMeta;
}

export interface DiscountsQueryParams extends GatewayContextQueryParams {
  active_only?: boolean | 0 | 1 | '0' | '1' | 'true' | 'false';
  type?: DiscountType;
  page?: number;
  per_page?: number;
}

export interface DiscountsListResponse extends GatewayProvenance {
  data: FirestoreDiscountDto[];
  meta: PaginationMeta;
}

export interface ValidateDiscountQueryParams extends GatewayContextQueryParams {
  code: string;
  /** Base KHR subtotal integer (defaults to `0` if omitted) */
  subtotal_cents?: number;
  /** Base KHR shipping fee integer; if omitted, derived from `shipping_method` & `province` */
  shipping_fee_cents?: number;
  shipping_method?: ShippingMethod;
  province?: string;
}

export interface ValidateDiscountResponse extends GatewayProvenance {
  valid: boolean;
  reason: DiscountValidationReason | null;
  code: string;
  discount: FirestoreDiscountDto | null;
  calculated_discount_cents: number;
  formatted_calculated_discount: string;
  min_spend_cents: number;
  formatted_min_spend: string;
}

export interface CacheInvalidateRequest {
  scopes?: CacheScope[];
}

export interface CacheInvalidateResponse {
  source: typeof RESPONSE_SOURCE;
  invalidated_scopes: CacheScope[];
  cleared_entries: number;
  timestamp: IsoTimestampString;
}

// ============================================================================
// 8. TYPED ENDPOINT REGISTRY (OPENAPI & CLIENT SDK MATRIX)
// ============================================================================

export type GatewayAuthRequirement = 'public' | 'api_key';

export interface EndpointSpec<TParams, TQuery, TBody, TResponse> {
  method: 'GET' | 'POST';
  path: string;
  auth: GatewayAuthRequirement;
  successStatus: HttpStatusCode;
  paramsType?: TParams;
  queryType?: TQuery;
  bodyType?: TBody;
  responseType?: TResponse;
}

export interface FirebaseGatewayContractRegistry {
  health: EndpointSpec<undefined, HealthQueryParams, undefined, HealthResponse>;
  bootstrap: EndpointSpec<
    undefined,
    GatewayContextQueryParams,
    undefined,
    BootstrapResponse
  >;
  home: EndpointSpec<
    undefined,
    GatewayContextQueryParams,
    undefined,
    HomeResponse
  >;
  categories: EndpointSpec<
    undefined,
    GatewayContextQueryParams,
    undefined,
    CategoriesListResponse
  >;
  categoryDetail: EndpointSpec<
    CategorySlugParams,
    CategoryProductsQueryParams,
    undefined,
    CategoryDetailResponse
  >;
  products: EndpointSpec<
    undefined,
    ProductsQueryParams,
    undefined,
    ProductsResponse
  >;
  productDetail: EndpointSpec<
    ProductSlugOrIdParams,
    GatewayContextQueryParams,
    undefined,
    ProductDetailResponse
  >;
  productReviews: EndpointSpec<
    ProductSlugOrIdParams,
    ProductReviewsQueryParams,
    undefined,
    ProductReviewsResponse
  >;
  searchSuggest: EndpointSpec<
    undefined,
    SearchSuggestQueryParams,
    undefined,
    SearchSuggestResponse
  >;
  settings: EndpointSpec<
    undefined,
    GatewayContextQueryParams,
    undefined,
    PublicSettingsResponse
  >;
  reviews: EndpointSpec<
    undefined,
    ReviewsQueryParams,
    undefined,
    ReviewsListResponse
  >;
  orders: EndpointSpec<
    undefined,
    OrdersQueryParams,
    undefined,
    OrdersListResponse
  >;
  orderDetail: EndpointSpec<
    OrderNumberParams,
    GatewayContextQueryParams,
    undefined,
    OrderDetailResponse
  >;
  payments: EndpointSpec<
    undefined,
    PaymentsQueryParams,
    undefined,
    PaymentsListResponse
  >;
  discounts: EndpointSpec<
    undefined,
    DiscountsQueryParams,
    undefined,
    DiscountsListResponse
  >;
  validateDiscount: EndpointSpec<
    undefined,
    ValidateDiscountQueryParams,
    undefined,
    ValidateDiscountResponse
  >;
  invalidateCache: EndpointSpec<
    undefined,
    undefined,
    CacheInvalidateRequest,
    CacheInvalidateResponse
  >;
}
