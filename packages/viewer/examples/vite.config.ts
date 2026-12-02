import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    rolldownOptions: {
      input: {
        main: new URL('index.html', import.meta.url).pathname,
        pele: new URL('pele.html', import.meta.url).pathname,
      },
    },
  },
  optimizeDeps: {
    include: [
      'mermaid > @braintree/sanitize-url',
      'mermaid > dayjs',
      'mermaid > cytoscape-cose-bilkent',
      'mermaid > cytoscape',
    ],
  },
});
