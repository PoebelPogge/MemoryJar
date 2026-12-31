# Backend Agent Guidelines (`apps/backend`)

NestJS API with MongoDB/Mongoose.

## Architecture & Conventions
- **Modules:** Organized by domain (`auth`, `jars`, `admin`, `push`, `encryption`, `database`).
- **Schemas:** MongoDB Mongoose schemas live in `src/schemas/`.
- **Encryption:** AES-256-GCM managed via `EncryptionService`.
- **Auth & Guards:** JWT + Role guards (`@Roles(UserRole.GUARDIAN)`).

## Verification
- Fast typecheck: `npm run typecheck:backend`
- Single integration test: `npx jest apps/backend/src/jars/memoryjar.integration.spec.ts`
