# Product Requirements Document (PRD) — RESET Store Firebase Cloud Firestore Gateway API

- **Document Owner:** `@architect`
- **Service Folder:** `API/`
- **Target Port:** `4000` (`http://127.0.0.1:4000`)
- **Stack Blueprint:** Golden Path Blueprint B (**Node.js 22 + TypeScript + Fastify v5 + Zod + `@fastify/swagger` + `@fastify/swagger-ui` + `firebase-admin`**)
- **Firebase Target:** Project `reset-store-ecommerce` | Database `(default)` | Region `asia-southeast1`
- **Single Source of Truth Contract:** [`contracts/firebase-api.ts`](../contracts/firebase-api.ts)

---

## 1. Executive Summary & Mission

RESET Store's authoritative relational database and Bakong KHQR transactional backend live in `Website Project/` (Laravel 13 + SQLite + Filament v3 Admin), which mirrors non-PII catalog, settings, approved reviews, discounts, and sanitized order/payment statuses to Google Cloud Firestore (`Website Project/app/Services/FirebaseFirestoreService.php`).

The **`API/` Firebase Cloud Firestore Gateway** provides a dedicated, high-speed, stateless **TypeScript + Fastify v5** HTTP API that:
1. Reads mirrored data from Cloud Firestore via `firebase-admin` (Admin SDK) on port **`4000`**.
2. Emits **canonical JSON payloads** 100% compatible with `Website Project/contracts/api.ts` and `Mobile Project` Flutter DTOs (with `source: 'firebase'` provenance), enabling zero-mismatch deserialization across Web and Mobile.
3. Enforces **strict `X-API-Key` isolation** for server-only collections (`orders`, `payments`, `discounts`, and cache invalidation) matching the security posture of `Website Project/firestore.rules`.
4. Uses a **short-TTL in-memory cache with singleflight request coalescing**, `?fresh=1` bypass, and `POST /api/firebase/cache/invalidate` to keep Firestore read costs minimal and p95 latency under 10ms on cache hits.
5. Exposes a live **OpenAPI 3.1.0 specification** (`GET /openapi.json`) and **Swagger UI** (`GET /docs`).

---

## 2. Non-Negotiable Architectural & Domain Invariants

1. **Read-Only Cloud Firestore Gateway:** `API/` performs **zero** writes to Cloud Firestore. `Website Project/` (SQLite + Filament `/admin` + `DB::afterCommit`) remains the sole authoritative writer and ACID transaction engine for carts, stock reservations, checkout, and Bakong KHQR payments.
2. **Base KHR (`*_cents`) Monetary Standard:** All integer `*_cents` fields represent **base Cambodian Riel (KHR ៛)** integers (e.g., `200000` = `200,000 ៛`). USD display converts base KHR using live Firestore `settings/exchange_rate` (default `4100`), rounded to 2 decimal places (`$xx.xx`).
3. **Bilingual & Multi-Currency Context Resolution:**
   - Locale precedence: `X-Locale` header $\rightarrow$ `?lang=` query $\rightarrow$ `Accept-Language` header $\rightarrow$ `'en'`. Supported: `'en' | 'km'`.
   - Currency precedence: `X-Currency` header $\rightarrow$ `?currency=` query $\rightarrow$ `'KHR'`. Supported: `'KHR' | 'USD'`.
4. **Shipping Policy Parity:** Standard delivery = `0 ៛` across all 25 Cambodian provinces; Express delivery = `12,000 ៛` strictly for `Phnom Penh`.
5. **Strict Zero-PII Boundary:**
   - `API/` never stores or returns customer emails, phone numbers, street addresses, user IDs, passwords, API tokens, or Bakong KHQR secrets (`qr_string`, `md5`, `account_id`, `bakong_response`).
   - `reviews` emit `user_id: null` and `author_name` only.
   - Public storefront routes filter strictly to `is_active === true` (categories), `is_published === true` (products), `is_approved === true` (reviews), and `SETTINGS_PUBLIC_ALLOWLIST` (11 setting keys).
   - Defense-in-depth recursive sanitizer strips `FORBIDDEN_SENSITIVE_KEYS` from all responses.
6. **No Private Key Exposure:** `firebase-admin` initializes from `FIREBASE_CREDENTIALS_PATH` (defaulting to `../Website Project/storage/app/firebase/service-account.json`) or `FIREBASE_SERVICE_ACCOUNT_JSON` via environment configuration. Credentials are never logged, committed, or returned by any endpoint.

---

## 3. Endpoint Inventory & Functional Requirements

### 3.1 Operational & Interactive API Documentation

| Method | Path | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/health` | Public | Returns gateway status (`ok \| degraded`), `project_id`, `database_id`, `region`, `firestore_connected`, cache stats, and uptime. Supports `?ping=1` for a live Firestore connectivity check. |
| `GET` | `/openapi.json` | Public | Serves the auto-generated OpenAPI 3.1.0 JSON specification from Zod route schemas (`@fastify/swagger`). |
| `GET` | `/docs` | Public | Interactive Swagger UI 5.x API explorer (`@fastify/swagger-ui`). |

### 3.2 Public Storefront Read Endpoints (Non-PII)

All public storefront endpoints accept `X-Locale` / `?lang=en|km`, `X-Currency` / `?currency=KHR|USD`, and `?fresh=1` (cache bypass), and include `source: 'firebase'` and `cached: boolean` in the response payload.

| Method | Path | Query Parameters | Response Shape & Rules |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/firebase/bootstrap` | `lang`, `currency`, `fresh` | Canonical `BootstrapResponse` matching `Website Project/contracts/api.ts`: `locale`, `currency`, normalized `settings` (`StoreBootstrapSettingsDto`), active `categories`, bilingual `size_guide` (`tees` & `hoodies`), `pages` summaries, and stateless `authenticated: false`, `user: null`, `cart: null`. |
| `GET` | `/api/firebase/home` | `lang`, `currency`, `fresh` | Canonical `HomeResponse`: active `categories` with `products_count`, plus up to 8 each of `featured_products`, `new_arrivals`, and `best_sellers` (`ProductCardDto[]`, published only). |
| `GET` | `/api/firebase/categories` | `lang`, `currency`, `fresh` | `{ source: 'firebase', cached, data: CategoryDto[], meta: { total } }` for active categories sorted by `sort_order` with computed `products_count`. |
| `GET` | `/api/firebase/categories/:slug` | `in_stock`, `sort`, `page`, `per_page`, `lang`, `currency`, `fresh` | Returns active category (`data: CategoryDto`), paginated published products in that category (`products: ProductCardDto[]`), and `meta: PaginationMeta`. Returns `404` if missing or inactive. |
| `GET` | `/api/firebase/products` | `q`, `category`, `size` (single/CSV/array), `color`, `min_price`, `max_price`, `in_stock`, `featured`, `new_arrival`, `best_seller`, `sort`, `page`, `per_page`, `lang`, `currency`, `fresh` | Canonical `ProductsResponse`: `data: ProductCardDto[]`, `meta: PaginationMeta`, and `facets: ShopFacetsDto` (`all_products_count`, localized `categories`, weighted `available_sizes`, `available_colors`, `active_filter_count`, `currency`, `exchange_rate`). Multi-term search covers `name`, `name_km`, `tagline`, `tagline_km`, `description`, `sku_prefix`, category fields, and variant `color`/`sku`/`size`. |
| `GET` | `/api/firebase/products/:slugOrId` | `lang`, `currency`, `fresh` | Canonical `ProductDetailResponse`: `product: ProductDetailDto` (including 5 localized `detail_tabs`: `description`, `fabric`, `care`, `fit`, `shipping`, weighted `available_sizes`, `variants`, `images`, approved `reviews`), `has_purchased: false`, `in_wishlist: false`, and up to 4 `related_products`. Matches either `slug` or numeric `id`; returns `404` if missing or `is_published !== true`. |
| `GET` | `/api/firebase/products/:slugOrId/reviews` | `rating`, `verified_only`, `page`, `per_page`, `lang`, `currency`, `fresh` | Returns `{ source: 'firebase', cached, product: { id, slug, name, average_rating, review_count }, data: FirebaseReviewDto[], meta: PaginationMeta }` filtered strictly to `is_approved === true`, sorted newest first. |
| `GET` | `/api/firebase/search/suggest` | `q`, `lang`, `currency`, `fresh` | Canonical `SearchSuggestResponse`: when `q` is empty, returns `popular_searches` + top 4 categories; when populated, returns up to 3 matching categories, up to 6 matching published products (`SearchProductSuggestionDto[]` with formatted prices), and `total`. |
| `GET` | `/api/firebase/settings` | `lang`, `currency`, `fresh` | Reads only `SETTINGS_PUBLIC_ALLOWLIST` keys from Firestore `settings/{key}`, returning `{ source: 'firebase', cached, locale, currency, data: StoreBootstrapSettingsDto, raw }`. |
| `GET` | `/api/firebase/reviews` | `product_id`, `rating`, `verified_only`, `page`, `per_page`, `lang`, `currency`, `fresh` | Paginated storefront list of approved reviews (`is_approved === true`) across products, sorted newest first. |

### 3.3 Protected Back-Office & Service Endpoints (`X-API-Key` Required)

All protected routes require header `X-API-Key: <GATEWAY_API_KEY>`, verified via constant-time comparison (`crypto.timingSafeEqual`).
- Missing header $\rightarrow$ `401 UNAUTHORIZED`
- Invalid key $\rightarrow$ `403 FORBIDDEN`
- Unconfigured server `GATEWAY_API_KEY` $\rightarrow$ `503 SERVICE_UNAVAILABLE` (fail-closed)

| Method | Path | Query / Body Parameters | Response Shape & Rules |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/firebase/orders` | `status`, `order_currency`, `province`, `shipping_method`, `q`, `page`, `per_page`, `lang`, `currency`, `fresh` | Lists PII-sanitized `orders` mirror documents enriched with formatted monetary strings and status badge metadata (`data: FirestoreOrderMirrorDto[]`, `meta: PaginationMeta`). |
| `GET` | `/api/firebase/orders/:number` | `lang`, `currency`, `fresh` | Fetches single PII-sanitized `orders/{number}` mirror (`data: FirestoreOrderMirrorDto`) plus matching secret-redacted `payments` (`payments: FirestorePaymentMirrorDto[]`). Returns `404` if not found. |
| `GET` | `/api/firebase/payments` | `status`, `order_number`, `order_id`, `payment_currency`, `page`, `per_page`, `lang`, `currency`, `fresh` | Lists secret-redacted `payments` mirror documents (`data: FirestorePaymentMirrorDto[]`, `meta: PaginationMeta`) with computed `is_expired` and `time_remaining_seconds`. |
| `GET` | `/api/firebase/discounts` | `active_only`, `type`, `page`, `per_page`, `lang`, `currency`, `fresh` | Lists `discounts` collection rules (`data: FirestoreDiscountDto[]`, `meta: PaginationMeta`) with computed `is_currently_valid` and `remaining_uses`. |
| `GET` | `/api/firebase/discounts/validate` | `code` (required), `subtotal_cents`, `shipping_fee_cents`, `shipping_method`, `province`, `lang`, `currency`, `fresh` | Evaluates `is_active`, `starts_at`, `expires_at`, `max_uses`, and `min_spend_cents` against Firestore `discounts`, computing `calculated_discount_cents` using exact `Discount.php` rules (`percentage`, `fixed_amount`, `free_shipping`). Returns `200` with `{ valid, reason, discount, calculated_discount_cents, ... }` (or `422` if `code` is missing/empty). |
| `POST` | `/api/firebase/cache/invalidate` | Body: `{ scopes?: CacheScope[] }` | Purges selected cache scopes (`categories`, `products`, `settings`, `reviews`, `orders`, `payments`, `discounts`, `bootstrap`, `home`, or `all`). Returns `{ source: 'firebase', invalidated_scopes, cleared_entries, timestamp }`. |

---

## 4. Caching, Performance & Error Handling

### 4.1 Short-TTL Cache & Singleflight Coalescing
- **Public Catalog & Settings TTL:** `60` seconds default (`CACHE_TTL_PUBLIC_SECONDS=60`).
- **Protected Operational TTL (Orders, Payments, Discounts):** `15` seconds default (`CACHE_TTL_PROTECTED_SECONDS=15`).
- **Bounded Store:** Maximum `500` entries (`CACHE_MAX_ENTRIES=500`) with FIFO/LRU eviction to prevent unbounded memory growth.
- **Singleflight Coalescing:** Concurrent identical cache misses share a single in-flight Firestore promise so sudden traffic bursts never trigger stampeding Firestore collection reads.
- **Bypass & Invalidations:**
  - Any GET request with `?fresh=1` (or `?fresh=true`) skips cache lookup, queries Firestore directly, and updates the cache entry.
  - `Website Project` can invoke `POST /api/firebase/cache/invalidate` with `X-API-Key` after `DB::afterCommit` syncs or `php artisan app:firebase-sync`.

### 4.2 Standardized Error Envelope
All `4xx`/`5xx` errors return:
```json
{
  "success": false,
  "source": "firebase",
  "message": "Human-readable summary",
  "code": "NOT_FOUND",
  "errors": { "field": ["Validation detail"] }
}
```

---

## 5. Client Integration & Fallback Strategy

1. **`Website Project` (Laravel 13):**
   - Authoritative SQLite + Filament `/admin` + Bakong KHQR processor remains primary for checkout, cart, auth, and writes.
   - May optionally configure `FIREBASE_GATEWAY_URL=http://127.0.0.1:4000` and `FIREBASE_GATEWAY_API_KEY` to burst/offload catalog reads or verify synced Firestore state, plus fire non-blocking `POST /api/firebase/cache/invalidate` webhooks after `FirebaseFirestoreService` updates. Falls back silently to local SQLite if `:4000` is unavailable.
2. **`Mobile Project` (Flutter 3.35.1):**
   - `Mobile Project` continues routing cart, auth, checkout, Bakong KHQR, and account endpoints to `Website Project` (`127.0.0.1:8000` / `10.0.2.2:8000`).
   - Can optionally configure `FIREBASE_GATEWAY_URL` (`http://127.0.0.1:4000` / `http://10.0.2.2:4000`) for read-only catalog endpoints (`/api/firebase/bootstrap`, `/home`, `/products`, `/products/:slug`, `/search/suggest`) or use `:4000` as a resilient catalog fallback when `:8000` is offline, deserializing directly with existing Dart DTOs (`BootstrapResponse`, `HomeResponse`, `ProductsResponse`, `ProductDetailResponse`, `SearchSuggestResponse`).
