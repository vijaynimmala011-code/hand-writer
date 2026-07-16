# Paperleaf

Paperleaf is a private, local-first digital notebook for placing typed text and vector handwriting anywhere on letter-sized pages. Books, pages, text, ink, and paper settings live in the browser's IndexedDB; the app has no backend, account, tracking, or cloud synchronization.

## Features

- Create, rename, reopen, and delete multiple books.
- Add, delete, reorder, and navigate independently persisted pages.
- Place plain-text blocks at exact page positions, then edit, move, resize, format, or delete them.
- Draw pressure-aware black, blue, or red pen strokes and softer black pencil strokes.
- Erase complete drawing strokes without affecting text.
- Choose white or pale-yellow, blank or lined paper on every page without changing its content.
- Zoom from 50–150%, fit the page to the workspace, and keep content in one canonical coordinate system.
- Undo and redo meaningful edits with keyboard shortcuts.
- Export a complete book to validated, versioned JSON and import it as a collision-free copy.
- Show or hide automatically maintained page numbers.

## Technology

React, Vite, strict TypeScript, Tailwind CSS, React Router `HashRouter`, Zustand, Dexie/IndexedDB, Zod, SVG, Pointer Events, perfect-freehand, Lucide icons, a bundled Caveat handwriting font, Vitest/Testing Library, and Playwright.

## Local setup

Node.js 20 or newer and npm are recommended.

```bash
npm install
npm run dev
```

Open the local URL printed by Vite. Common commands:

```bash
npm run lint
npm run typecheck
npm test
npm run test:e2e
npm run build
npm run preview
```

`npm run validate` runs lint, unit/component tests, and the production build.

## Storage and backups

IndexedDB is the primary document store. Paperleaf requests persistent browser storage on a best-effort basis, saves after a short debounce, and attempts to flush pending work when the page is hidden. A visible status reports saving, saved, or failed writes.

Browser storage belongs to the current browser profile and device. Clearing site data removes local books. Export important books regularly; importing a backup creates a new book with fresh internal IDs and preserves page order, text positions, styles, and ink.

## Architecture

The document layer uses canonical `816 × 1056` page coordinates. Page rendering scales that fixed surface for fit and zoom, while coordinate helpers map pointer input back to the persistent coordinate system. Paper, text, SVG ink, interaction overlays, and printed page numbers are separate layers. Pure domain commands handle structural mutations, the Zustand store owns transient editor/history state, and Dexie owns durable transactions.

Only the active page gets the complete interactive editor. Sidebar previews are intentionally simplified. Page IDs remain stable while displayed numbers are derived from sorted order.

## GitHub Pages deployment

Vite builds with the repository project base `/hand-writer/`, and `HashRouter` keeps static navigation reliable. The workflow in `.github/workflows/deploy.yml` validates and deploys `dist/` whenever `main` is updated.

In the repository settings, set **Settings → Pages → Build and deployment → Source** to **GitHub Actions** once. The workflow requires no application secrets.

## Browser support

Current versions of Chrome, Edge, Firefox, and Safari with IndexedDB, ES modules, Pointer Events, and SVG are supported. A mouse/keyboard is the primary desktop experience; touch and stylus drawing and text placement are supported on tablets and modern phones. Private browsing modes may provide less durable storage.

## Known limitations

- Formatting applies to an entire text block, not a partial selection.
- The eraser removes whole strokes.
- Backups are JSON only; PDF and image export are not included.
- Storage is device-local and does not sync across browsers.
- Complex books may approach browser-specific IndexedDB quotas.

## Future enhancements

PDF/image export, richer text layout, page templates, additional bundled handwriting fonts, optional encrypted sync, and more advanced stroke editing can be added without changing the canonical page or vector data model.
