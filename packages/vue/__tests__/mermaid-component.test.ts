import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { enableAutoUnmount, mount } from '@vue/test-utils';
import MermaidViewer from '../src/MermaidViewer.vue';
import CoreMermaidViewer from '../src/CoreMermaidViewer.vue';
import type { ViewerRenderer } from '../src/types';
import { flushPromises } from './helpers/setup';

const { mountViewer, mountCoreViewer, handle } = vi.hoisted(() => ({
  mountViewer: vi.fn(),
  mountCoreViewer: vi.fn(),
  handle: { update: vi.fn(), open: vi.fn(), close: vi.fn(), reset: vi.fn(), destroy: vi.fn() },
}));

vi.mock('mermaid-viewer', () => ({
  mountViewer,
}));
vi.mock('mermaid-viewer/core', () => ({
  mountViewer: mountCoreViewer,
}));
enableAutoUnmount(afterEach);
beforeEach(() => {
  vi.clearAllMocks();
  mountViewer.mockReturnValue(handle);
  mountCoreViewer.mockReturnValue(handle);
});

const first: ViewerRenderer = () => ({ svg: '<svg>first</svg>' });
const second: ViewerRenderer = () => ({ svg: '<svg>second</svg>' });

describe('Vue lifecycle adapter', () => {
  it('hands an empty host and raw props to the DOM viewer while forwarding attributes', () => {
    const config = { theme: 'forest' as const };
    const wrapper = mount(MermaidViewer, {
      props: { source: 'graph TD; A-->B', config },
      attrs: { 'class': 'custom', 'data-test': 'diagram' },
    });

    expect(mountViewer).toHaveBeenCalledTimes(1);
    expect(mountViewer.mock.calls[0][0]).toBe(wrapper.element);
    expect(wrapper.element.children).toHaveLength(0);
    expect(mountViewer.mock.calls[0][1]).toMatchObject({
      source: 'graph TD; A-->B',
      config,
      openOnDiagramClick: true,
    });
    expect(wrapper.classes()).toContain('custom');
    expect(wrapper.attributes('data-test')).toBe('diagram');
  });

  it('forwards replacements, UI options and exposed commands', async () => {
    const wrapper = mount(MermaidViewer, { props: { source: 'A' } });

    await flushPromises();
    await wrapper.setProps({
      source: 'B',
      config: { theme: 'dark' },
      customization: { labels: { close: 'Закрыть' } },
    });
    expect(handle.update).toHaveBeenLastCalledWith(
      expect.objectContaining({ source: 'B', config: { theme: 'dark' } }),
    );
    wrapper.vm.open();
    wrapper.vm.close();
    wrapper.vm.reset();
    expect(handle.open).toHaveBeenCalledTimes(1);
    expect(handle.close).toHaveBeenCalledTimes(1);
    expect(handle.reset).toHaveBeenCalledTimes(1);
  });

  it('translates DOM events into typed Vue emits and disconnects them on unmount', async () => {
    const onReady = vi.fn();
    const wrapper = mount(MermaidViewer, { props: { source: 'A', onReady } });

    await flushPromises();
    const host = wrapper.element;
    const ready = { source: 'A', svg: '<svg/>' };
    const error = { stage: 'render', cause: new Error('failed'), retainedSvg: true };

    for (const [name, detail] of [
      ['ready', ready],
      ['error', error],
      ['open', undefined],
      ['close', undefined],
    ] as const) {
      host.dispatchEvent(new CustomEvent(`mermaid-viewer:${name}`, { detail }));
    }

    expect(wrapper.emitted('ready')).toEqual([[ready]]);
    expect(wrapper.emitted('error')).toEqual([[error]]);
    expect(wrapper.emitted('open')).toEqual([[]]);
    wrapper.unmount();
    host.dispatchEvent(new CustomEvent('mermaid-viewer:ready', { detail: ready }));
    expect(onReady).toHaveBeenCalledTimes(1);
    expect(handle.destroy).toHaveBeenCalledTimes(1);
  });

  it('destroys the runtime synchronously and ignores exposed commands after unmount', () => {
    const wrapper = mount(MermaidViewer, { props: { source: 'A' } });
    const { open, close, reset } = wrapper.vm;

    expect(mountViewer).toHaveBeenCalledTimes(1);
    wrapper.unmount();
    open();
    close();
    reset();
    expect(handle.destroy).toHaveBeenCalledTimes(1);
    expect(handle.open).not.toHaveBeenCalled();
    expect(handle.close).not.toHaveBeenCalled();
    expect(handle.reset).not.toHaveBeenCalled();
  });
});

describe('renderer prop', () => {
  it('forwards a custom renderer and its replacement to the Mermaid entry', async () => {
    const wrapper = mount(MermaidViewer, { props: { source: 'A', renderer: first } });

    expect(mountViewer.mock.calls[0][1]).toMatchObject({ source: 'A', renderer: first });
    expect(wrapper.attributes()).not.toHaveProperty('renderer');

    await wrapper.setProps({ renderer: second });
    expect(handle.update).toHaveBeenLastCalledWith(expect.objectContaining({ renderer: second }));
  });

  it('mounts the core component through mermaid-viewer/core only', async () => {
    const wrapper = mount(CoreMermaidViewer, {
      props: { source: 'A', config: { scale: 2 }, renderer: first },
    });

    expect(mountViewer).not.toHaveBeenCalled();
    expect(mountCoreViewer.mock.calls[0][0]).toBe(wrapper.element);
    expect(mountCoreViewer.mock.calls[0][1]).toMatchObject({
      source: 'A',
      config: { scale: 2 },
      renderer: first,
      openOnDiagramClick: true,
    });

    await wrapper.setProps({ renderer: second });
    expect(handle.update).toHaveBeenLastCalledWith(expect.objectContaining({ renderer: second }));

    wrapper.vm.open();
    expect(handle.open).toHaveBeenCalledTimes(1);
  });
});
