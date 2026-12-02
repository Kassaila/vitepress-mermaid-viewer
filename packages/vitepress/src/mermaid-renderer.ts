/**
 * @internal Default of `virtual:mermaid-renderer`. A separate entry keeps Mermaid out of the
 * build when `mermaid.renderer` is set, and resolves from the site root like `./Mermaid`.
 */
export { mermaidRenderer as default } from 'vue-mermaid-viewer/mermaid';
