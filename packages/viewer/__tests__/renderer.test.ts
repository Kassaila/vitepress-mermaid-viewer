import { afterEach, describe, expect, it, vi } from 'vitest';
import { mountViewer as mountCore } from '../src/core';
import type { RenderOutput, ViewerRenderer } from '../src/core';
import { flushPromises } from './helpers/setup';

const { mermaidRenderer } = vi.hoisted(() => ({
  mermaidRenderer: vi.fn(() => Promise.resolve({ svg: '<svg>mermaid</svg>' })),
}));

vi.mock('../src/mermaid', () => ({ mermaidRenderer }));

const { mountViewer } = await import('../src/index');

const handles: Array<{ destroy(): void }> = [];

const createHost = () => {
  const host = document.createElement('div');
  const ready = vi.fn();
  const error = vi.fn();

  document.body.append(host);
  host.addEventListener('mermaid-viewer:ready', ready);
  host.addEventListener('mermaid-viewer:error', error);

  return { host, ready, error };
};

const mount = async (renderer: ViewerRenderer, config?: Record<string, unknown>) => {
  const { host, ready, error } = createHost();
  const handle = mountCore(host, { source: 'A', config, renderer });

  handles.push(handle);
  await flushPromises();

  return { host, handle, ready, error, figure: host.querySelector('figure')! };
};

afterEach(() => {
  for (const handle of handles.splice(0)) handle.destroy();

  document.body.replaceChildren();
  mermaidRenderer.mockClear();
});

describe('custom renderer', () => {
  it('commits synchronous output and passes config, document and isCurrent', async () => {
    const bindFunctions = vi.fn();
    const renderer = vi.fn<ViewerRenderer>(() => ({ svg: '<svg>sync</svg>', bindFunctions }));
    const { host, ready, figure } = await mount(renderer, { theme: 'x' });

    expect(renderer).toHaveBeenCalledWith('A', {
      config: { theme: 'x' },
      document,
      isCurrent: expect.any(Function),
    });
    expect(renderer.mock.calls[0][1].isCurrent()).toBe(true);
    expect(host.querySelector('svg')?.textContent).toBe('sync');
    expect(bindFunctions).toHaveBeenCalledWith(figure);
    expect(ready.mock.calls[0][0].detail).toEqual({ source: 'A', svg: '<svg>sync</svg>' });
  });

  it('passes a frozen empty config when none is given', async () => {
    const renderer = vi.fn<ViewerRenderer>(() => ({ svg: '<svg />' }));

    await mount(renderer);

    expect(renderer.mock.calls[0][1].config).toEqual({});
    expect(Object.isFrozen(renderer.mock.calls[0][1].config)).toBe(true);
  });

  it('discards a null result without committing or reporting', async () => {
    const { host, ready, error, figure } = await mount(() => null);

    expect(host.querySelector('svg')).toBeNull();
    expect(ready).not.toHaveBeenCalled();
    expect(error).not.toHaveBeenCalled();
    expect(figure.getAttribute('aria-busy')).toBe('true');
  });

  it.each<[string, ViewerRenderer]>([
    [
      'a synchronous exception',
      () => {
        throw new Error('sync failure');
      },
    ],
    ['a rejected promise', () => Promise.reject(new Error('async failure'))],
    ['output without inline SVG', () => ({ svg: '<div>not svg</div>' })],
    ['iframe output', () => ({ svg: '<svg></svg><iframe></iframe>' })],
  ])('reports %s as a render error', async (_name, renderer) => {
    const { host, error } = await mount(renderer);

    expect(host.querySelector('[role="alert"]')).not.toBeNull();
    expect(host.querySelector('iframe')).toBeNull();
    expect(error.mock.calls[0][0].detail).toMatchObject({ stage: 'render', retainedSvg: false });
  });

  it('keeps the last SVG when a later render fails', async () => {
    const { host, handle, error } = await mount(() => ({ svg: '<svg>first</svg>' }));

    handle.update({
      source: 'B',
      renderer: () => {
        throw new Error('broken');
      },
    });
    await flushPromises();

    expect(host.querySelector('svg')?.textContent).toBe('first');
    expect(error.mock.calls[0][0].detail).toMatchObject({ stage: 'render', retainedSvg: true });
  });

  it('re-renders when the renderer is replaced and not when it is kept', async () => {
    const first = vi.fn<ViewerRenderer>(() => ({ svg: '<svg>first</svg>' }));
    const second = vi.fn<ViewerRenderer>(() => ({ svg: '<svg>second</svg>' }));
    const { host, handle } = await mount(first);

    handle.update({ source: 'A', renderer: first, appearance: 'dark' });
    await flushPromises();
    expect(first).toHaveBeenCalledTimes(1);

    handle.update({ source: 'A', renderer: second });
    await flushPromises();
    expect(second).toHaveBeenCalledTimes(1);
    expect(host.querySelector('svg')?.textContent).toBe('second');
  });

  it('ignores a stale asynchronous result', async () => {
    let finish!: (value: RenderOutput) => void;
    const slow: ViewerRenderer = () =>
      new Promise((resolve) => {
        finish = resolve;
      });
    const { host, handle, ready } = await mount(slow);

    handle.update({ source: 'B', renderer: () => ({ svg: '<svg>fresh</svg>' }) });
    await flushPromises();
    finish({ svg: '<svg>stale</svg>' });
    await flushPromises();

    expect(host.querySelector('svg')?.textContent).toBe('fresh');
    expect(ready).toHaveBeenCalledTimes(1);
  });

  it('requires a renderer in the core entry', () => {
    const { host } = createHost();

    expect(() => mountCore(host, { source: 'A' } as never)).toThrow(
      'mountViewer from mermaid-viewer/core requires a renderer',
    );
    expect(host.childNodes).toHaveLength(0);
  });

  it('rejects an update without a renderer in the core entry', async () => {
    const { handle } = await mount(() => ({ svg: '<svg />' }));

    expect(() => handle.update({ source: 'B' } as never)).toThrow('requires a renderer');
  });
});

describe('mermaid-viewer entry', () => {
  it('renders with Mermaid by default', async () => {
    const { host } = createHost();

    handles.push(mountViewer(host, { source: 'A', config: { theme: 'dark' } }));
    await flushPromises();

    expect(mermaidRenderer).toHaveBeenCalledWith(
      'A',
      expect.objectContaining({ config: { theme: 'dark' } }),
    );
    expect(host.querySelector('svg')?.textContent).toBe('mermaid');
  });

  it('uses a custom renderer instead of Mermaid', async () => {
    const { host } = createHost();
    const renderer: ViewerRenderer<{ scale: number }> = (_source, { config }) => ({
      svg: `<svg>${config.scale}</svg>`,
    });

    handles.push(mountViewer(host, { source: 'A', config: { scale: 2 }, renderer }));
    await flushPromises();

    expect(mermaidRenderer).not.toHaveBeenCalled();
    expect(host.querySelector('svg')?.textContent).toBe('2');
  });
});
