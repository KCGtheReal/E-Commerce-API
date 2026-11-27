# ADR-001: Standalone Firebase Cloud Firestore Gateway Using Node.js 22 + Fastify v5 + Zod (Blueprint B)

- **Status:** Accepted  
- **Date:** 2026-11-27  
- **Author:** `@architect`  
- **Related Documents:** [`specs/PRD.md`](../../specs/PRD.md), [`contracts/firebase-api.ts`](../../contracts/firebase-api.ts), [`docs/MEMORY.md`](../MEMORY.md), `Website Project/firestore.rules`, `Website Project/app/Services/FirebaseFirestoreService.php`, `Website Project/contracts/api.ts`

---

## 1. Context & Problem Statement

RESET Store mirrors 7 domain collections (`categories`, `products`, `discounts`, `settings`, `reviews`, `orders`, `payments`) from its authoritative SQLite backend (`Website Project`) into Google Cloud Firestore (`reset-store-ecommerce`, region `asia-southeast1`, database `(default)`).

However, exposing Cloud Firestore directly to clients has three limitations:
1. `Website Project/firestore.rules` strictly denies client SDK reads (`allow read, write: if false;`) on `orders`, `payments`, and `discounts` to prevent promo enumeration and order/payment ID scanning. Back-office tools, reporting workers, and internal services still need a clean, authenticated HTTP interface to read those Firestore mirrors.
2. Client-side Firestore queries cannot perform multi-term bilingual search (`name`, `name_km`, `tagline`, `sku_prefix`, variant `color`/`size`/`sku`), dynamic KHR/USD price range filtering, weighted size facet sorting, or localized `detail_tabs` / `BootstrapResponse` assembly without pushing complex logic and composite-index requirements onto every client.
3. Repeated uncached direct client snapshot reads increase Firestore read billing and cold-start latency.

We need a standalone, strongly typed HTTP gateway in `API/` (port `4000`) that reads from Cloud Firestore via `firebase-admin` and delivers canonical DTOs aligned 1:1 with `Website Project/contracts/api.ts` and `Mobile Project` Flutter DTOs.

---

## 2. Architectural Decisions

### Decision 1: Golden Path Blueprint B — Node.js 22 + TypeScript + Fastify v5 + Zod + `@fastify/swagger` + `firebase-admin`

- **Options Considered:**
  1. *Add Firestore read endpoints inside `Website Project` Laravel PHP:* Rejected; PHP on Windows lacks stable `ext-grpc` for official Firestore SDK streaming/caching, mixes primary SQLite concerns with cloud gateway caching, and adds load to `:8000`.
  2. *Express.js v4/v5 without schema-driven OpenAPI:* Rejected; lacks native Zod schema integration for automatic OpenAPI 3.1 generation and Fastify's high-throughput serialization pipeline.
  3. *Python FastAPI (Blueprint C):* Viable, but `Website Project/contracts/api.ts` is already written in TypeScript; staying in TypeScript (Blueprint B) enables direct compile-time type parity with `contracts/firebase-api.ts` and zero-drift schema validation.
  4. *Node.js 22 + TypeScript (strict) + Fastify v5 + `fastify-type-provider-zod` + `@fastify/swagger` + `@fastify/swagger-ui` + `firebase-admin` on port `4000`:* **Selected**.
- **Consequences:**
  - Single Zod definition per route drives runtime validation, TypeScript request/response inference, and live OpenAPI 3.1 (`/openapi.json`) + Swagger UI (`/docs`).
  - `firebase-admin` uses Google Service Account IAM directly via `FIREBASE_CREDENTIALS_PATH` (default `../Website Project/storage/app/firebase/service-account.json`) or `FIREBASE_SERVICE_ACCOUNT_JSON`.

### Decision 2: Read-Only Gateway + In-Memory Short-TTL Cache with Singleflight Coalescing

- **Options Considered:**
  1. *Push every search/filter/sort combination directly to Firestore `.where()` + `.orderBy()` queries:* Rejected; multi-term substring search (`q`), cross-field category/variant filtering, and dynamic KHR/USD price bounds require dozens of composite indexes and cannot natively support `LIKE '%term%'` semantics across nested `variants[]`.
  2. *Read-through short-TTL in-memory collection cache (`60s` public catalog/settings/reviews, `15s` protected orders/payments/discounts) with singleflight promise coalescing, `?fresh=1` bypass, and `POST /api/firebase/cache/invalidate`:* **Selected**.
- **Design & Consequences:**
  - Catalog collections (`categories`, `products`, `settings`, `reviews`) are compact and bounded; caching raw filtered snapshots (`is_published == true`, `is_approved == true`, `is_active == true`) for `60s` reduces Firestore reads by >95% and enables sub-5ms in-memory search, faceted filtering, pagination, and localized formatting.
  - `?fresh=1` bypasses cached reads for immediate freshness checks, and `Website Project` can call `POST /api/firebase/cache/invalidate` (`X-API-Key`) right after `app:firebase-sync` or `DB::afterCommit` writes.
  - Singleflight coalescing prevents cache-stampede Firestore billing spikes under concurrent requests.

### Decision 3: Strict `X-API-Key` Protection & Zero-PII Defense-in-Depth

- **Decision:**
  - Public storefront endpoints (`/health`, `/api/firebase/bootstrap`, `/home`, `/categories`, `/categories/:slug`, `/products`, `/products/:slugOrId`, `/products/:slugOrId/reviews`, `/search/suggest`, `/settings`, `/reviews`) require no API key and enforce `is_active === true` / `is_published === true` / `is_approved === true` + `SETTINGS_PUBLIC_ALLOWLIST`.
  - Protected endpoints (`/api/firebase/orders`, `/orders/:number`, `/payments`, `/discounts`, `/discounts/validate`, `/cache/invalidate`) strictly require header `X-API-Key` compared against `process.env.GATEWAY_API_KEY` using constant-time `crypto.timingSafeEqual`.
  - If `GATEWAY_API_KEY` is unset, protected endpoints **fail closed** with HTTP `503`.
  - Every serialized response runs through a recursive sensitive-key scrubber enforcing `FORBIDDEN_SENSITIVE_KEYS` (`password`, `token_hash`, `email`, `phone`, `street_address`, `qr_string`, `md5`, `account_id`, `bakong_response`, etc.), and `reviews` emit `user_id: null`.

### Decision 4: Canonical Response Parity + Client Fallback Strategy

- **Canonical Parity:** Storefront routes (`/bootstrap`, `/home`, `/products`, `/products/:slugOrId`, `/search/suggest`) emit exact field names and `*_cents` (base KHR integer) + `formatted_*` / `converted_*` shapes from `Website Project/contracts/api.ts` alongside `source: 'firebase'` and `cached: boolean`. Both `Mobile Project` Dart DTOs and `Website Project` PHP/Blade consumers can deserialize payloads seamlessly.
- **Fallback Strategy:**
  - `Website Project` (`:8000`) remains authoritative for all mutations (cart, auth, checkout, Bakong KHQR, Filament `/admin`).
  - If `API/` (`:4000`) is offline, misconfigured, or experiences a Firestore outage (`503`), `Mobile Project` and `Website Project` fall back transparently to `Website Project` SQLite endpoints (`/api/v1/*`).
  - Conversely, when `Mobile Project` is configured for edge/cloud catalog reads (or `:8000` is temporarily unreachable for catalog browsing), `Mobile Project` can read `/api/firebase/bootstrap`, `/home`, `/products`, `/products/:slugOrId`, and `/search/suggest` from `:4000` with zero DTO changes.

---

## 3. Verification & Compliance Gates

- `npx tsc --noEmit` passes with `0` errors and zero `any` types in `API/`.
- `GET /openapi.json` serves valid OpenAPI 3.1.0 and `GET /docs` renders interactive Swagger UI.
- Unit/integration tests verify Tri-Scenario (`clean`, `demo`, `stress` 500+ products), `?fresh=1` bypass, `POST /api/firebase/cache/invalidate`, `X-API-Key` `401`/`403`/`503` enforcement, `X-Locale=km` / `X-Currency=USD` formatting, `detail_tabs` generation, and absence of `FORBIDDEN_SENSITIVE_KEYS`.
- `npm audit` reports `0` high/critical vulnerabilities; zero service-account secrets in git or logs.
