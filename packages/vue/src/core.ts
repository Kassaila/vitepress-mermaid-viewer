/**
 * Experimental entry without Mermaid: `MermaidViewer` requires a `renderer` prop.
 */
export { default as MermaidViewer } from './CoreMermaidViewer.vue';
export { defaultViewerLabels } from 'mermaid-viewer/core';
export type { ViewerCssVariables, ViewerCustomization, ViewerLabels } from 'mermaid-viewer/core';
export type {
  CoreMermaidViewerProps as MermaidViewerProps,
  RenderContext,
  RenderOutput,
  RendererConfig,
  ViewerControls,
  ViewerError,
  ViewerHandle,
  ViewerReady,
  ViewerRenderer,
} from './types';
