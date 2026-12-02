import type { Plugin } from 'vitepress';
import type { MermaidConfig } from 'mermaid';
import type { ViewerCustomization } from 'vue-mermaid-viewer';

export interface MermaidPluginOptions extends MermaidConfig {
  download?: boolean;
  downloadPng?: boolean;
  viewer?: ViewerCustomization;
}

const DEFAULT_CONFIG: MermaidConfig = {
  securityLevel: 'loose',
  startOnLoad: false,
};

export const MermaidPlugin = (inlineConfig?: MermaidPluginOptions): Plugin => {
  const { download, downloadPng, viewer, ...mermaidConfig } = inlineConfig ?? {};

  const config = {
    ...DEFAULT_CONFIG,
    ...mermaidConfig,
    download: download ?? true,
    downloadPng: downloadPng ?? true,
    ...(viewer ? { viewer } : {}),
  };

  const virtualModuleId = 'virtual:mermaid-config';
  const resolvedVirtualModuleId = '\0' + virtualModuleId;

  return {
    name: 'vitepress-mermaid-viewer',
    enforce: 'post',

    config() {
      return {
        optimizeDeps: {
          include: ['mermaid'],
        },
        ssr: {
          noExternal: ['vitepress-mermaid-viewer', 'vue-mermaid-viewer', 'mermaid-viewer'],
        },
      };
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
      if (id === virtualModuleId) {
        return resolvedVirtualModuleId;
      }
    },

    load(id: string) {
      if (id === resolvedVirtualModuleId) {
        return `export default ${JSON.stringify(config)};`;
      }
    },
  };
};
