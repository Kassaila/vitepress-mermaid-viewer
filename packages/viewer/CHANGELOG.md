# Changelog

## 0.1.0

### Changed

- Support Mermaid `^11.16.1 || ^12` and consumer Node 22.12+, with SSR-safe ESM imports and modern
  Node CJS resolution of the same ESM runtime.
- Use the unscoped `mermaid-viewer` npm name consistently across packages and consumers.

### Added

- Framework-independent DOM viewer extracted from `vue-mermaid-viewer`.
- Source rendering and existing-SVG enhancement with update/open/close/reset/destroy APIs.
- Shared Mermaid queue, dialog, viewport, SVG/PNG export, customization and DOM events.
- Stale-job skipping, per-document dialog coordination and complete local SVG clone ID remapping.
- `update` re-renders only when config content changes, so equal inline config objects keep the
  diagram and open dialog. Non-plain values (functions, RegExp) compare by identity, and a new
  config object after a failed render retries.
- PNG export uses the viewer background when it is opaque and contrasts with the diagram text,
  otherwise a background matching the diagram theme; unknown SVG dimensions report an `export`
  error.
- Experimental `renderer` option: any function returning trusted inline SVG, synchronously or as a
  promise, replaces Mermaid; its errors, stale results and `config` follow the Mermaid path. A new
  renderer reference re-renders. Types `ViewerRenderer`, `RenderContext`, `RenderOutput` and
  `RendererConfig`; `ViewerOptions` is generic over the config type.
- Experimental `mermaid-viewer/core` entry without Mermaid in its JavaScript or declarations; its
  `mountViewer` requires a `renderer`. `mermaidRenderer` is exported from `mermaid-viewer/mermaid`.
- The fullscreen copy, SVG and PNG exports keep page CSS variables that the SVG uses without
  defining them (Pele's `--pele-*` theme, for example).
