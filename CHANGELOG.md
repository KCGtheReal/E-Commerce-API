# Changelog — `API/` (Firebase Cloud Firestore Gateway)

## [1.0.0] - 2026-11-27
### Added
- Created standalone **Firebase Cloud Firestore Gateway API** in `API/` using Node.js 22, strict TypeScript, Fastify v5, Zod, `@fastify/swagger`, `@fastify/swagger-ui`, `@fastify/cors`, `@fastify/helmet`, `@fastify/rate-limit`, and `firebase-admin`.
- Added public storefront endpoints (`/health`, `/openapi.json`, `/docs`, `/api/firebase/bootstrap`, `/home`, `/categories`, `/categories/:slug`, `/products`, `/products/:slugOrId`, `/products/:slugOrId/reviews`, `/search/suggest`, `/settings`, `/reviews`) and `X-API-Key`-protected back-office endpoints (`/orders`, `/orders/:number`, `/payments`, `/discounts`, `/discounts/validate`, `/cache/invalidate`).
- Implemented bounded singleflight TTL caching, bilingual `en`/`km` & dual `KHR`/`USD` localization, recursive `FORBIDDEN_SENSITIVE_KEYS` scrubbing, and Tri-Scenario Seed / stress benchmark scripts (`seed:clean`, `seed:demo`, `seed:stress`, `perf:bench`).
- Wired `../Website Project/` (`FirebaseApiClient`, `Api\V1\*` & `ShopController::suggest` delegation with SQLite fallback + post-commit cache invalidation) and `../Mobile Project/` (`FirebaseGatewayClient` + `AppConfig` + `ApiClient` gateway preference with Laravel fallback).
- Added one-click workspace launcher [`../start-all.bat`](../start-all.bat) and updated [`../Mobile Project/start-flutter-app.bat`](../Mobile%20Project/start-flutter-app.bat).

### Verified Locally
```bash
cd "API"
npm run typecheck
npm test
npm run build
npm run openapi:export
npm run seed:clean && npm run seed:demo && npm run seed:stress
npm run perf:bench

cd "../Website Project"
php artisan test --compact

cd "../Mobile Project"
flutter analyze --no-pub
flutter test
flutter build web
```
