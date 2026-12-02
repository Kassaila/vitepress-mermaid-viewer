/**
 * @internal
 * Color helpers for PNG export. Not part of the public API.
 */

type Rgba = readonly [number, number, number, number];

const DARK_PNG_BACKGROUND = '#1b1b1f';
const MIN_CONTRAST = 3;

/**
 * Resolve any CSS color the canvas understands (`rgb()`, `color()`, `oklch()`, …) to sRGB bytes.
 */
export const parseColor = (doc: Document, value: string | undefined): Rgba | undefined => {
  if (!value?.trim()) return undefined;

  const ctx = doc.createElement('canvas').getContext('2d', { willReadFrequently: true });

  if (!ctx) return undefined;

  /**
   * An invalid assignment keeps the previous value, so two sentinels detect it.
   */
  ctx.fillStyle = '#000';
  ctx.fillStyle = value;
  const first = ctx.fillStyle;

  ctx.fillStyle = '#fff';
  ctx.fillStyle = value;

  if (ctx.fillStyle !== first) return undefined;

  ctx.clearRect(0, 0, 1, 1);
  ctx.fillRect(0, 0, 1, 1);

  const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;

  return [r, g, b, a];
};

const luminance = ([r, g, b]: Rgba) => {
  const channel = (value: number) => {
    const c = value / 255;

    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };

  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
};

const contrast = (a: Rgba, b: Rgba) => {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);

  return (light + 0.05) / (dark + 0.05);
};

/**
 * Pick an opaque PNG background that keeps the diagram text readable.
 * The viewer surface wins when it contrasts with the diagram's own text color (Mermaid sets it as
 * the root `fill`); otherwise the background follows the diagram theme, not the page theme.
 * `undefined` means the exporter default (white).
 */
export const pickPngBackground = (
  doc: Document,
  surface: Element,
  svg: Element | null,
): string | undefined => {
  const view = doc.defaultView;

  if (!view) return undefined;

  const background = parseColor(doc, view.getComputedStyle(surface).backgroundColor);
  const text = svg ? parseColor(doc, view.getComputedStyle(svg).fill) : undefined;
  const opaqueText = text?.[3] === 255 ? text : undefined;

  if (
    background?.[3] === 255 &&
    (!opaqueText || contrast(background, opaqueText) >= MIN_CONTRAST)
  ) {
    return `rgb(${background[0]}, ${background[1]}, ${background[2]})`;
  }

  return opaqueText && luminance(opaqueText) > 0.5 ? DARK_PNG_BACKGROUND : undefined;
};
