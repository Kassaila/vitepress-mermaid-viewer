import { enhanceSvg, mountViewer } from 'mermaid-viewer/core';
import type { ViewerError, ViewerRenderer } from 'mermaid-viewer/core';
import { render } from 'pele';
import type { RenderOptions } from 'pele';
import { customization } from './mermaid-viewer';

import 'mermaid-viewer/style.css';
import './style.css';
import './pele.css';

const host = document.querySelector<HTMLElement>('#viewer');
const existing = document.querySelector<HTMLElement>('#existing');
const source = document.querySelector<HTMLTextAreaElement>('#source');
const dark = document.querySelector<HTMLInputElement>('#dark');
const status = document.querySelector<HTMLElement>('#status');

if (!host || !existing || !source || !dark || !status) {
  throw new Error('Example markup is incomplete');
}

let nextId = 0;

/**
 * Option B. Pele renders synchronously and needs no DOM; a unique `idPrefix` keeps the IDs of
 * several diagrams on one page apart. Defined once: a new function would re-render.
 */
const peleRenderer: ViewerRenderer<RenderOptions> = (diagram, { config }) => ({
  svg: render(diagram, { ...config, idPrefix: `pele-${++nextId}-` }).svg,
});

const controller = new AbortController();
const signal = controller.signal;
const appearance = () => (dark.checked ? ('dark' as const) : ('light' as const));
const options = () => ({
  source: source.value,
  renderer: peleRenderer,
  config: { padding: 16 },
  appearance: appearance(),
  customization,
});
const viewer = mountViewer(host, options());

/**
 * Option A. The page renders and owns the SVG; the viewer only adds the dialog and exports.
 */
const renderExisting = () => {
  existing.innerHTML = render(source.value, { idPrefix: 'pele-static-' }).svg;

  const svg = existing.querySelector('svg');

  if (!svg) throw new Error('Pele returned no SVG');

  return svg;
};
const enhanced = enhanceSvg(existing, {
  svg: renderExisting(),
  source: source.value,
  customization,
});
const updateExisting = () => {
  try {
    enhanced.update({
      svg: renderExisting(),
      source: source.value,
      customization,
      appearance: appearance(),
    });
  } catch {
    status.textContent = 'Pele cannot render this source';
  }
};

source.addEventListener(
  'input',
  () => {
    viewer.update(options());
    updateExisting();
  },
  { signal },
);
dark.addEventListener(
  'change',
  () => {
    document.documentElement.dataset.theme = appearance();
    document.documentElement.style.colorScheme = appearance();

    viewer.update(options());
    updateExisting();
  },
  { signal },
);
host.addEventListener(
  'mermaid-viewer:ready',
  () => {
    status.textContent = 'Diagram ready';
  },
  { signal },
);
host.addEventListener(
  'mermaid-viewer:error',
  (event) => {
    const { retainedSvg } = (event as CustomEvent<ViewerError>).detail;

    status.textContent = retainedSvg
      ? 'Invalid source; showing the last valid diagram'
      : 'Pele cannot render this source';
  },
  { signal },
);

import.meta.hot?.dispose(() => {
  controller.abort();
  viewer.destroy();
  enhanced.destroy();
});
