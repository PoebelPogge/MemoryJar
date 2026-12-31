# Frontend Agent Guidelines (`apps/frontend`)

Angular 19 PWA with Zauberwald aesthetic.

## Patterns & Conventions
- **Components:** Standalone components only (`standalone: true`, `ChangeDetectionStrategy.OnPush`).
- **State Management:** Angular Signals & computed values (`forest-store.service.ts`).
- **Storage & Offline:** IndexedDB via `offline-storage.service.ts` with offline queue sync.
- **Testing:** Vitest (`vitest.config.ts`). Run: `npx vitest run --dir apps/frontend <spec>`

## Context Tips
- Prefer editing existing template/style sections with targeted edits.
- Typecheck frontend changes quickly: `npm run typecheck:frontend`.
