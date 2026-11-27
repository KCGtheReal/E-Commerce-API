# RESET Store — Firebase Cloud Firestore Gateway API (`API/`)

Standalone **Node.js 22 + TypeScript + Fastify v5 + Zod + `firebase-admin`** microservice providing fast, typed HTTP REST endpoints backed by Cloud Firestore (**`reset-store-ecommerce`**, `asia-southeast1` / Singapore), shared across both **`../Website Project/`** (Laravel 13 + Filament v3 Admin) and **`../Mobile Project/`** (Flutter Web, Android & iOS).

---

## 1. Architecture Overview

- **`../Website Project/` (`/admin` + SQLite + `/api/v1/*`)** remains the authoritative write source (`lockForUpdate()` inventory reservation, checkout, Bakong KHQR payments) and pushes non-PII storefront data to Cloud Firestore via `DB::afterCommit` (`FirebaseSyncObserver`) and invalidates `API/` cache on writes.
- **`API/` (`http://127.0.0.1:4000`)** connects directly to Cloud Firestore via the official `firebase-admin` SDK (`../Website Project/storage/app/firebase/service-account.json`) and exposes Swagger UI (`/docs`), OpenAPI 3.1.0 (`/openapi.json`), public storefront read routes, and `X-API-Key`-protected back-office endpoints with bounded TTL caching and singleflight coalescing.
- **`../Website Project/` & `../Mobile Project/`** both read live catalog/settings/reviews from `http://127.0.0.1:4000/api/firebase/*` (`10.0.2.2:4000` on Android emulator) with automatic transparent fallback to Laravel / SQLite if `API/` is stopped.

---

## 2. Quick Start

```bash
cd "API"

# 1. Install dependencies & configure local env
npm install
cp .env.example .env

# 2. Verify TypeScript + build + tests
npm run typecheck
npm test
npm run build

# 3. Start Firebase Gateway API on http://127.0.0.1:4000
npm run start
# Or development watch mode:
npm run dev
```

Or launch **all three tiers** (`API/` on `:4000`, `Website Project/` on `:8000`, and `Mobile Project/` in Chrome) in one click on Windows with [`../start-all.bat`](../start-all.bat).

---

## 3. Endpoints Reference

Interactive docs: **`http://127.0.0.1:4000/docs`** | OpenAPI 3.1 JSON: **`http://127.0.0.1:4000/openapi.json`** | 1-click requests: [`api.http`](api.http)

### Operational & Docs (Public)
| Method | Path | Description |
| :--- | :--- | :--- |
| `GET` | `/health` | Service health (`?ping=1` checks live Cloud Firestore round-trip) |
| `GET` | `/openapi.json` | Machine-readable OpenAPI 3.1.0 specification |
| `GET` | `/docs` | Interactive Swagger UI |

### Public Storefront Reads (Non-PII, Supports `X-Locale`/`?lang=en\|km` & `X-Currency`/`?currency=KHR\|USD`)
| Method | Path | Description |
| :--- | :--- | :--- |
| `GET` | `/api/firebase/bootstrap` | Allowlisted store settings, active categories, localized size guide & page summaries |
| `GET` | `/api/firebase/home` | Categories, featured products, new arrivals & best sellers |
| `GET` | `/api/firebase/categories` | Active categories sorted by `sort_order` |
| `GET` | `/api/firebase/categories/:slug` | Single category & published products |
| `GET` | `/api/firebase/products` | Filterable catalog (`q`, `category`, `size`, `color`, `min_price`, `max_price`, `in_stock`, `sort`, `page`, `per_page`, `fresh`) |
| `GET` | `/api/firebase/products/:slugOrId` | Full product detail with 5 localized `detail_tabs`, variants, images, approved reviews & related items |
| `GET` | `/api/firebase/products/:slugOrId/reviews` | Approved reviews for a product |
| `GET` | `/api/firebase/search/suggest` | Autocomplete product/category suggestions |
| `GET` | `/api/firebase/settings` | Allowlisted storefront settings (`SETTINGS_PUBLIC_ALLOWLIST`) |
| `GET` | `/api/firebase/reviews` | Approved product reviews (author display name only; no email/phone/`user_id`) |

### Back-Office / Service Routes (`X-API-Key` Required)
| Method | Path | Description |
| :--- | :--- | :--- |
| `GET` | `/api/firebase/orders` | List PII-sanitized order mirrors |
| `GET` | `/api/firebase/orders/:number` | Single order mirror by `Order.number` |
| `GET` | `/api/firebase/payments` | Secret-redacted payment status mirrors |
| `GET` | `/api/firebase/discounts` | Synced discount rules |
| `GET` | `/api/firebase/discounts/validate` | Validate promo code against subtotal (`code`, `subtotal_cents`) |
| `POST` | `/api/firebase/cache/invalidate` | Clear gateway TTL cache globally or per collection |

---

## 4. Client Integration

- **Website Project (`../Website Project/`):** [`App\Services\FirebaseApiClient`](../Website%20Project/app/Services/FirebaseApiClient.php) & [`config/firebase_api.php`](../Website%20Project/config/firebase_api.php) delegate `/api/v1/bootstrap`, `/api/v1/home`, `/api/v1/products`, `/api/v1/products/{slug}`, `/api/v1/search/suggest`, and Blade `/search/suggest` to `http://127.0.0.1:4000` when `FIREBASE_API_ENABLED=true`, falling back to SQLite automatically if offline; `FirebaseSyncObserver` calls `POST /api/firebase/cache/invalidate` after Firestore writes.
- **Mobile Project (`../Mobile Project/`):** [`FirebaseGatewayClient`](../Mobile%20Project/lib/core/firebase/firebase_gateway_client.dart) & [`AppConfig`](../Mobile%20Project/lib/core/config/app_config.dart) query `http://127.0.0.1:4000` (or `http://10.0.2.2:4000` on Android emulator) via `ApiClient`, falling back cleanly to Laravel `/api/v1/*` if offline.

---

## 5. Verification, Seeds & Benchmarks

```bash
npm run typecheck      # tsc --noEmit (0 errors)
npm test               # Vitest suite (14/14 passed)
npm run openapi:export # Generates openapi.json (OpenAPI 3.1.0, 17 paths)
npm run seed:clean     # Deterministic 0-doc empty-state check
npm run seed:demo      # Realistic demo dataset check
npm run seed:stress    # 520 products, 1,040 variants, Khmer Unicode & XSS probes
npm run perf:bench     # Stress latency & singleflight burst benchmark
```
