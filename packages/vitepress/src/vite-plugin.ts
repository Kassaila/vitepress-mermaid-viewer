import { isAbsolute, join, resolve } from 'node:path';
import type { Plugin } from 'vitepress';
import type { MermaidConfig } from 'mermaid';
import type { ViewerCustomization } from 'vue-mermaid-viewer';

export interface MermaidPluginOptions extends MermaidConfig {
  download?: boolean;
  downloadPng?: boolean;
  viewer?: ViewerCustomization;
  /**
   * Experimental. Module whose `export default` is a `ViewerRenderer`, replacing Mermaid: a path
   * relative to the VitePress root (the folder with `.vitepress`) starting with `.`, an absolute
   * path or a package.
   * The other options of `mermaid` reach the renderer as `context.config`, without Mermaid
   * defaults (`securityLevel`, dark theme, `mermaidTheme`).
   */
  renderer?: string;
}

/**
 * Shape of `virtual:mermaid-config`.
 */
export type MermaidClientConfig = Omit<MermaidPluginOptions, 'renderer'> & {
  customRenderer: boolean;
};

const DEFAULT_CONFIG: MermaidConfig = {
  securityLevel: 'loose',
  startOnLoad: false,
};

const CONFIG_ID = 'virtual:mermaid-config';
const RENDERER_ID = 'virtual:mermaid-renderer';
const DEFAULT_RENDERER_MODULE = 'vitepress-mermaid-viewer/mermaid-renderer';

/**
 * npm package names cannot start with `.`, so `.vitepress/x.ts` and `./x.ts` are paths.
 */
const isPathLike = (specifier: string) => specifier.startsWith('.') || isAbsolute(specifier);

export const MermaidPlugin = (inlineConfig?: MermaidPluginOptions): Plugin => {
  const { download, downloadPng, viewer, renderer, ...rendererConfig } = inlineConfig ?? {};
  const customRenderer = Boolean(renderer);
  const rendererPackage = renderer && !isPathLike(renderer) ? renderer : undefined;

  const config: MermaidClientConfig = {
    ...(customRenderer ? {} : DEFAULT_CONFIG),
    ...rendererConfig,
    download: download ?? true,
    downloadPng: downloadPng ?? true,
    ...(viewer ? { viewer } : {}),
    customRenderer,
  };

  let root = process.cwd();

  return {
    name: 'vitepress-mermaid-viewer',
    enforce: 'post',

    config() {
      return {
        ...(customRenderer
          ? rendererPackage
            ? { optimizeDeps: { include: [rendererPackage] } }
            : {}
          : { optimizeDeps: { include: ['mermaid'] } }),
        ssr: {
          noExternal: ['vitepress-mermaid-viewer', 'vue-mermaid-viewer', 'mermaid-viewer'],
        },
      };
    },

    configResolved(resolved) {
      /**
       * VitePress sets Vite's root to `srcDir`; renderer paths follow the site root instead.
       */
      root = (resolved as { vitepress?: { root?: string } }).vitepress?.root ?? resolved.root;
    },

    transform(code: string, id: string) {
      if (id.includes('vitepress/dist/client/app/index.js')) {
        const lines = code.split('\n');
        const componentLineIdx = lines.findIndex((line) => line.includes('app.component'));

        if (componentLineIdx === -1) {
          throw new Error(
            '[vitepress-mermaid-viewer] Unable to register <Mermaid>: no app.component() call found ' +
              'in the VitePress client entry. This VitePress version is unsupported.',
          );
        }

        lines.splice(componentLineIdx, 0, '  app.component("Mermaid", Mermaid);');
        lines.unshift(
          `import 'vitepress-mermaid-viewer/style.css';`,
          `import Mermaid from 'vitepress-mermaid-viewer/Mermaid';`,
        );

        return {
          code: lines.join('\n'),
          map: null,
        };
      }
    },

    resolveId(id: string) {
      if (id === CONFIG_ID || id === RENDERER_ID) return `\0${id}`;
    },

    async load(id: string) {
      if (id === `\0${CONFIG_ID}`) {
        return `export default ${JSON.stringify(config)};`;
      }

      if (id === `\0${RENDERER_ID}`) {
        if (!renderer) return `export { default } from '${DEFAULT_RENDERER_MODULE}';`;

        const resolved = await this.resolve(
          rendererPackage ?? resolve(root, renderer),
          join(root, 'index.md'),
          { skipSelf: true },
        );

        if (!resolved) {
          throw new Error(
            `[vitepress-mermaid-viewer] Cannot resolve mermaid.renderer "${renderer}" from ${root}.`,
          );
        }

        /**
         * A package stays a bare import so that Vite serves its pre-bundled copy in dev.
         */
        return `export { default } from ${JSON.stringify(rendererPackage ?? resolved.id)};`;
      }
    },
  };
};
