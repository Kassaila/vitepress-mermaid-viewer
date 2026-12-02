import type { MermaidConfig } from 'mermaid';
import type { ViewerOptions } from 'mermaid-viewer';

export { default as MermaidViewer } from './MermaidViewer.vue';
export { defaultViewerLabels } from 'mermaid-viewer';
export type { ViewerCssVariables, ViewerCustomization, ViewerLabels } from 'mermaid-viewer';
export type {
  RenderContext,
  RenderOutput,
  RendererConfig,
  ViewerControls,
  ViewerError,
  ViewerHandle,
  ViewerReady,
  ViewerRenderer,
} from './types';

/**
 * `config` is a Mermaid config unless a `renderer` with its own config type is passed.
 */
export type MermaidViewerProps<Config = MermaidConfig> = ViewerOptions<Config>;
