import type { ExternalDiagramDefinition, MermaidConfig } from 'mermaid';
import type { RenderContext, RenderOutput, ViewerRenderer } from './renderer';

let queue: Promise<void> = Promise.resolve();
let nextRenderId = 0;

const enqueue = <T>(operation: () => Promise<T>): Promise<T> => {
  const result = queue.then(operation);

  queue = result.then(
    () => undefined,
    () => undefined,
  );

  return result;
};

const loadMermaid = async () => {
  const { default: mermaid } = await import('mermaid');

  /**
   * Disable Mermaid's window.load handler before awaiting any registration/render work.
   */
  mermaid.startOnLoad = false;

  return mermaid;
};

/**
 * Browser setup API. Call before mounting components that use external diagram definitions.
 */
export const registerExternalDiagrams = (diagrams: ExternalDiagramDefinition[]): Promise<void> =>
  enqueue(async () => {
    const mermaid = await loadMermaid();

    mermaid.initialize({ startOnLoad: false });
    await mermaid.registerExternalDiagrams?.(diagrams);
  });

/**
 * The default renderer of `mermaid-viewer`. Serialized because Mermaid configuration is shared by
 * all instances; renders with `securityLevel: 'strict'` and the `default` theme unless `config`
 * overrides them.
 */
export const mermaidRenderer = ((
  source: string,
  { config, document: doc, isCurrent }: RenderContext<MermaidConfig>,
): Promise<RenderOutput | null> =>
  enqueue(async () => {
    if (!isCurrent()) return null;

    const mermaid = await loadMermaid();

    if (!isCurrent()) return null;

    const container = doc.createElement('div');

    container.dataset.mermaidViewerStaging = '';
    container.style.cssText =
      'position:absolute;left:-10000px;top:0;visibility:hidden;pointer-events:none;width:100%;';

    doc.body.appendChild(container);

    try {
      mermaid.initialize({
        securityLevel: 'strict',
        theme: 'default',
        ...config,
        startOnLoad: false,
        suppressErrorRendering: true,
      });

      let id: string;

      do {
        id = `mv-${++nextRenderId}`;
      } while (doc.getElementById(id) || doc.getElementById(`d${id}`));

      const { svg, bindFunctions } = await mermaid.render(id, source, container);

      return { svg, bindFunctions };
    } finally {
      container.remove();
    }
  })) satisfies ViewerRenderer<MermaidConfig>;
