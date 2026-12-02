/**
 * Experimental entry without Mermaid: neither its JavaScript nor its declarations import
 * `mermaid`. Every `mountViewer` call and `update` needs a `renderer`.
 */
import { mountWithRenderer } from './viewer';
import type { RendererConfig, ViewerRenderer } from './renderer';
import type { ViewerHandle, ViewerOptions } from './types';

export type CoreViewerOptions<Config = RendererConfig> = ViewerOptions<Config> & {
  renderer: ViewerRenderer<Config>;
};

export const mountViewer = <Config = RendererConfig>(
  host: HTMLElement,
  options: CoreViewerOptions<Config>,
): ViewerHandle<CoreViewerOptions<Config>> => mountWithRenderer(host, options);

export { enhanceSvg } from './enhance-svg';
export { defaultViewerLabels } from './customization';
export type { ViewerCssVariables, ViewerCustomization, ViewerLabels } from './customization';
export type { RenderContext, RenderOutput, RendererConfig, ViewerRenderer } from './renderer';
export type {
  SvgViewerOptions,
  ViewerControls,
  ViewerError,
  ViewerEventMap,
  ViewerHandle,
  ViewerOptions,
  ViewerReady,
  ViewerUIOptions,
} from './types';
