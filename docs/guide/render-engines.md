---
title: Render engines
description: Use Mermaid, Pele or your own renderer with the viewer — Mermaid becomes optional; recipes for the DOM package, Vue and VitePress.
---

# Render engines <Badge type="warning" text="experimental" />

The viewer adds zoom, pan, fullscreen and SVG/PNG export to any SVG diagram. By default it renders
Mermaid source with [Mermaid](https://mermaid.js.org). It can also take SVG from another engine,
such as [Pele](https://pele.run), in which case Mermaid does not need to be installed.

There are two ways to connect another engine:

- **A. Existing SVG.** Your code renders the SVG and puts it in the page. `enhanceSvg` then adds the
  viewer. Nothing changes in how the SVG is produced.
- **B. Renderer.** A `renderer` function turns source into SVG. The viewer calls it whenever the
  source, config or renderer changes, and it handles loading and error states, stale results and
  exports.

The `renderer` option and the `core` entries are experimental. Their API may change in a minor
release.

## Mermaid or Pele

|                         | Mermaid                                                   | Pele 1.13                                                                |
| ----------------------- | --------------------------------------------------------- | ------------------------------------------------------------------------ |
| Rendering               | Asynchronous, needs the DOM                               | Synchronous, no DOM; async `renderAsync` in `pele/lazy`                  |
| Diagram types           | All Mermaid types, external diagram plugins               | Built-in types of Mermaid 12.1; no external diagram plugins              |
| Layout and look         | Mermaid's own                                             | Pele's own layout and visual style                                       |
| Themes                  | `theme`, `themeVariables`, baked into the SVG             | CSS variables `--pele-*`, follow page theme without re-render            |
| HTML in labels          | With `securityLevel: 'loose'`                             | Escaped as text                                                          |
| `click`                 | Links and JavaScript callbacks (`securityLevel: 'loose'`) | Links only                                                               |
| Math and icons          | KaTeX built in, registered icon packs                     | `math` and `icons` resolvers that you supply                             |
| Bundle (minified, gzip) | Loaded lazily, several hundred kB in chunks               | About 250 kB for all types; `pele/core` takes only the ones you register |

Pele comparisons reflect Pele 1.13.0 and its documentation; Pele releases often, so check
[pele.run](https://pele.run) for the current state. Keep Mermaid when you rely on Mermaid themes,
HTML labels, `click` callbacks or external diagrams.

## Installing without Mermaid

Mermaid is an optional peer of all three packages. Install it only when you render with Mermaid:

```bash
npm install mermaid-viewer pele          # DOM package with Pele
npm install vue-mermaid-viewer pele      # Vue with Pele
npm install vitepress-mermaid-viewer pele # VitePress with Pele
```

Without Mermaid, import the `core` entry of the DOM and Vue packages. It does not reference
`mermaid` in its JavaScript or type declarations, so builds and type checks with
`skipLibCheck: false` succeed. The main entries still default to Mermaid.

## The renderer contract

```ts
import type { ViewerRenderer } from 'mermaid-viewer/core';

type ViewerRenderer<Config> = (
  source: string,
  context: { config: Readonly<Config>; document: Document; isCurrent: () => boolean },
) => RenderOutput | null | Promise<RenderOutput | null>;

interface RenderOutput {
  svg: string; // trusted inline <svg> markup
  bindFunctions?: (element: Element) => void; // called after insertion
}
```

- Return the SVG synchronously or as a promise. A thrown error or rejected promise becomes a
  `mermaid-viewer:error` event with `stage: 'render'`; a previously rendered diagram stays visible.
- Output without an inline `<svg>`, or with an `<iframe>`, is a render error.
- `context.config` is the `config` option, or a frozen empty object.
- `isCurrent()` turns false once a newer render, `update` or `destroy` supersedes the call. Return
  `null` to discard the work; a late result is never committed either way.
- The viewer inserts the SVG as HTML. Escape or sanitize untrusted text in the renderer; Pele and
  Mermaid both escape diagram text.
- Keep the function reference stable. A new function, for example an inline arrow function in a Vue
  template, renders the diagram again.
- A synchronous renderer blocks the main thread while it runs. For very large diagrams, render in a
  Web Worker inside your renderer and return a promise.

## Theming through CSS variables

Pele colors the SVG through `--pele-*` variables set on the page. The fullscreen dialog lives in
`<body>`, outside your container. When it opens, the viewer copies the values of the CSS variables
that the SVG uses but does not define itself from the diagram on the page to the dialog copy. SVG
and PNG exports keep the same colors, and the PNG background follows the dialog background or the
diagram's text color.

```css
.docs-diagram {
  --pele-bg: #ffffff;
  --pele-fg: #202127;
  --pele-line: #3c3c43;
  --pele-surface: #f6f6f7;
  --pele-border: #c2c2c4;
  --pele-accent: var(--mv-accent, #3451b2);
}

.dark .docs-diagram {
  --pele-bg: #1b1b1f;
  --pele-fg: #dfdfd6;
  --pele-line: #dfdfd6;
  --pele-surface: #202127;
  --pele-border: #3c3f44;
}
```

A theme change while the dialog is open applies on the next `update` call.

## A. Existing SVG

```ts
import { enhanceSvg } from 'mermaid-viewer/core';
import 'mermaid-viewer/style.css';
import { render } from 'pele';

const host = document.querySelector<HTMLElement>('#diagram')!;
const source = 'flowchart LR\n  A --> B';

host.innerHTML = render(source, { idPrefix: 'diagram-1-' }).svg;

const viewer = enhanceSvg(host, { svg: host.querySelector('svg')!, source });
```

Re-render into the host and call `viewer.update({ svg, source })` when the source changes. Use a
unique `idPrefix` per diagram on the page.

## B. Renderer

### DOM package

```ts
// pele-renderer.ts
import type { ViewerRenderer } from 'mermaid-viewer/core';
import { render } from 'pele';
import type { RenderOptions } from 'pele';

let nextId = 0;

export const peleRenderer: ViewerRenderer<RenderOptions> = (source, { config }) => ({
  svg: render(source, { ...config, idPrefix: `pele-${++nextId}-` }).svg,
});
```

```ts
import { mountViewer } from 'mermaid-viewer/core';
import 'mermaid-viewer/style.css';
import { peleRenderer } from './pele-renderer';

const viewer = mountViewer(document.querySelector<HTMLElement>('#diagram')!, {
  source: 'flowchart LR\n  A --> B',
  renderer: peleRenderer,
  config: { padding: 16 },
});
```

In `mermaid-viewer/core`, `renderer` is required in `mountViewer` and in every `update`. The main
`mermaid-viewer` entry accepts the same `renderer` option and falls back to Mermaid without it. Its
`mermaidRenderer` is exported from `mermaid-viewer/mermaid` if you want to choose per diagram.

### Vue

```vue
<script setup lang="ts">
import { MermaidViewer } from 'vue-mermaid-viewer/core';
import 'vue-mermaid-viewer/style.css';
import { peleRenderer } from './pele-renderer';
</script>

<template>
  <MermaidViewer source="flowchart LR; A --> B" :renderer="peleRenderer" />
</template>
```

`MermaidViewer` from `vue-mermaid-viewer/core` requires the `renderer` prop. The component from
`vue-mermaid-viewer` accepts it optionally and defaults to Mermaid. Both components are generic over
the renderer's config type; type template refs with the exported `ViewerHandle`.

### VitePress

Point `mermaid.renderer` at a module whose default export is the renderer. A path that starts with
`.`, such as `./.vitepress/pele-renderer.ts` or `.vitepress/pele-renderer.ts`, resolves from the
VitePress root, the folder that contains `.vitepress`. An absolute path or a package name also
works; Vite pre-bundles a renderer package in dev.

```ts
// docs/.vitepress/pele-renderer.ts
import type { ViewerRenderer } from 'vitepress-mermaid-viewer';
import { render } from 'pele';

let nextId = 0;

const peleRenderer: ViewerRenderer = (source) => ({
  svg: render(source, { idPrefix: `pele-${++nextId}-`, padding: 16 }).svg,
});

export default peleRenderer;
```

```ts
// docs/.vitepress/config.ts
import { defineConfig } from 'vitepress';
import { withMermaid } from 'vitepress-mermaid-viewer';

export default withMermaid(
  defineConfig({
    mermaid: { renderer: './.vitepress/pele-renderer.ts' },
  }),
);
```

Code blocks marked ` ```mermaid ` and ` ```mmd ` then render with Pele, and Mermaid is left out of
the build. With a custom renderer:

- Mermaid defaults are not applied: no `securityLevel: 'loose'`, no `theme: 'dark'` in dark mode and
  no `mermaidTheme` frontmatter. Theme the SVG through CSS variables, for example
  `--pele-fg: var(--vp-c-text-1)` in a theme stylesheet.
- The other `mermaid` options, except `download`, `downloadPng` and `viewer`, reach the renderer as
  `context.config`. Their type is still Mermaid's config, so keep engine options in the renderer
  module as above.
- `withMermaid` skips its Mermaid-specific `optimizeDeps` entries and aliases.
- The plugin's types still reference Mermaid's config type. Without Mermaid installed, keep
  `skipLibCheck: true` (the VitePress default) when type-checking `.vitepress/config.ts`.

With Mermaid, the VitePress integration renders with `securityLevel: 'loose'` unless you set
another value in `mermaid`. Site authors write the Markdown, and this level keeps HTML labels and
`click` callbacks working. Set `securityLevel: 'strict'` for content you do not control.
