import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import type { ViewerHandle as DOMViewerHandle } from 'mermaid-viewer/core';
import type { ViewerError, ViewerReady } from './types';

import 'mermaid-viewer/style.css';

export interface ViewerEmit {
  (event: 'ready', result: ViewerReady): void;
  (event: 'error', error: ViewerError): void;
  (event: 'open'): void;
  (event: 'close'): void;
}

/**
 * Shared lifecycle of both components; they differ only in the `mountViewer` entry they import.
 */
export const useViewer = <Options extends object>(
  props: Options,
  emit: ViewerEmit,
  mountViewer: (host: HTMLElement, options: Options) => DOMViewerHandle<Options>,
) => {
  const host = ref<HTMLElement | null>(null);
  let instance: DOMViewerHandle<Options> | undefined;
  const controller = new AbortController();

  /**
   * Core re-renders on source, renderer or config content changes (or a new config after a failed
   * render); UI-only changes do not request a diagram render.
   */
  const stopWatching = watch(
    () => ({ ...props }),
    (options) => instance?.update(options),
    { deep: true },
  );

  onMounted(() => {
    if (!host.value) return;

    const element = host.value;
    const options = { signal: controller.signal };

    element.addEventListener(
      'mermaid-viewer:ready',
      (event) => emit('ready', (event as CustomEvent<ViewerReady>).detail),
      options,
    );
    element.addEventListener(
      'mermaid-viewer:error',
      (event) => emit('error', (event as CustomEvent<ViewerError>).detail),
      options,
    );
    element.addEventListener('mermaid-viewer:open', () => emit('open'), options);
    element.addEventListener('mermaid-viewer:close', () => emit('close'), options);

    instance = mountViewer(element, { ...props });
  });

  onBeforeUnmount(() => {
    stopWatching();
    controller.abort();
    instance?.destroy();
    instance = undefined;
  });

  return {
    host,
    expose: {
      open: () => instance?.open(),
      close: () => instance?.close(),
      reset: () => instance?.reset(),
    },
  };
};
