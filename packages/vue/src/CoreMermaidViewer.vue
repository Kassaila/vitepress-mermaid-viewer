<script setup lang="ts" generic="Config = RendererConfig">
import { mountViewer } from 'mermaid-viewer/core';
import { useViewer } from './use-viewer';
import type { CoreMermaidViewerProps, RendererConfig, ViewerError, ViewerReady } from './types';

const props = withDefaults(defineProps<CoreMermaidViewerProps<Config>>(), {
  appearance: 'light',
  openOnDiagramClick: true,
});
const emit = defineEmits<{
  ready: [result: ViewerReady];
  error: [error: ViewerError];
  open: [];
  close: [];
}>();
const { host, expose } = useViewer(props, emit, mountViewer);

defineExpose(expose);
</script>

<template>
  <div ref="host" class="mv-host" />
</template>
