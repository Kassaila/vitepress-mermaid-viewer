import type {
  ViewerHandle as DOMViewerHandle,
  RendererConfig,
  ViewerOptions,
  ViewerRenderer,
} from 'mermaid-viewer/core';

export type {
  RenderContext,
  RenderOutput,
  RendererConfig,
  ViewerControls,
  ViewerError,
  ViewerReady,
  ViewerRenderer,
} from 'mermaid-viewer/core';

/**
 * Props of the component from `vue-mermaid-viewer/core`: `renderer` is required.
 */
export type CoreMermaidViewerProps<Config = RendererConfig> = ViewerOptions<Config> & {
  renderer: ViewerRenderer<Config>;
};

export type ViewerHandle = Pick<DOMViewerHandle, 'open' | 'close' | 'reset'>;
