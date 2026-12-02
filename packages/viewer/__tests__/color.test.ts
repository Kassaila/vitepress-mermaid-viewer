import { afterEach, describe, expect, it, vi } from 'vitest';
import { pickPngBackground } from '../src/helpers/color';

/**
 * happy-dom has no canvas, so a fake context resolves the few colors these cases use.
 */
const COLORS: Record<string, [number, number, number, number]> = {
  '#000': [0, 0, 0, 255],
  '#fff': [255, 255, 255, 255],
  'rgb(27, 27, 31)': [27, 27, 31, 255],
  'rgb(255, 255, 255)': [255, 255, 255, 255],
  'rgb(51, 51, 51)': [51, 51, 51, 255],
  'rgb(204, 204, 204)': [204, 204, 204, 255],
  'color(srgb 0.1 0.1 0.12 / 0.8)': [26, 26, 31, 204],
  'rgb(0 0 0 / 0)': [0, 0, 0, 0],
};

const stubCanvas = () => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => {
    let fillStyle = '#000';

    const ctx = {
      clearRect: () => {},
      fillRect: () => {},
      getImageData: () => ({ data: COLORS[fillStyle] }),
    };

    Object.defineProperty(ctx, 'fillStyle', {
      get: () => fillStyle,
      set: (value: string) => {
        if (COLORS[value]) fillStyle = value;
      },
    });

    return ctx as unknown as CanvasRenderingContext2D;
  });
};

const pick = (background: string, fill?: string) => {
  const surface = document.createElement('dialog');
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');

  surface.style.backgroundColor = background;

  if (fill) svg.style.fill = fill;

  surface.append(svg);
  document.body.append(surface);

  vi.spyOn(window, 'getComputedStyle').mockImplementation(
    (element) =>
      ({
        backgroundColor: element === surface ? background : '',
        fill: element === svg ? (fill ?? '') : '',
      }) as CSSStyleDeclaration,
  );

  return pickPngBackground(document, surface, svg);
};

afterEach(() => {
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

describe('pickPngBackground', () => {
  it.each([
    ['dark viewer, dark-theme diagram', 'rgb(27, 27, 31)', 'rgb(204, 204, 204)', 'rgb(27, 27, 31)'],
    ['light viewer, light diagram', 'rgb(255, 255, 255)', 'rgb(51, 51, 51)', 'rgb(255, 255, 255)'],
    ['dark viewer, light diagram', 'rgb(27, 27, 31)', 'rgb(51, 51, 51)', undefined],
    ['light viewer, dark-theme diagram', 'rgb(255, 255, 255)', 'rgb(204, 204, 204)', '#1b1b1f'],
    ['translucent viewer', 'color(srgb 0.1 0.1 0.12 / 0.8)', 'rgb(204, 204, 204)', '#1b1b1f'],
    ['transparent viewer, no text color', 'rgb(0 0 0 / 0)', undefined, undefined],
    ['unknown text color', 'rgb(27, 27, 31)', undefined, 'rgb(27, 27, 31)'],
  ])('%s', (_name, background, fill, expected) => {
    stubCanvas();

    expect(pick(background, fill)).toBe(expected);
  });

  it('falls back to the default without a canvas', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);

    expect(pick('rgb(27, 27, 31)', 'rgb(204, 204, 204)')).toBeUndefined();
  });
});
