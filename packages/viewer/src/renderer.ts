/**
 * Engine-neutral render contract. Nothing here may reference `mermaid`: the `core` entry and its
 * declarations must resolve without Mermaid installed.
 */

export type RendererConfig = Readonly<Record<string, unknown>>;

export interface RenderContext<Config = RendererConfig> {
  /**
   * `options.config`, or a frozen empty object.
   */
  config: Readonly<Config>;
  /**
   * The host's document, for renderers that need a staging element.
   */
  document: Document;
  /**
   * Turns false once a newer render, `update` or `destroy` supersedes this call; a long renderer
   * may stop early and return `null`.
   */
  isCurrent: () => boolean;
}

export interface RenderOutput {
  /**
   * Trusted inline `<svg>` markup. The viewer inserts it as HTML.
   */
  svg: string;
  /**
   * Called with the diagram container after the SVG is inserted (Mermaid `click` callbacks).
   */
  bindFunctions?: (element: Element) => void;
}

/**
 * Turns diagram source into SVG. May return synchronously or a promise; `null` discards the result
 * (typically when `isCurrent()` turned false).
 */
export type ViewerRenderer<Config = RendererConfig> = (
  source: string,
  context: RenderContext<Config>,
) => RenderOutput | null | Promise<RenderOutput | null>;
