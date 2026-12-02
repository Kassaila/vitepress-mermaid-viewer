import { afterEach, describe, expect, it, vi } from 'vitest';
import { downloadFilePng } from '../src/helpers/export';

const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="50"></svg>';

class ImmediateImage {
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;

  set src(_value: string) {
    queueMicrotask(() => this.onload?.());
  }

  removeAttribute() {}
}

const stubCanvas = () => {
  const ctx = { fillStyle: '', fillRect: vi.fn(), scale: vi.fn(), drawImage: vi.fn() };

  vi.stubGlobal('Image', ImmediateImage);
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
    ctx as unknown as CanvasRenderingContext2D,
  );
  vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue('data:image/png;base64,');
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

  return ctx;
};

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('downloadFilePng', () => {
  it('reports an error when SVG dimensions are unknown', () => {
    const onDone = vi.fn();

    downloadFilePng('<svg xmlns="http://www.w3.org/2000/svg"></svg>', 'x', onDone);

    expect(onDone).toHaveBeenCalledWith(expect.any(Error));
  });

  it.each([
    { background: undefined, expected: '#ffffff' },
    { background: 'rgb(27, 27, 31)', expected: 'rgb(27, 27, 31)' },
  ])('fills the canvas with $expected', async ({ background, expected }) => {
    const ctx = stubCanvas();
    const onDone = vi.fn();

    downloadFilePng(SVG, 'x', onDone, background);
    await Promise.resolve();

    expect(ctx.fillStyle).toBe(expected);
    expect(onDone).toHaveBeenCalledWith(undefined);
  });
});
