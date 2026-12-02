import { emitViewerEvent } from './events';
import { applyPresentation, getLabels } from './presentation';
import type { RenderOutput, ViewerRenderer } from './renderer';
import { createTrigger } from './trigger';
import type { ViewerHandle, ViewerOptions } from './types';

const EMPTY_CONFIG = Object.freeze({});

const MAX_CONFIG_DEPTH = 32;

const isPlainObject = (value: unknown): value is Record<string, unknown> => {
  if (value === null || typeof value !== 'object') return false;

  const proto = Object.getPrototypeOf(value);

  return proto === Object.prototype || proto === null;
};

/**
 * Structural equality for plain JSON-like data. Anything else (functions, RegExp, Map, class
 * instances) is equal only by identity, so replacing it requests a render.
 */
const sameValue = (a: unknown, b: unknown, depth = 0): boolean => {
  if (Object.is(a, b)) return true;

  if (depth > MAX_CONFIG_DEPTH) return false;

  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((item, index) => sameValue(item, b[index], depth + 1));
  }

  if (!isPlainObject(a) || !isPlainObject(b)) return false;

  const keys = Object.keys(a);

  return (
    keys.length === Object.keys(b).length &&
    keys.every((key) => Object.hasOwn(b, key) && sameValue(a[key], b[key], depth + 1))
  );
};

/**
 * Framework templates often recreate equal config objects; only a content change requests a render.
 */
const sameConfig = (a: unknown, b: unknown) => sameValue(a ?? EMPTY_CONFIG, b ?? EMPTY_CONFIG);

const MISSING_RENDERER = 'mountViewer from mermaid-viewer/core requires a renderer';

/**
 * The caller owns the empty host; this instance owns only its child figure and dialog.
 * Entries wrap this with their default renderer: Mermaid in `mermaid-viewer`, none in `core`.
 */
export const mountWithRenderer = <Config>(
  host: HTMLElement,
  initialOptions: ViewerOptions<Config>,
  defaultRenderer?: ViewerRenderer<Config>,
): ViewerHandle<ViewerOptions<Config>> => {
  if (host.childNodes.length) {
    throw new Error('mountViewer requires an empty, dedicated host');
  }

  const getRenderer = ({ renderer }: ViewerOptions<Config>) => {
    const resolved = renderer ?? defaultRenderer;

    if (!resolved) throw new Error(MISSING_RENDERER);

    return resolved;
  };

  getRenderer(initialOptions);

  const chart = host.ownerDocument.createElement('figure');
  let options = initialOptions;
  let committed: (RenderOutput & { source: string }) | null = null;
  let error: string | null = null;
  let pending = true;
  let disposed = false;
  let renderFailed = false;
  let revision = 0;
  let imageCleanup = () => {};

  chart.className = 'mv-root mv-diagram';

  host.append(chart);

  const trigger = createTrigger(
    chart,
    host,
    () => (pending || !committed ? null : { ...committed, element: chart.querySelector('svg') }),
    options,
  );

  const refreshUI = () => {
    const labels = getLabels(options);

    applyPresentation(chart, options);
    chart.classList.toggle('mv-diagram--loading', pending);
    chart.classList.toggle('mv-diagram--error', Boolean(error));
    chart.removeAttribute('aria-busy');

    /**
     * These state attributes are owned by the source renderer, not the trigger controller.
     */
    if (chart.getAttribute('role') === 'alert') chart.removeAttribute('role');

    if (
      pending ||
      error ||
      chart.getAttribute('aria-label') === labels.loading ||
      chart.getAttribute('aria-label') === labels.error
    ) {
      chart.removeAttribute('aria-label');
    }

    trigger.update(options);

    if (pending) {
      chart.setAttribute('aria-busy', 'true');
      chart.setAttribute('aria-label', labels.loading);
    } else if (error) {
      const message = host.ownerDocument.createElement('p');
      const details = host.ownerDocument.createElement('details');
      const summary = host.ownerDocument.createElement('summary');
      const source = host.ownerDocument.createElement('pre');

      message.textContent = `${labels.error}: ${error}`;
      summary.textContent = labels.errorSource;
      source.textContent = options.source;

      details.append(summary, source);
      chart.replaceChildren(message, details);
      chart.setAttribute('role', 'alert');
      chart.setAttribute('aria-label', labels.error);
    }
  };

  const renderChart = async (refreshImages = true) => {
    const currentRevision = ++revision;
    const current = () => !disposed && revision === currentRevision;
    const { source } = options;
    const config = (options.config ?? EMPTY_CONFIG) as Readonly<Config>;
    const renderer = getRenderer(options);
    const height = committed ? chart.offsetHeight : 0;

    imageCleanup();
    trigger.close();

    if (!current()) return;

    pending = true;
    error = null;

    if (!committed) chart.replaceChildren();

    if (height) chart.style.minHeight = `${height}px`;

    refreshUI();

    try {
      const result = await renderer(source, {
        config,
        document: host.ownerDocument,
        isCurrent: current,
      });

      if (!result || !current()) return;

      const template = host.ownerDocument.createElement('template');

      template.innerHTML = result.svg;

      if (!template.content.querySelector('svg') || template.content.querySelector('iframe')) {
        throw new Error(
          'The renderer must return inline SVG; sandbox/iframe output is unsupported',
        );
      }

      chart.replaceChildren(template.content);

      committed = { ...result, source };
      pending = false;
      renderFailed = false;

      chart.style.removeProperty('min-height');
      refreshUI();
      result.bindFunctions?.(chart);

      if (!current()) return;

      emitViewerEvent(host, 'mermaid-viewer:ready', { source, svg: result.svg });

      if (!current()) return;

      const images = refreshImages
        ? [...chart.querySelectorAll('img')].filter((image) => !image.complete)
        : [];

      if (images.length) {
        const controller = new AbortController();
        let remaining = images.length;
        const onSettled = () => {
          if (--remaining === 0) {
            controller.abort();

            if (current()) void renderChart(false);
          }
        };

        imageCleanup = () => controller.abort();

        for (const image of images) {
          image.addEventListener('load', onSettled, { once: true, signal: controller.signal });
          image.addEventListener('error', onSettled, { once: true, signal: controller.signal });
        }
      }
    } catch (cause) {
      if (!current()) return;

      pending = false;
      renderFailed = true;
      error = committed ? null : cause instanceof Error ? cause.message : String(cause);

      chart.style.removeProperty('min-height');
      refreshUI();
      emitViewerEvent(host, 'mermaid-viewer:error', {
        stage: 'render',
        cause,
        retainedSvg: Boolean(committed),
      });
    }
  };

  void renderChart();

  return {
    update(nextOptions) {
      if (disposed) return;

      const nextRenderer = getRenderer(nextOptions);

      /**
       * After a failed render, a replaced config object is a retry even with equal content.
       */
      const configReplaced = options.config !== nextOptions.config;
      const needsRender =
        options.source !== nextOptions.source ||
        getRenderer(options) !== nextRenderer ||
        (configReplaced && (renderFailed || !sameConfig(options.config, nextOptions.config)));

      options = nextOptions;

      if (needsRender) void renderChart();
      else refreshUI();
    },
    open: trigger.open,
    close: () => trigger.close(),
    reset: trigger.reset,
    destroy() {
      if (disposed) return;

      disposed = true;
      revision++;
      imageCleanup();
      trigger.destroy();
      chart.remove();

      committed = null;
    },
  };
};
