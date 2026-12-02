import { describe, it, expect, vi } from 'vitest';
import { resolveConfig } from 'vite';
import { MermaidPlugin } from '../src/vite-plugin';

const createPlugin = (config?: Parameters<typeof MermaidPlugin>[0]) => {
  const plugin = MermaidPlugin(config);

  return plugin as {
    name: string;
    enforce: string;
    transform: (code: string, id: string) => { code: string; map: null } | undefined;
    resolveId: (id: string) => string | undefined;
    configResolved: (config: { root: string; vitepress?: { root: string } }) => void;
    load: (this: unknown, id: string) => Promise<string | undefined>;
  };
};

const readConfig = async (plugin: ReturnType<typeof createPlugin>) => {
  const result = await plugin.load('\0virtual:mermaid-config');

  return JSON.parse(result!.replace('export default ', '').replace(/;$/, '')) as Record<
    string,
    unknown
  >;
};

const VITEPRESS_ENTRY_ID = '/node_modules/vitepress/dist/client/app/index.js';

const MOCK_VITEPRESS_CODE = [
  "import { createApp } from 'vue';",
  'function setup(app) {',
  "  app.component('Content', Content);",
  '}',
].join('\n');

describe('MermaidPlugin', () => {
  it('has correct name and enforce', () => {
    const plugin = createPlugin();

    expect(plugin.name).toBe('vitepress-mermaid-viewer');
    expect(plugin.enforce).toBe('post');
  });

  it('prebundles Mermaid while preserving existing dependency includes', async () => {
    const config = await resolveConfig(
      {
        configFile: false,
        plugins: [MermaidPlugin()],
        optimizeDeps: { include: ['existing-dep'] },
      },
      'serve',
    );

    expect(config.optimizeDeps.include).toContain('mermaid');
    expect(config.optimizeDeps.include).toContain('existing-dep');
  });

  describe('SSR configuration', () => {
    const packages = ['vitepress-mermaid-viewer', 'vue-mermaid-viewer', 'mermaid-viewer'];

    it('keeps all viewer packages in the SSR bundle', async () => {
      const config = await resolveConfig(
        { configFile: false, plugins: [MermaidPlugin()] },
        'build',
      );

      expect(config.ssr.noExternal).toEqual(packages);
    });

    it.each([
      { noExternal: 'existing-dep', expected: ['existing-dep', ...packages] },
      { noExternal: /^existing-/, expected: [/^existing-/, ...packages] },
      {
        noExternal: ['existing-dep', /^other-/],
        expected: ['existing-dep', /^other-/, ...packages],
      },
      { noExternal: true as const, expected: true },
    ])('preserves existing ssr.noExternal: $noExternal', async ({ noExternal, expected }) => {
      const config = await resolveConfig(
        {
          configFile: false,
          plugins: [MermaidPlugin()],
          ssr: { noExternal, external: ['other-external-dep'], target: 'node' },
        },
        'build',
      );

      expect(config.ssr.noExternal).toEqual(expected);
      expect(config.ssr.external).toContain('other-external-dep');
      expect(config.ssr.target).toBe('node');
    });
  });

  describe('transform', () => {
    it('injects imports and component registration for VitePress client entry', () => {
      const plugin = createPlugin();
      const result = plugin.transform(MOCK_VITEPRESS_CODE, VITEPRESS_ENTRY_ID);

      expect(result).toBeDefined();
      expect(result!.code).toContain("import 'vitepress-mermaid-viewer/style.css';");
      expect(result!.code).toContain("import Mermaid from 'vitepress-mermaid-viewer/Mermaid';");
      expect(result!.code).toContain('app.component("Mermaid", Mermaid);');
      expect(result!.code.split('\n').indexOf('  app.component("Mermaid", Mermaid);')).toBe(4);
    });

    it('fails loudly when the VitePress entry has no component registration', () => {
      const plugin = createPlugin();

      expect(() => plugin.transform('export const x = 1;', VITEPRESS_ENTRY_ID)).toThrow(
        /no app\.component\(\) call found/,
      );
    });

    it('returns undefined for non-VitePress files', () => {
      const plugin = createPlugin();
      const result = plugin.transform('const x = 1;', '/src/main.ts');

      expect(result).toBeUndefined();
    });
  });

  describe('resolveId', () => {
    it('resolves virtual:mermaid-config', () => {
      const plugin = createPlugin();

      expect(plugin.resolveId('virtual:mermaid-config')).toBe('\0virtual:mermaid-config');
    });

    it('returns undefined for other ids', () => {
      const plugin = createPlugin();

      expect(plugin.resolveId('some-other-module')).toBeUndefined();
    });
  });

  describe('load', () => {
    it('serves config JSON for resolved virtual module', async () => {
      const plugin = createPlugin();

      await expect(plugin.load('\0virtual:mermaid-config')).resolves.toContain('export default');
      expect(await readConfig(plugin)).toEqual({
        securityLevel: 'loose',
        startOnLoad: false,
        download: true,
        downloadPng: true,
        customRenderer: false,
      });
    });

    it('returns undefined for other ids', async () => {
      const plugin = createPlugin();

      await expect(plugin.load('some-other-id')).resolves.toBeUndefined();
    });

    it('merges user config with defaults', async () => {
      const config = await readConfig(createPlugin({ theme: 'dark' }));

      expect(config.theme).toBe('dark');
      expect(config.securityLevel).toBe('loose');
      expect(config.startOnLoad).toBe(false);
    });

    it('serves Mermaid as the default renderer', async () => {
      const plugin = createPlugin();

      expect(plugin.resolveId('virtual:mermaid-renderer')).toBe('\0virtual:mermaid-renderer');
      await expect(plugin.load('\0virtual:mermaid-renderer')).resolves.toBe(
        "export { default } from 'vitepress-mermaid-viewer/mermaid-renderer';",
      );
    });
  });

  describe('custom renderer', () => {
    const options = { renderer: './theme/pele.ts', look: 'handDrawn' } as const;

    it('re-exports the module resolved from the VitePress root', async () => {
      const plugin = createPlugin(options);
      const resolve = vi.fn((id: string) => Promise.resolve({ id: `${id}?resolved` }));

      plugin.configResolved({ root: '/site/src', vitepress: { root: '/site' } });

      const code = await plugin.load.call({ resolve }, '\0virtual:mermaid-renderer');

      expect(resolve).toHaveBeenCalledWith(
        expect.stringMatching(/[\\/]site[\\/]theme[\\/]pele\.ts$/),
        expect.stringMatching(/[\\/]site[\\/]index\.md$/),
        { skipSelf: true },
      );
      expect(code).toMatch(/^export \{ default \} from ".*pele\.ts\?resolved";$/);
    });

    it.each([
      ['.vitepress/pele.ts', /[\\/]site[\\/]\.vitepress[\\/]pele\.ts$/],
      ['/abs/theme/pele.ts', /^([A-Z]:)?[\\/]abs[\\/]theme[\\/]pele\.ts$/],
    ])('resolves the path %s against the VitePress root', async (renderer, expected) => {
      const plugin = createPlugin({ renderer });
      const resolve = vi.fn((id: string) => Promise.resolve({ id }));

      plugin.configResolved({ root: '/site/src', vitepress: { root: '/site' } });

      await plugin.load.call({ resolve }, '\0virtual:mermaid-renderer');

      expect(resolve.mock.calls[0]?.[0]).toMatch(expected);
    });

    it('keeps a package renderer a bare import and prebundles it', async () => {
      const plugin = createPlugin({ renderer: 'my-renderer/pele' });
      const resolve = vi.fn(() => Promise.resolve({ id: '/node_modules/my-renderer/pele.js' }));

      const code = await plugin.load.call({ resolve }, '\0virtual:mermaid-renderer');

      expect(resolve.mock.calls[0]).toContain('my-renderer/pele');
      expect(code).toBe('export { default } from "my-renderer/pele";');

      const config = await resolveConfig(
        { configFile: false, plugins: [MermaidPlugin({ renderer: 'my-renderer/pele' })] },
        'serve',
      );

      expect(config.optimizeDeps.include).toContain('my-renderer/pele');
      expect(config.optimizeDeps.include).not.toContain('mermaid');
    });

    it('fails the build when the module cannot be resolved', async () => {
      const plugin = createPlugin(options);
      const resolve = vi.fn(() => Promise.resolve(null));

      await expect(plugin.load.call({ resolve }, '\0virtual:mermaid-renderer')).rejects.toThrow(
        'Cannot resolve mermaid.renderer "./theme/pele.ts"',
      );
    });

    it('keeps Mermaid defaults and the module path out of the client config', async () => {
      const config = await readConfig(createPlugin(options));

      expect(config).toEqual({
        look: 'handDrawn',
        download: true,
        downloadPng: true,
        customRenderer: true,
      });
    });

    it('does not prebundle Mermaid', async () => {
      const config = await resolveConfig(
        { configFile: false, plugins: [MermaidPlugin(options)] },
        'serve',
      );

      expect(config.optimizeDeps.include ?? []).not.toContain('mermaid');
    });
  });
});
