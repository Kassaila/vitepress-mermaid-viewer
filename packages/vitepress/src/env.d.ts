declare module 'virtual:mermaid-config' {
  // eslint-disable-next-line @typescript-eslint/consistent-type-imports -- internal type reference inside an ambient module
  const config: import('./vite-plugin').MermaidClientConfig;

  export default config;
}

declare module 'virtual:mermaid-renderer' {
  // eslint-disable-next-line @typescript-eslint/consistent-type-imports -- internal type reference inside an ambient module
  const renderer: import('vue-mermaid-viewer/core').ViewerRenderer;

  export default renderer;
}
