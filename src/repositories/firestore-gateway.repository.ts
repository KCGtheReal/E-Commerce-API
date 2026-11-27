import {
  CAMBODIA_PROVINCES,
  DEFAULT_EXCHANGE_RATE_KHR,
  DEFAULT_FREE_SHIPPING_THRESHOLD_KHR,
  DEFAULT_PRODUCT_IMAGE_URL,
  EXPRESS_SHIPPING_FEE_KHR,
  EXPRESS_SHIPPING_PROVINCE,
  SETTINGS_PUBLIC_ALLOWLIST,
  type Currency,
  type DiscountType,
  type FirestoreCategoryDoc,
  type FirestoreDiscountDoc,
  type FirestoreOrderDoc,
  type FirestorePaymentDoc,
  type FirestoreProductDoc,
  type FirestoreProductImageDoc,
  type FirestoreProductVariantDoc,
  type FirestoreReviewDoc,
  type FirestoreSettingDoc,
  type FirestoreSettingValue,
  type OrderStatus,
  type PaymentStatus,
  type PublicSettingKey,
  type ShippingMethod,
  type StoreBootstrapSettingsDto,
} from '../../contracts/firebase-api.js';
import type { GatewayConfig } from '../config/env.js';
import type { SingleflightTtlCache } from '../cache/ttl-cache.js';
import type {
  FirestoreDataSource,
  RawFirestoreDocument,
} from '../data/firestore-datasource.js';
import { formatCents } from '../utils/currency.js';
import {
  asBoolean,
  asFloat,
  asInt,
  asNullableInt,
  asNullableString,
  asString,
  normalizeProductDetails,
  toIsoStringOrNow,
  toIsoStringOrNull,
} from '../utils/firestore-normalize.js';
import { scrubSensitiveKeys } from '../utils/sanitizer.js';

const ALLOWLIST_SET: ReadonlySet<string> = new Set(SETTINGS_PUBLIC_ALLOWLIST);

const VALID_ORDER_STATUSES: ReadonlySet<OrderStatus> = new Set([
  'pending_payment',
  'paid',
  'packed',
  'shipped',
  'delivered',
  'cancelled',
  'expired',
  'refunded',
]);

const VALID_PAYMENT_STATUSES: ReadonlySet<PaymentStatus> = new Set([
  'pending',
  'paid',
  'expired',
  'failed',
]);

const VALID_DISCOUNT_TYPES: ReadonlySet<DiscountType> = new Set([
  'percentage',
  'fixed_amount',
  'free_shipping',
]);

export interface NormalizedSettingsSnapshot {
  readonly docs: FirestoreSettingDoc[];
  readonly raw: Partial<Record<PublicSettingKey, FirestoreSettingValue>>;
  readonly exchangeRate: number;
  readonly freeShippingThreshold: number;
  buildBootstrapSettings(locale: 'en' | 'km', currency: Currency): StoreBootstrapSettingsDto;
}

export interface RepositoryFetchOptions {
  readonly fresh?: boolean;
}

export interface RepositoryResult<T> {
  readonly data: T;
  readonly cached: boolean;
}

export class FirestoreGatewayRepository {
  private readonly dataSource: FirestoreDataSource;
  private readonly cache: SingleflightTtlCache;
  private readonly config: GatewayConfig;

  constructor(
    dataSource: FirestoreDataSource,
    cache: SingleflightTtlCache,
    config: GatewayConfig,
  ) {
    this.dataSource = dataSource;
    this.cache = cache;
    this.config = config;
  }

  public getDataSource(): FirestoreDataSource {
    return this.dataSource;
  }

  public getCache(): SingleflightTtlCache {
    return this.cache;
  }

  public async getActiveCategories(
    options: RepositoryFetchOptions = {},
  ): Promise<RepositoryResult<FirestoreCategoryDoc[]>> {
    const result = await this.cache.getOrFetch(
      'col:categories:active',
      'categories',
      this.config.cacheTtlPublicSeconds,
      async () => {
        const docs = await this.dataSource.getCollection('categories');
        return docs
          .map((doc) => this.mapCategory(doc))
          .filter((cat) => cat.is_active)
          .sort((a, b) => a.sort_order - b.sort_order || a.id - b.id);
      },
      options,
    );

    return { data: result.value, cached: result.cached };
  }

  public async getPublishedProducts(
    options: RepositoryFetchOptions = {},
  ): Promise<RepositoryResult<FirestoreProductDoc[]>> {
    const result = await this.cache.getOrFetch(
      'col:products:published',
      'products',
      this.config.cacheTtlPublicSeconds,
      async () => {
        const docs = await this.dataSource.getCollection('products');
        return docs
          .map((doc) => this.mapProduct(doc))
          .filter((product) => product.is_published)
          .sort((a, b) => a.id - b.id);
      },
      options,
    );

    return { data: result.value, cached: result.cached };
  }

  public async getApprovedReviews(
    options: RepositoryFetchOptions = {},
  ): Promise<RepositoryResult<FirestoreReviewDoc[]>> {
    const result = await this.cache.getOrFetch(
      'col:reviews:approved',
      'reviews',
      this.config.cacheTtlPublicSeconds,
      async () => {
        const docs = await this.dataSource.getCollection('reviews');
        return docs
          .map((doc) => this.mapReview(doc))
          .filter((review) => review.is_approved)
          .sort((a, b) => {
            const diff = Date.parse(b.created_at) - Date.parse(a.created_at);
            return diff !== 0 ? diff : b.id - a.id;
          });
      },
      options,
    );

    return { data: result.value, cached: result.cached };
  }

  public async getPublicSettings(
    options: RepositoryFetchOptions = {},
  ): Promise<RepositoryResult<NormalizedSettingsSnapshot>> {
    const result = await this.cache.getOrFetch(
      'col:settings:public',
      'settings',
      this.config.cacheTtlPublicSeconds,
      async () => {
        const docs = await this.dataSource.getCollection('settings');
        return this.buildSettingsSnapshot(docs);
      },
      options,
    );

    return { data: result.value, cached: result.cached };
  }

  public async getOrders(
    options: RepositoryFetchOptions = {},
  ): Promise<RepositoryResult<FirestoreOrderDoc[]>> {
    const result = await this.cache.getOrFetch(
      'col:orders:all',
      'orders',
      this.config.cacheTtlProtectedSeconds,
      async () => {
        const docs = await this.dataSource.getCollection('orders');
        return docs
          .map((doc) => this.mapOrder(doc))
          .sort((a, b) => {
            const diff = Date.parse(b.updated_at) - Date.parse(a.updated_at);
            return diff !== 0 ? diff : b.id - a.id;
          });
      },
      options,
    );

    return { data: result.value, cached: result.cached };
  }

  public async getOrderByNumber(
    orderNumber: string,
    options: RepositoryFetchOptions = {},
  ): Promise<RepositoryResult<FirestoreOrderDoc | null>> {
    const cleanNumber = orderNumber.trim();
    const ordersResult = await this.getOrders(options);
    const match = ordersResult.data.find((order) => order.number === cleanNumber) ?? null;

    if (match || !options.fresh) {
      return { data: match, cached: ordersResult.cached };
    }

    const direct = await this.dataSource.getDocumentById('orders', cleanNumber);
    return {
      data: direct ? this.mapOrder(direct) : null,
      cached: false,
    };
  }

  public async getPayments(
    options: RepositoryFetchOptions = {},
  ): Promise<RepositoryResult<FirestorePaymentDoc[]>> {
    const result = await this.cache.getOrFetch(
      'col:payments:all',
      'payments',
      this.config.cacheTtlProtectedSeconds,
      async () => {
        const docs = await this.dataSource.getCollection('payments');
        return docs
          .map((doc) => this.mapPayment(doc))
          .sort((a, b) => {
            const diff = Date.parse(b.updated_at) - Date.parse(a.updated_at);
            return diff !== 0 ? diff : b.id - a.id;
          });
      },
      options,
    );

    return { data: result.value, cached: result.cached };
  }

  public async getDiscounts(
    options: RepositoryFetchOptions = {},
  ): Promise<RepositoryResult<FirestoreDiscountDoc[]>> {
    const result = await this.cache.getOrFetch(
      'col:discounts:all',
      'discounts',
      this.config.cacheTtlProtectedSeconds,
      async () => {
        const docs = await this.dataSource.getCollection('discounts');
        return docs.map((doc) => this.mapDiscount(doc)).sort((a, b) => a.id - b.id);
      },
      options,
    );

    return { data: result.value, cached: result.cached };
  }

  private mapCategory(raw: RawFirestoreDocument): FirestoreCategoryDoc {
    const safe = scrubSensitiveKeys(raw);
    return {
      id: asInt(safe['id'], 0),
      name: asString(safe['name'], ''),
      name_km: asNullableString(safe['name_km']),
      slug: asString(safe['slug'], ''),
      description: asNullableString(safe['description']),
      description_km: asNullableString(safe['description_km']),
      image_url: asNullableString(safe['image_url']),
      is_active: asBoolean(safe['is_active'], false),
      sort_order: asInt(safe['sort_order'], 0),
      updated_at: toIsoStringOrNow(safe['updated_at']),
    };
  }

  private mapProduct(raw: RawFirestoreDocument): FirestoreProductDoc {
    const safe = scrubSensitiveKeys(raw);
    const rawImages = Array.isArray(safe['images']) ? safe['images'] : [];
    const rawVariants = Array.isArray(safe['variants']) ? safe['variants'] : [];

    const images: FirestoreProductImageDoc[] = rawImages
      .filter((item): item is RawFirestoreDocument => typeof item === 'object' && item !== null)
      .map((img, idx) => ({
        id: asInt(img['id'], idx + 1),
        image_url: asString(img['image_url'], DEFAULT_PRODUCT_IMAGE_URL),
        alt_text: asNullableString(img['alt_text']),
        is_primary: asBoolean(img['is_primary'], false),
        sort_order: asInt(img['sort_order'], idx),
      }))
      .sort((a, b) => a.sort_order - b.sort_order || a.id - b.id);

    const variants: FirestoreProductVariantDoc[] = rawVariants
      .filter((item): item is RawFirestoreDocument => typeof item === 'object' && item !== null)
      .map((v, idx) => {
        const stockQuantity = asInt(v['stock_quantity'], 0);
        const reservedQuantity = asInt(v['reserved_quantity'], 0);
        const computedAvailable = Math.max(0, stockQuantity - reservedQuantity);
        const availableStock =
          v['stock_quantity'] !== undefined
            ? computedAvailable
            : Math.max(0, asInt(v['available_stock'], 0));

        return {
          id: asInt(v['id'], idx + 1),
          sku: asString(v['sku'], ''),
          size: asString(v['size'], ''),
          color: asString(v['color'], ''),
          color_code: asString(v['color_code'], '#111111') || '#111111',
          price_cents: asInt(v['price_cents'], asInt(safe['base_price_cents'], 0)),
          stock_quantity: stockQuantity,
          reserved_quantity: reservedQuantity,
          available_stock: availableStock,
        };
      });

    const totalStock =
      variants.length > 0
        ? variants.reduce((sum, v) => sum + v.available_stock, 0)
        : Math.max(0, asInt(safe['total_stock'], 0));

    const reviewCount = Math.max(0, asInt(safe['review_count'], 0));
    const averageRating =
      reviewCount > 0
        ? Math.round(asFloat(safe['average_rating'], 5.0) * 10) / 10
        : 5.0;

    const normalizedDetails = normalizeProductDetails(safe['details']);
    const detailsField: FirestoreProductDoc['details'] =
      normalizedDetails.fabric === null &&
      normalizedDetails.care === null &&
      normalizedDetails.fit === null &&
      normalizedDetails.shipping === null
        ? []
        : normalizedDetails;

    return {
      id: asInt(safe['id'], 0),
      category_id: asInt(safe['category_id'], 0),
      category_slug: asNullableString(safe['category_slug']),
      name: asString(safe['name'], ''),
      name_km: asNullableString(safe['name_km']),
      slug: asString(safe['slug'], ''),
      sku_prefix: asString(safe['sku_prefix'], ''),
      tagline: asNullableString(safe['tagline']),
      tagline_km: asNullableString(safe['tagline_km']),
      description: asString(safe['description'], ''),
      description_km: asNullableString(safe['description_km']),
      details: detailsField,
      base_price_cents: asInt(safe['base_price_cents'], 0),
      compare_at_price_cents: asNullableInt(safe['compare_at_price_cents']),
      is_featured: asBoolean(safe['is_featured'], false),
      is_new_arrival: asBoolean(safe['is_new_arrival'], false),
      is_best_seller: asBoolean(safe['is_best_seller'], false),
      is_published: asBoolean(safe['is_published'], false),
      total_stock: totalStock,
      is_in_stock: totalStock > 0,
      average_rating: averageRating,
      review_count: reviewCount,
      images,
      variants,
      updated_at: toIsoStringOrNow(safe['updated_at']),
    };
  }

  private mapReview(raw: RawFirestoreDocument): FirestoreReviewDoc {
    const safe = scrubSensitiveKeys(raw);
    const clampedRating = Math.min(5, Math.max(1, asInt(safe['rating'], 5))) as
      | 1
      | 2
      | 3
      | 4
      | 5;

    return {
      id: asInt(safe['id'], 0),
      product_id: asInt(safe['product_id'], 0),
      author_name: asString(safe['author_name'], 'RESET Customer') || 'RESET Customer',
      rating: clampedRating,
      title: asNullableString(safe['title']),
      body: asString(safe['body'], ''),
      is_verified_purchase: asBoolean(safe['is_verified_purchase'], false),
      is_approved: asBoolean(safe['is_approved'], false),
      created_at: toIsoStringOrNow(safe['created_at']),
      updated_at: toIsoStringOrNow(safe['updated_at']),
    };
  }

  private mapOrder(raw: RawFirestoreDocument): FirestoreOrderDoc {
    const safe = scrubSensitiveKeys(raw);
    const rawStatus = asString(safe['status'], 'pending_payment') as OrderStatus;
    const status: OrderStatus = VALID_ORDER_STATUSES.has(rawStatus)
      ? rawStatus
      : 'pending_payment';
    const rawCurrency = asString(safe['currency'], 'KHR').trim().toUpperCase();
    const currency: Currency = rawCurrency === 'USD' ? 'USD' : 'KHR';
    const rawMethod = asString(safe['shipping_method'], 'standard').trim().toLowerCase();
    const shippingMethod: ShippingMethod = rawMethod === 'express' ? 'express' : 'standard';

    return {
      id: asInt(safe['id'], 0),
      number: asString(safe['number'], ''),
      status,
      currency,
      exchange_rate: Math.max(1, asInt(safe['exchange_rate'], DEFAULT_EXCHANGE_RATE_KHR)),
      subtotal_cents: asInt(safe['subtotal_cents'], 0),
      discount_cents: asInt(safe['discount_cents'], 0),
      discount_code: asNullableString(safe['discount_code']),
      shipping_fee_cents: asInt(safe['shipping_fee_cents'], 0),
      shipping_method: shippingMethod,
      total_cents: asInt(safe['total_cents'], 0),
      total_charged_currency_amount: asFloat(safe['total_charged_currency_amount'], 0),
      province: asNullableString(safe['province']),
      items_count: asInt(safe['items_count'], 0),
      shipping_carrier: asNullableString(safe['shipping_carrier']),
      tracking_number: asNullableString(safe['tracking_number']),
      paid_at: toIsoStringOrNull(safe['paid_at']),
      shipped_at: toIsoStringOrNull(safe['shipped_at']),
      delivered_at: toIsoStringOrNull(safe['delivered_at']),
      cancelled_at: toIsoStringOrNull(safe['cancelled_at']),
      updated_at: toIsoStringOrNow(safe['updated_at']),
    };
  }

  private mapPayment(raw: RawFirestoreDocument): FirestorePaymentDoc {
    const safe = scrubSensitiveKeys(raw);
    const rawStatus = asString(safe['status'], 'pending') as PaymentStatus;
    const status: PaymentStatus = VALID_PAYMENT_STATUSES.has(rawStatus) ? rawStatus : 'pending';
    const rawCurrency = asString(safe['currency'], 'KHR').trim().toUpperCase();
    const currency: Currency = rawCurrency === 'USD' ? 'USD' : 'KHR';

    return {
      id: asInt(safe['id'], 0),
      order_id: asInt(safe['order_id'], 0),
      order_number: asNullableString(safe['order_number']),
      provider: 'bakong_khqr',
      currency,
      amount: asFloat(safe['amount'], 0),
      status,
      expires_at: toIsoStringOrNull(safe['expires_at']),
      paid_at: toIsoStringOrNull(safe['paid_at']),
      updated_at: toIsoStringOrNow(safe['updated_at']),
    };
  }

  private mapDiscount(raw: RawFirestoreDocument): FirestoreDiscountDoc {
    const safe = scrubSensitiveKeys(raw);
    const rawType = asString(safe['type'], 'percentage') as DiscountType;
    const type: DiscountType = VALID_DISCOUNT_TYPES.has(rawType) ? rawType : 'percentage';

    return {
      id: asInt(safe['id'], 0),
      code: asString(safe['code'], '').trim().toUpperCase(),
      type,
      value: asInt(safe['value'], 0),
      min_spend_cents: Math.max(0, asInt(safe['min_spend_cents'], 0)),
      max_uses: asNullableInt(safe['max_uses']),
      used_count: Math.max(0, asInt(safe['used_count'], 0)),
      starts_at: toIsoStringOrNull(safe['starts_at']),
      expires_at: toIsoStringOrNull(safe['expires_at']),
      is_active: asBoolean(safe['is_active'], false),
      updated_at: toIsoStringOrNow(safe['updated_at']),
    };
  }

  private buildSettingsSnapshot(rawDocs: RawFirestoreDocument[]): NormalizedSettingsSnapshot {
    const docs: FirestoreSettingDoc[] = [];
    const rawMap: Partial<Record<PublicSettingKey, FirestoreSettingValue>> = {};

    for (const doc of rawDocs) {
      const safe = scrubSensitiveKeys(doc);
      const key = asString(safe['key'], '').trim();
      if (!ALLOWLIST_SET.has(key)) {
        continue;
      }

      const publicKey = key as PublicSettingKey;
      const decodedValue = this.normalizeSettingValue(publicKey, safe['value']);
      rawMap[publicKey] = decodedValue;
      docs.push({
        key: publicKey,
        group: asString(safe['group'], 'general'),
        value: decodedValue,
        updated_at: toIsoStringOrNow(safe['updated_at']),
      });
    }

    const exchangeRateRaw = rawMap['exchange_rate'];
    const exchangeRate =
      typeof exchangeRateRaw === 'number' && exchangeRateRaw > 0
        ? Math.trunc(exchangeRateRaw)
        : DEFAULT_EXCHANGE_RATE_KHR;

    const thresholdRaw = rawMap['free_shipping_threshold'];
    const freeShippingThreshold =
      typeof thresholdRaw === 'number' && thresholdRaw >= 0
        ? Math.trunc(thresholdRaw)
        : DEFAULT_FREE_SHIPPING_THRESHOLD_KHR;

    const provinceFees = this.resolveProvinceShippingFees(rawMap['province_shipping_fees']);
    const provinces = Object.keys(provinceFees);

    const storeName = asString(rawMap['store_name'], 'RESET Store') || 'RESET Store';
    const storeTagline = asString(rawMap['store_tagline'], 'Start fresh.') || 'Start fresh.';
    const storeTaglineKm =
      asString(rawMap['store_tagline_km'], 'ចាប់ផ្តើមថ្មី។') || 'ចាប់ផ្តើមថ្មី។';
    const storeEmail =
      asString(rawMap['store_email'], 'support@reset.store') || 'support@reset.store';
    const storePhone =
      asString(rawMap['store_phone'], '+855 23 999 123') || '+855 23 999 123';
    const storeAddress =
      asString(rawMap['store_address'], 'Street 240, Daun Penh, Phnom Penh, Cambodia') ||
      'Street 240, Daun Penh, Phnom Penh, Cambodia';
    const bannerEn =
      asString(
        rawMap['announcement_banner_en'],
        'Free delivery on orders over 200,000 ៛ | Instant QR checkout with Bakong KHQR',
      ) || 'Free delivery on orders over 200,000 ៛ | Instant QR checkout with Bakong KHQR';
    const bannerKm =
      asString(
        rawMap['announcement_banner_km'],
        'ដឹកជញ្ជូនឥតគិតថ្លៃសម្រាប់ការបញ្ជាទិញចាប់ពី 200,000 ៛ ឡើងទៅ | ទូទាត់រហ័សជាមួយបាគង KHQR',
      ) ||
      'ដឹកជញ្ជូនឥតគិតថ្លៃសម្រាប់ការបញ្ជាទិញចាប់ពី 200,000 ៛ ឡើងទៅ | ទូទាត់រហ័សជាមួយបាគង KHQR';

    const config = this.config;

    return {
      docs,
      raw: rawMap,
      exchangeRate,
      freeShippingThreshold,
      buildBootstrapSettings(locale, currency): StoreBootstrapSettingsDto {
        return {
          store_name: storeName,
          store_tagline: storeTagline,
          store_tagline_km: storeTaglineKm,
          store_email: storeEmail,
          store_phone: storePhone,
          store_address: storeAddress,
          announcement_banner_en: bannerEn,
          announcement_banner_km: bannerKm,
          announcement_banner: locale === 'km' ? bannerKm : bannerEn,
          exchange_rate: exchangeRate,
          free_shipping_threshold: freeShippingThreshold,
          formatted_free_shipping_threshold: formatCents(
            freeShippingThreshold,
            currency,
            exchangeRate,
          ),
          express_shipping_fee_khr: EXPRESS_SHIPPING_FEE_KHR,
          express_shipping_province: EXPRESS_SHIPPING_PROVINCE,
          province_shipping_fees: provinceFees,
          provinces,
          bakong_mock: config.bakongMock,
          bakong_currency: config.bakongCurrency,
          qr_ttl_seconds: config.qrTtlSeconds,
        };
      },
    };
  }

  private normalizeSettingValue(
    key: PublicSettingKey,
    value: unknown,
  ): FirestoreSettingValue {
    if (key === 'province_shipping_fees') {
      return this.resolveProvinceShippingFees(value);
    }
    if (key === 'exchange_rate' || key === 'free_shipping_threshold') {
      return asInt(
        value,
        key === 'exchange_rate'
          ? DEFAULT_EXCHANGE_RATE_KHR
          : DEFAULT_FREE_SHIPPING_THRESHOLD_KHR,
      );
    }
    if (typeof value === 'boolean' || typeof value === 'number') {
      return value;
    }
    if (typeof value === 'string') {
      return value;
    }
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      const numericMap: Record<string, number> = {};
      for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
        numericMap[k] = asInt(v, 0);
      }
      return numericMap;
    }
    return '';
  }

  private resolveProvinceShippingFees(raw: unknown): Record<string, number> {
    let parsed: unknown = raw;
    if (typeof raw === 'string') {
      try {
        parsed = JSON.parse(raw);
      } catch {
        parsed = null;
      }
    }

    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      const entries = Object.entries(parsed as Record<string, unknown>);
      if (entries.length > 0) {
        const result: Record<string, number> = {};
        for (const [province, fee] of entries) {
          result[province] = asInt(fee, 0);
        }
        return result;
      }
    }

    const fallback: Record<string, number> = {};
    for (const province of CAMBODIA_PROVINCES) {
      fallback[province] = 0;
    }
    return fallback;
  }
}
