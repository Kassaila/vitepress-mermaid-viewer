# AGENTS

This file provides guidance to AI agents when working with code in this repository.

## Project

pnpm monorepo of interactive Mermaid viewers (zoom, pan, fullscreen, SVG/PNG export, source copy).
Three independently versioned packages, each depending on the next at runtime:

| Package                    | Path                 | Peers                                                                                       |
| -------------------------- | -------------------- | ------------------------------------------------------------------------------------------- |
| `vitepress-mermaid-viewer` | `packages/vitepress` | `mermaid ^11.16.1 \|\| ^12` (optional), `vue ^3.5`, `vitepress ^1.6.4 \|\| ^2.0.0-alpha.17` |
| `vue-mermaid-viewer`       | `packages/vue`       | `mermaid ^11.16.1 \|\| ^12` (optional), `vue ^3.5`                                          |
| `mermaid-viewer`           | `packages/viewer`    | `mermaid ^11.16.1 \|\| ^12` (optional)                                                      |

Consumers need Node 22.12+; the workspace itself uses Node 24 and pnpm 12. `docs/` is a private
VitePress site that consumes the built packages; `packages/*/examples` are private consumer apps.

## Commands

Run from the repository root (`pnpm --filter <name> run <script>` for one package):

```bash
pnpm run build           # Build all packages with tsdown
pnpm run build:dev       # Build with NODE_ENV=development (sourcemaps, no minify)
pnpm run dev             # Build in watch mode
pnpm run lint            # ESLint check
pnpm run lint:fix        # ESLint auto-fix
pnpm run format          # Prettier write
pnpm run check:types     # tsc / vue-tsc --noEmit per package
pnpm run check:all       # format check + build + lint + types + tests
pnpm run check:examples  # example apps: types, SSR imports, production build
pnpm run test            # Vitest watch mode
pnpm run test:run        # Vitest single run
pnpm run test:coverage   # Vitest with coverage report
pnpm run release:check   # check:all + SSR import check + packed tarball/browser consumers
pnpm run changeset       # Record a release note (Changesets)
pnpm run docs:dev        # VitePress dev server (build packages first)
pnpm run docs:build      # Build documentation site
```

Pre-commit hook runs `lint-staged` (eslint --fix + prettier on staged files). Commit messages are
validated by commitlint with `@commitlint/config-conventional`. Release process: `RELEASING.md`.

## Architecture

### `mermaid-viewer` (`packages/viewer`) — framework-independent DOM runtime

- `viewer.ts` — `mountWithRenderer(host, options, defaultRenderer)`: renders source into an owned
  `<figure>`, loading and error states, stale-result rejection; `update` re-renders only on source,
  renderer or config content change. Entries wrap it: `index.ts` (Mermaid default, `mountViewer`)
  and `core.ts` (`mermaid-viewer/core`, renderer required, no `mermaid` in JS or `.d.ts`).
- `renderer.ts` — experimental `ViewerRenderer` contract; must never import `mermaid`.
- `enhance-svg.ts` — `enhanceSvg(host, options)`: adds the viewer to an existing trusted SVG without
  loading Mermaid.
- `mermaid.ts` — `mermaidRenderer`: lazy `import('mermaid')`, serialized `initialize`/`render` queue
  (Mermaid config is global); exported as `mermaid-viewer/mermaid` with `registerExternalDiagrams`.
- `trigger.ts` — click/keyboard trigger, one open dialog per document, focus restore.
- `dialog.ts` — body-mounted native `<dialog>` with controls, copy, SVG/PNG export.
- `viewport.ts` — zoom/pan: buttons, wheel (cursor-anchored), pinch, drag, keyboard.
- `customization.ts` / `presentation.ts` — `--mv-*` CSS tokens and JS labels.
- `helpers/` — SVG cloning with ID remapping and page CSS variable inlining, export, scroll lock,
  logger.
- Events on the host: `mermaid-viewer:ready|error|open|close`.

### `vue-mermaid-viewer` (`packages/vue`) — thin Vue adapter

`MermaidViewer.vue` (Mermaid entry) and `CoreMermaidViewer.vue` (`vue-mermaid-viewer/core`) are
generic components sharing `use-viewer.ts`: mount into an empty `.mv-host`, forward props to
`update`, re-emit DOM events as Vue events and expose `open`/`close`/`reset`.

### `vitepress-mermaid-viewer` (`packages/vitepress`) — VitePress integration

1. **Markdown plugin** (`markdown-plugin.ts`) — fence override for ` ```mermaid ` / ` ```mmd `;
   emits `<Mermaid>` with URL-encoded source inside `<ClientOnly><Suspense>`.
2. **Vite plugin** (`vite-plugin.ts`) — injects global `<Mermaid>` registration into the VitePress
   client entry and serves `virtual:mermaid-config` and `virtual:mermaid-renderer` (Mermaid via the
   `./mermaid-renderer` entry, or the module from `mermaid.renderer`).
3. **`Mermaid.vue`** — uses `vue-mermaid-viewer/core` with the virtual renderer; maps VitePress
   `isDark` and `mermaidTheme` frontmatter onto the Mermaid config (not for a custom renderer).
4. **`withMermaid`** (`with-mermaid.ts`) — composes the above plus Mermaid `optimizeDeps`/aliases.
5. `styles/vitepress.css` — maps `--mv-*` tokens to `--vp-c-*` variables.

Public entry: `src/index.ts` — `withMermaid`, `MermaidMarkdown`, `MermaidPlugin`. Ships ESM + CJS;
the other packages are ESM only.

## Code Conventions

- Component CSS uses `--mv-*` tokens; VitePress variables appear only in `packages/vitepress`.
- tsdown bundles `.vue` via `unplugin-vue` and `.css` via `@tsdown/css`; neighboring packages stay
  external, only their CSS is bundled into adapter stylesheets.
- Tests use Vitest with happy-dom, in each package's `__tests__/`.
- Shared development versions live in the `catalog:` of `pnpm-workspace.yaml`; manifests reference
  them as `"catalog:"`. Peer ranges stay literal in each package.
- User-facing package changes need a changeset and a package-local `CHANGELOG.md` entry.
