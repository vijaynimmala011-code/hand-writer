# Paperleaf engineering guide

## Purpose

Paperleaf is a local-first digital notebook. It lets a person manage books, place plain-text blocks at exact page coordinates, and draw vector ink without a backend or account.

## Commands

- `npm install` — install dependencies.
- `npm run dev` — start the Vite development server.
- `npm run lint` — run ESLint.
- `npm run typecheck` — run strict TypeScript checks.
- `npm test` — run Vitest unit and component tests.
- `npm run test:e2e` — run the Playwright critical browser journey.
- `npm run build` — type-check and create the GitHub Pages build.
- `npm run validate` — run lint, unit tests, and the production build.

## Architecture

- `src/domain/` contains persistent models and pure document commands.
- `src/db/` owns Dexie, IndexedDB transactions, and validated JSON backups.
- `src/stores/` owns hydrated UI state, undo/redo, and coordinated saving.
- `src/features/library/` contains book-library UI.
- `src/features/editor/` contains the layered page editor and controls.
- `src/utilities/` contains canonical coordinate and stroke helpers.
- `src/tests/` contains unit and component coverage; `e2e/` contains Playwright flows.

Keep React rendering, persistent models, state transitions, and storage operations separate. Put document mutations in pure/testable commands or store actions, not ad hoc component mutations.

## Non-negotiable document rules

- IndexedDB is the source of truth. Do not replace it with `localStorage`.
- Never wipe or recreate the database during an application upgrade. Add a Dexie schema version and migration.
- The page coordinate system is always `816 × 1056` units. Store text dimensions and every stroke point in those canonical units, never browser pixels.
- Browser-to-page conversion must use the rendered page bounds so it remains correct under zoom and responsive scaling.
- Page IDs and displayed page numbers are different concepts. Page numbers are derived from contiguous `order` values.
- Changing paper color or ruling must only change style fields. It must never recreate a page or modify, clear, or reposition text or strokes.
- Inserting a page must preserve every existing page's identity and content. A new page inherits only the current paper style.
- Structural order changes and book deletion must happen in one IndexedDB transaction.
- Persist vector point data for ink. A bitmap canvas must not become the document model.
- Persist plain text, never imported HTML or browser event objects.
- History is bounded and in-memory only. One typing session, drag, resize, drawing gesture, or erase gesture creates at most one history item.
- Do not let global keyboard shortcuts run while a person is typing, except Escape to finish editing.
- Keep unsaved in-memory state when a save fails and expose a retry path.

## UI and accessibility

- Use semantic controls, accessible names for icons, visible focus rings, and text/icon selected states that do not rely on color alone.
- Text mode creates at the exact requested coordinate: desktop double-click, or a single touch tap. It must focus only the new block.
- Use pointer capture for drawing. Apply `touch-action: none` only to the active drawing surface.
- The ink layer is visually above text but must not block text/select interactions outside drawing tools.
- Keep the complete interactive document limited to the active page. Thumbnails are simplified previews.
- Respect `prefers-reduced-motion`.

## Validation expectations

Before handing off a change, run the narrowest relevant tests, then `npm run validate`. Run Playwright for changes to placement, drawing, navigation, persistence, backup, or routing when browser binaries are available. Never claim a command passed unless it was run successfully.

## GitHub Pages

- Preserve Vite's `/hand-writer/` base path.
- Preserve `HashRouter`; direct history routes are not reliable for a Pages project site.
- The site is static and must not require secrets, server code, or runtime font requests.
- Deploy `dist/` through the official GitHub Pages Actions workflow. Do not commit generated output.
