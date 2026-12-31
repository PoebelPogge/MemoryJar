# MemoryJar – Agent Guidelines

Monorepo for MemoryJar (Zauberwald-PWA: Angular 19 + NestJS + MongoDB).

## Architecture Overview
- `apps/frontend`: Angular 19 PWA (Standalone Components, Signals, Service Worker, SCSS)
- `apps/backend`: NestJS API (Mongoose / MongoDB, JWT auth, WebPush, AES-GCM crypto)
- `libs/shared-types`: Common TypeScript interfaces & DTOs shared by frontend & backend

## Key Commands
- **Typecheck (fast, minimal output):** `npm run typecheck` (or `npm run typecheck:frontend` / `npm run typecheck:backend`)
- **Shared Types:** Run `npm run build:shared` *only* after modifying files in `libs/shared-types/src`.
- **Targeted Tests:** Run single test files rather than full suites whenever possible.
  - Backend: `npx jest --config apps/backend/tsconfig.json <path-to-spec>`
  - Frontend: `npx vitest run --dir apps/frontend <path-to-spec>`

## Token & Context Optimization Rules
- Do NOT read generated directories (`dist/`, `.angular/`, `coverage/`) or `package-lock.json`.
- When reading large files (>300 lines), use `grep` or targeted `read` with offset/limit instead of loading the entire file.
- Verify changes primarily with `npm run typecheck` instead of full builds to keep shell output minimal.
