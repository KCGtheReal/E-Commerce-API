# Living Task Board — `API/` Firebase Cloud Firestore Gateway

- **Sprint Goal:** Deliver a production-ready, read-only Firebase Cloud Firestore Gateway API (`API/`, port `4000`) aligned 1:1 with `Website Project` Firestore documents (`FirebaseFirestoreService.php`) and canonical storefront DTOs (`Website Project/contracts/api.ts` + `Mobile Project` Dart models).
- **Selected Blueprint:** **Blueprint B** — Node.js 22 + TypeScript (strict) + Fastify v5 + Zod (`fastify-type-provider-zod`) + `@fastify/swagger` + `@fastify/swagger-ui` + `firebase-admin`
- **Firebase Target:** `reset-store-ecommerce` (`asia-southeast1`, database `(default)`)
- **Credentials Reference:** `../Website Project/storage/app/firebase/service-account.json` (never committed or logged)

---

## Phase Gates & Milestones

### Phase 1 & Phase 2 — Product & System Architecture (`@architect`)
- [x] Inspect `Website Project/app/Services/FirebaseFirestoreService.php`, `Website Project/contracts/api.ts`, `Website Project/firestore.rules`, `Website Project/config/firebase.php`, and `Mobile Project` Dart DTOs
- [x] Publish `API/specs/PRD.md`
- [x] Publish `API/contracts/firebase-api.ts` (strictly typed, zero `any`)
- [x] Publish `API/docs/MEMORY.md` & `API/docs/adr/001-firebase-gateway-fastify.md`
- [x] **Blueprint & Contract Gate Passed** — Parallel implementation authorized for Phase 4

---

### Phase 4 — Parallel Engineering Sprint

#### `@backend` (Fastify v5 + `firebase-admin` + OpenAPI + Tests)
- [x] Initialize `API/package.json`, `API/tsconfig.json`, `API/vitest.config.ts` (Node 22, strict TS, Blueprint B deps only)
- [x] Implement env config loader (`PORT=4000`, `FIREBASE_PROJECT_ID=reset-store-ecommerce`, `FIREBASE_CREDENTIALS_PATH=../Website Project/storage/app/firebase/service-account.json`, `GATEWAY_API_KEY`, cache TTLs)
- [x] Implement `firebase-admin` singleton + Firestore repository (`categories`, `products`, `discounts`, `settings`, `reviews`, `orders`, `payments` with `FIREBASE_COLLECTIONS_PREFIX` support & Timestamp normalization)
- [x] Implement bounded in-memory TTL cache with singleflight coalescing, `?fresh=1` bypass, and scoped invalidation
- [x] Implement domain formatters & parity builders (`CurrencyFormatter`, bilingual localization `en|km`, 5 `detail_tabs`, `size_guide`, `pages`, `facets`, `SearchSuggest`, `DiscountValidator`, PII scrubber)
- [x] Implement `X-API-Key` constant-time auth plugin (`401`/`403`/`503` fail-closed)
- [x] Register all 16+ routes with Zod schemas + `@fastify/swagger` (`/openapi.json` OpenAPI 3.1) + `@fastify/swagger-ui` (`/docs`)
- [x] Implement Tri-Scenario deterministic test fixtures (`clean`, `demo`, `stress` 500+ items + Unicode/XSS probes) and full Vitest suite (`npm test`)
- [x] **Verification Gate:** `npx tsc --noEmit` (`0` errors) and `npm test` (`0` failures)

#### `@devops` (Environment, Containerization & Scripts)
- [x] Create `API/.env.example` (no real secrets; references `../Website Project/storage/app/firebase/service-account.json`)
- [ ] Create `API/Dockerfile` (multi-stage Node 22 Alpine) & `API/docker-compose.yml` (`4000:4000`, read-only credentials mount, healthcheck)
- [x] Create `API/.gitignore` (`node_modules/`, `dist/`, `.env`, `*.json` credential protection)
- [ ] **Verification Gate:** `docker compose config` passes cleanly with zero exposed secrets

#### `@frontend` (Cross-Project Client Wiring: `Website Project` + `Mobile Project`)
- [x] Generate typed client & adapter consuming `API/contracts/firebase-api.ts` schemas (`FirebaseApiClient.php` + `FirebaseGatewayClient`)
- [x] Wire `Website Project` `FirebaseApiClient` (`Api\V1\HomeController`, `ProductController`, `BootstrapController`, `ShopController::suggest`) + best-effort `DB::afterCommit` `POST /api/firebase/cache/invalidate` hook (with automatic SQLite fallback)
- [x] Wire `Mobile Project` `FIREBASE_API_URL` (`127.0.0.1:4000` / `10.0.2.2:4000`) catalog read & Laravel fallback integration in `AppConfig`, `FirebaseGatewayClient`, and `ApiClient` (preserving `:8000` for cart, checkout, auth, Bakong KHQR)
- [x] **Verification Gate:** `Website Project` PHPUnit (`125/125` passed) + `Mobile Project` `flutter analyze` (`0` issues) / `flutter test` (`27/27` passed) / `flutter build web` passed with zero regressions

---

### Phase 5 — Performance & Optimization (`@perf`)
- [x] Benchmark `GET /api/firebase/products`, `/bootstrap`, `/home`, `/search/suggest`, and `/orders` under `stress` (520 products, 1,040 variants, 520 reviews, 100 orders)
- [x] Verify singleflight coalescing under 25-way concurrent burst requests (`1` Firestore read per TTL window)
- [x] Verify cache hit p95 latency (`0.58ms`–`2.77ms`, well under `< 10ms`) and bounded cache memory ceiling
- [x] **Verification Gate:** Re-run `npm test` (`14/14` passed) with `0` regressions

---

### Phase 6 — QA, Security & OpenAPI Conformance (`@reviewer`)
- [x] Verify `GET /openapi.json` and `GET /docs` Swagger UI render cleanly and match `API/contracts/firebase-api.ts`
- [x] Security audit: confirm `orders`, `payments`, `discounts`, and `cache/invalidate` enforce `X-API-Key` (`401`/`403`/`503`) and zero `FORBIDDEN_SENSITIVE_KEYS` appear in any response
- [x] Run `npm audit --omit=dev` (`0` vulnerabilities) and verify zero hardcoded credentials or private keys
- [x] Verify live `GET /health?ping=1` & 3-tier E2E browser flow (`:4000` + `:8000` + `:8080`) with `0` console/CORS errors on Firebase API & Mobile Web

---

### Phase 7 — Technical Documentation (`@docs`)
- [x] Write `API/README.md` (architecture overview, quick start on port `4000`, env vars, cache & fallback guide, Swagger `/docs` link)
- [x] Validate `API/api.http` (1-click HTTP requests covering all public & `X-API-Key` protected routes + `?fresh=1`, `X-Locale`, `X-Currency`)
- [x] Write `API/CHANGELOG.md` and workspace launcher `start-all.bat` + updated `Mobile Project/start-flutter-app.bat`

---

## Active File Registry (`API/`)
| File | Owner | Status | Notes |
| :--- | :--- | :--- | :--- |
| `API/specs/PRD.md` | `@architect` | Done | Product & endpoint requirements |
| `API/contracts/firebase-api.ts` | `@architect` | Done | Strictly typed v1 contract (zero `any`) |
| `API/docs/MEMORY.md` | `@architect` | Done | Memory bank & domain conventions |
| `API/docs/adr/001-firebase-gateway-fastify.md` | `@architect` | Done | Blueprint B & architecture decisions |
| `API/.agents/TASK_BOARD.md` | `@architect` | Done | Sprint board & phase gates |
| `API/package.json` | `@backend` | Done | Node 22 + Fastify v5 + Zod + firebase-admin scripts |
| `API/tsconfig.json` | `@backend` | Done | Strict ESM TypeScript config (`noUncheckedIndexedAccess`) |
| `API/vitest.config.ts` | `@backend` | Done | Vitest runner config |
| `API/.gitignore` | `@backend` | Done | Excludes `node_modules/`, `dist/`, `.env`, service-account JSONs |
| `API/.env.example` | `@backend` | Done | Safe env template (no real secrets) |
| `API/src/config/env.ts` | `@backend` | Done | Zod-validated environment & credentials config loader |
| `API/src/utils/sanitizer.ts` | `@backend` | Done | Recursive `FORBIDDEN_SENSITIVE_KEYS` zero-PII scrubber |
| `API/src/utils/firestore-normalize.ts` | `@backend` | Done | Timestamp, details `[]`/map, and primitive normalizers |
| `API/src/utils/currency.ts` | `@backend` | Done | KHR/USD formatting & conversion matching `CurrencyService.php` |
| `API/src/utils/context.ts` | `@backend` | Done | `X-Locale`/`?lang=`/`Accept-Language` & `X-Currency` resolvers |
| `API/src/cache/ttl-cache.ts` | `@backend` | Done | Bounded LRU/TTL cache with singleflight coalescing |
| `API/src/data/firestore-datasource.ts` | `@backend` | Done | `FirestoreDataSource` interface & collection prefix helper |
| `API/src/data/live-firestore-datasource.ts` | `@backend` | Done | Read-only `firebase-admin` singleton adapter |
| `API/src/data/mock-firestore-datasource.ts` | `@backend` | Done | Deterministic in-memory adapter with read counters |
| `API/src/data/create-datasource.ts` | `@backend` | Done | Mode-based datasource factory (`live\|clean\|demo\|stress`) |
| `API/src/fixtures/tri-scenario.ts` | `@backend` | Done | Clean (0), Demo, and Stress (520+ items + XSS/Unicode) fixtures |
| `API/src/repositories/firestore-gateway.repository.ts` | `@backend` | Done | Cached Firestore repository with allowlist & visibility guards |
| `API/src/services/store-content.service.ts` | `@backend` | Done | Bilingual `size_guide`, `pages`, `detail_tabs` & status labels |
| `API/src/services/gateway.service.ts` | `@backend` | Done | Storefront + Back-office DTO builders, search, facets & discounts |
| `API/src/plugins/api-key-auth.ts` | `@backend` | Done | Constant-time `X-API-Key` guard (`401`/`403`/`503` fail-closed) |
| `API/src/schemas/gateway.schemas.ts` | `@backend` | Done | Zod v4 request/response schemas & OpenAPI refs |
| `API/src/routes/gateway.routes.ts` | `@backend` | Done | 17+ Fastify routes wired to Swagger OpenAPI 3.1 |
| `API/src/app.ts` | `@backend` | Done | Fastify v5 app factory, CORS, Helmet, RateLimit, Swagger & errors |
| `API/src/server.ts` | `@backend` | Done | HTTP server entrypoint on `:4000` with graceful shutdown |
| `API/src/scripts/export-openapi.ts` | `@backend` | Done | Exports `API/openapi.json` (`npm run openapi:export`) |
| `API/src/scripts/seed.ts` | `@backend` | Done | Tri-Scenario Seed Engine (`seed:clean`, `seed:demo`, `seed:stress`) |
| `API/src/scripts/perf-bench.ts` | `@backend` | Done | Stress & singleflight latency benchmark (`npm run perf:bench`) |
| `API/openapi.json` | `@backend` | Done | Exported OpenAPI 3.1.0 specification (17 paths) |
| `API/api.http` | `@backend` | Done | 1-click HTTP client requests targeting `127.0.0.1:4000` |
| `API/tests/gateway-tri-scenario.test.ts` | `@backend` | Done | Clean/Demo/Stress end-to-end Vitest integration suite |
| `API/tests/security-cache.test.ts` | `@backend` | Done | X-API-Key, PII scrub, Discount parity, Singleflight & LRU tests |
