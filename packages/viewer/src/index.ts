import type { MermaidConfig } from 'mermaid';
import { mermaidRenderer } from './mermaid';
import type { ViewerRenderer } from './renderer';
import type { ViewerHandle as CoreViewerHandle, ViewerOptions as CoreViewerOptions } from './types';
import { mountWithRenderer } from './viewer';

/**
 * Options of the Mermaid entry: `config` is a Mermaid config unless a `renderer` with its own
 * config type is passed.
 */
export type ViewerOptions<Config = MermaidConfig> = CoreViewerOptions<Config>;

export type ViewerHandle<Options = ViewerOptions> = CoreViewerHandle<Options>;

export interface MountViewer {
  (host: HTMLElement, options: ViewerOptions): ViewerHandle;
  <Config>(
    host: HTMLElement,
    options: ViewerOptions<Config> & { renderer: ViewerRenderer<Config> },
  ): ViewerHandle<ViewerOptions<Config>>;
}

/**
 * Renders with Mermaid, loaded on first use, unless `options.renderer` is set.
 */
export const mountViewer: MountViewer = <Config>(
  host: HTMLElement,
  options: ViewerOptions<Config>,
): ViewerHandle<ViewerOptions<Config>> =>
  mountWithRenderer(host, options, mermaidRenderer as unknown as ViewerRenderer<Config>);

export { enhanceSvg } from './enhance-svg';
export { defaultViewerLabels } from './customization';
export type { ViewerCssVariables, ViewerCustomization, ViewerLabels } from './customization';
export type { RenderContext, RenderOutput, RendererConfig, ViewerRenderer } from './renderer';
export type {
  SvgViewerOptions,
  ViewerControls,
  ViewerError,
  ViewerEventMap,
  ViewerReady,
  ViewerUIOptions,
} from './types';

import './styles/mermaid.css';
import './styles/zoom.css';
