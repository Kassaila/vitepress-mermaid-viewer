<script setup lang="ts" generic="Config = MermaidConfig">
import type { MermaidConfig } from 'mermaid';
import { mountViewer } from 'mermaid-viewer';
import type { ViewerHandle as DOMViewerHandle, ViewerOptions } from 'mermaid-viewer';
import { useViewer } from './use-viewer';
import type { ViewerError, ViewerReady } from './types';

const props = withDefaults(defineProps<ViewerOptions<Config>>(), {
  appearance: 'light',
  openOnDiagramClick: true,
});
const emit = defineEmits<{
  ready: [result: ViewerReady];
  error: [error: ViewerError];
  open: [];
  close: [];
}>();

/**
 * Renders with Mermaid unless `renderer` is set. The DOM entry's overloads tie `config` to
 * `renderer`; the props already carry that link through `Config`.
 */
const { host, expose } = useViewer(
  props,
  emit,
  mountViewer as unknown as (
    element: HTMLElement,
    options: typeof props,
  ) => DOMViewerHandle<typeof props>,
);

defineExpose(expose);
</script>

<template>
  <div ref="host" class="mv-host" />
</template>
