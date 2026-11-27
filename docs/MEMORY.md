# Project Memory Bank — RESET Store Firebase Cloud Firestore Gateway (`API/`)

**Last Updated:** 2026-11-27  
**Owner:** `@architect`  
**Phase Status:** Phase 2 (Blueprint B & Contract-First Architecture) Complete — Ready for Phase 4 Parallel Implementation

---

## 1. Active Context & Workspace Topology

RESET Store operates across three cleanly separated sibling folders under `E-Commerce Project/`:

1. **`Website Project/` — Authoritative Laravel 13 Backend + Blade Storefront + Filament v3 Admin (`/admin`)**
   - Runs on `http://127.0.0.1:8000`.
   - Owns the authoritative transactional SQLite database (`Website Project/database/database.sqlite`), carts, user accounts/tokens (`api_tokens`), stock reservations (`lockForUpdate()`), checkout, and Bakong KHQR payments.
   - Mirrors non-PII domain snapshots to Cloud Firestore via `App\Services\FirebaseFirestoreService` (`DB::afterCommit` hooks + `php artisan app:firebase-sync`).
2. **`Mobile Project/` — Pure Flutter Client (Android, iOS, Web)**
   - Consumes `Website Project` (`/api/v1/*` on `:8000`) for stateful transactions (cart, auth, checkout, KHQR, account) and supports Cloud Firestore / `API/` gateway catalog reads.
3. **`API/` — Standalone Firebase Cloud Firestore Gateway API (Read-Only Cloud Mirror Service)**
   - Runs on **`http://127.0.0.1:4000`** (Android emulator: `http://10.0.2.2:4000`).
   - Reads directly from Cloud Firestore (`reset-store-ecommerce`, `(default)`, `asia-southeast1`) via `firebase-admin`.
   - Exposes public non-PII storefront endpoints (`/api/firebase/*`), `X-API-Key`-protected operational/service endpoints (`/orders`, `/payments`, `/discounts`, `/cache/invalidate`), OpenAPI 3.1.0 (`/openapi.json`), and Swagger UI (`/docs`).

### Non-Negotiable Architectural Boundaries
1. **Read-Only Firestore Gateway:** `API/` NEVER performs writes to Cloud Firestore and NEVER connects directly to `Website Project/database/database.sqlite`.
2. **Zero-PII & Secret Redaction:** Public endpoints filter strictly to `is_active === true` (categories), `is_published === true` (products), `is_approved === true` (reviews with `user_id: null`), and `SETTINGS_PUBLIC_ALLOWLIST` (11 keys). `FORBIDDEN_SENSITIVE_KEYS` are scrubbed recursively on every serialized response.
3. **Protected Collections (`X-API-Key`):** `orders`, `payments`, and `discounts` are client-denied in `Website Project/firestore.rules` and are ONLY accessible in `API/` with a valid `X-API-Key` header verified via `crypto.timingSafeEqual` (failing closed if `GATEWAY_API_KEY` is missing).
4. **Private Key Safety:** Credentials load via `FIREBASE_CREDENTIALS_PATH` (default: `../Website Project/storage/app/firebase/service-account.json`) or `FIREBASE_SERVICE_ACCOUNT_JSON`. Never inspect, copy, log, or commit private key fields.
5. **No `git push`:** Never execute remote git push commands unless explicitly directed by the Executive Stakeholder.

---

## 2. Selected Golden Path Stack (Blueprint B)

Per `docs/STACK_BLUEPRINTS.md`, `API/` adopts **Golden Path Blueprint B (High-Speed Typed API)**:

- **Runtime:** Node.js `22` (ESM / TypeScript strict mode, `noUncheckedIndexedAccess`, zero `any`)
- **HTTP Framework:** Fastify `v5` (`fastify`) + `@fastify/cors` + `@fastify/helmet` + `@fastify/rate-limit`
- **Validation & OpenAPI:** `zod` + `fastify-type-provider-zod` + `@fastify/swagger` (OpenAPI 3.1.0 at `/openapi.json`) + `@fastify/swagger-ui` (`/docs`)
- **Firestore SDK:** `firebase-admin` (`firestore` client initialized once as a singleton)
- **Caching:** Bounded in-memory TTL cache + singleflight promise coalescing (`?fresh=1` bypass + `POST /api/firebase/cache/invalidate`)
- **Testing & Seed/Fixture Strategy:** `vitest` + Fastify `.inject()` against deterministic `clean` (0 docs), `demo` (realistic catalog/orders/discounts), and `stress` (500+ products + adversarial Unicode/XSS/long-string payloads) in-memory Firestore repository doubles + live Firestore integration test option.

---

## 3. Core Domain & Serialization Conventions

| Convention | Rule & Exact Parity Detail |
| :--- | :--- |
| **Base KHR Unit (`*_cents`)** | Every `*_cents` integer field holds **base Cambodian Riel (KHR ៛)** (e.g. `200000` = `200,000 ៛`). |
| **Currency Formatting (`X-Currency` / `?currency=`)** | `KHR` formats `200,000 ៛`; `USD` divides by `settings.exchange_rate` (default `4100`) and formats `$48.78` (`converted_*` rounded to 2 decimals). |
| **Locale Resolution (`X-Locale` / `?lang=` / `Accept-Language`)** | Resolves `'en' \| 'km'`, populating localized `name`, `tagline`, `description`, `announcement_banner`, `size_guide`, `pages`, and the 5 `detail_tabs` (`description`, `fabric`, `care`, `fit`, `shipping`). |
| **Shipping Rule Parity** | `standard` = `0 ៛` across all 25 Cambodian provinces; `express` = `12,000 ៛` strictly when `province === 'Phnom Penh'`. |
| **DTO Compatibility** | `/api/firebase/bootstrap`, `/home`, `/products`, `/products/:slugOrId`, and `/search/suggest` emit canonical structures matching `Website Project/contracts/api.ts` plus `source: 'firebase'` and `cached: boolean`. |
| **Firestore `details` Edge Case** | `FirebaseFirestoreService.php` writes `details: []` when empty or `details: { fabric, care, fit, shipping }` when populated. Gateway normalizes both into `ProductDetailsRawDto` (`null` for missing fields) and always generates 5 localized `detail_tabs`. |
| **Product Image Fallback** | If `images` is empty, `primary_image_url` falls back to `DEFAULT_PRODUCT_IMAGE_URL` matching `App\Models\Product::getPrimaryImageUrlAttribute()`. |

---

## 4. Key Architecture Artifacts

- **Product & Endpoint PRD:** [`specs/PRD.md`](../specs/PRD.md)
- **Single Source of Truth Contract:** [`contracts/firebase-api.ts`](../contracts/firebase-api.ts)
- **ADR-001 (Fastify v5 Gateway & Caching):** [`docs/adr/001-firebase-gateway-fastify.md`](./adr/001-firebase-gateway-fastify.md)
- **Living Sprint Task Board:** [`.agents/TASK_BOARD.md`](../.agents/TASK_BOARD.md)
- **Sibling References:**
  - `Website Project/app/Services/FirebaseFirestoreService.php`
  - `Website Project/contracts/api.ts`
  - `Website Project/firestore.rules`
  - `Website Project/config/firebase.php`
