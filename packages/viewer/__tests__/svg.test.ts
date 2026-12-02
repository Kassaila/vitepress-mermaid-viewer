import { afterEach, describe, it, expect, vi } from 'vitest';
import { cloneMermaidSvg, getSvgSource, inlineExternalCssVariables } from '../src/helpers/svg';

const createContainer = (innerHtml: string): HTMLElement => {
  const container = document.createElement('div');

  container.innerHTML = innerHtml;

  return container;
};

describe('getSvgSource', () => {
  it('returns an empty string when the container is null', () => {
    expect(getSvgSource(null)).toBe('');
  });

  it('returns an empty string when the container has no svg', () => {
    const container = createContainer('<div>no svg here</div>');

    expect(getSvgSource(container)).toBe('');
  });

  it('serializes void elements like <br> with self-closing tags', () => {
    const container = createContainer('<svg id="test"><text>line1<br>line2</text></svg>');

    const source = getSvgSource(container);

    expect(source).toContain('<br/>');
    expect(source).not.toContain('<br>');
  });
});

describe('SVG clone references', () => {
  it('remaps all local IDs, URLs, links, ARIA and CSS selectors without touching external references or colors', () => {
    const original = `<svg id="diagram" aria-labelledby="title description">
      <style>#diagram #node {fill:#fff; marker-end:url(#marker)} @media screen {#node {clip-path:url('#clip')}}</style>
      <title id="title">Title</title><desc id="description">Description</desc>
      <defs><marker id="marker"/><clipPath id="clip"/><filter id="filter"/><mask id="mask"/></defs>
      <g id="node" clip-path="url(#clip)" filter="url(#filter)" mask="url(#mask)" marker-end="url(#marker)"/>
      <a href="#node"/><use xmlns:xlink="http://www.w3.org/1999/xlink" xlink:href="#node"/>
      <a href="https://example.com/#node"/><path fill="#fff"/>
    </svg>`;
    const container = new DOMParser().parseFromString(cloneMermaidSvg(original), 'image/svg+xml');
    const svg = container.querySelector('svg')!;
    const node = container.querySelector('g')!;
    const marker = container.querySelector('marker')!;

    expect(svg.id).not.toBe('diagram');
    expect(svg.getAttribute('aria-labelledby')).toBe(
      `${container.querySelector('title')!.id} ${container.querySelector('desc')!.id}`,
    );
    expect(node.getAttribute('marker-end')).toBe(`url(#${marker.id})`);
    expect(container.querySelector('a')?.getAttribute('href')).toBe(`#${node.id}`);
    expect(container.querySelector('use')?.getAttribute('xlink:href')).toBe(`#${node.id}`);
    expect(container.querySelector('style')?.textContent).toContain(`#${svg.id} #${node.id}`);
    expect(container.querySelector('style')?.textContent).toContain('fill:#fff');
    expect(container.querySelectorAll('a')[1].getAttribute('href')).toBe(
      'https://example.com/#node',
    );
    expect(cloneMermaidSvg(original)).not.toBe(svg.outerHTML);
  });
});

describe('inlineExternalCssVariables', () => {
  const SVG_NS = 'http://www.w3.org/2000/svg';

  /**
   * happy-dom does not inherit custom properties, so the page values come from a stubbed
   * computed style of the source SVG, as a browser would resolve them from its container
   * (empty once the SVG is detached).
   */
  const setup = (svgHtml: string, pageVariables: Record<string, string>) => {
    const container = document.createElement('div');
    const parsed = new DOMParser().parseFromString(svgHtml, 'image/svg+xml').documentElement;
    const source = document.importNode(parsed, true) as unknown as SVGSVGElement;

    container.append(source);
    document.body.append(container);

    const clone = source.cloneNode(true) as SVGSVGElement;
    const getComputedStyle = window.getComputedStyle.bind(window);

    vi.spyOn(window, 'getComputedStyle').mockImplementation((element) =>
      element === source
        ? ({
            getPropertyValue: (name: string) =>
              source.isConnected ? (pageVariables[name] ?? '') : '',
          } as CSSStyleDeclaration)
        : getComputedStyle(element),
    );

    return { source, clone };
  };

  afterEach(() => {
    vi.restoreAllMocks();
    document.body.replaceChildren();
  });

  it('copies page variables referenced by the SVG into the clone root', () => {
    const { source, clone } = setup(
      `<svg xmlns="${SVG_NS}" style="--_fg:var(--pele-fg, #1f1f1f)" fill="var(--_fg)">
        <style>.node { stroke: var(--pele-line) }</style><rect fill="var(--pele-bg)"/></svg>`,
      { '--pele-fg': 'rgb(230, 230, 230)', '--pele-bg': 'rgb(20, 20, 20)', '--pele-line': 'red' },
    );

    inlineExternalCssVariables(clone, source);

    expect(clone.style.getPropertyValue('--pele-fg')).toBe('rgb(230, 230, 230)');
    expect(clone.style.getPropertyValue('--pele-bg')).toBe('rgb(20, 20, 20)');
    expect(clone.style.getPropertyValue('--pele-line')).toBe('red');
  });

  it('keeps variables declared by the SVG itself', () => {
    const { source, clone } = setup(
      `<svg xmlns="${SVG_NS}" style="--_fg:var(--pele-fg, #1f1f1f)" fill="var(--_fg)"/>`,
      { '--_fg': 'blue', '--pele-fg': 'green' },
    );

    inlineExternalCssVariables(clone, source);

    expect(clone.style.getPropertyValue('--_fg')).toBe('var(--pele-fg, #1f1f1f)');
    expect(clone.style.getPropertyValue('--pele-fg')).toBe('green');
  });

  it('follows later changes and drops values the page no longer provides', () => {
    const variables: Record<string, string> = { '--pele-fg': 'green' };
    const { source, clone } = setup(`<svg xmlns="${SVG_NS}" fill="var(--pele-fg)"/>`, variables);

    inlineExternalCssVariables(clone, source);

    variables['--pele-fg'] = 'blue';

    inlineExternalCssVariables(clone, source);
    expect(clone.style.getPropertyValue('--pele-fg')).toBe('blue');

    delete variables['--pele-fg'];
    inlineExternalCssVariables(clone, source);
    expect(clone.style.getPropertyValue('--pele-fg')).toBe('');
  });

  it('keeps the last values once the page SVG is detached by a re-render', () => {
    const { source, clone } = setup(`<svg xmlns="${SVG_NS}" fill="var(--pele-fg)"/>`, {
      '--pele-fg': 'green',
    });

    inlineExternalCssVariables(clone, source);
    source.remove();
    inlineExternalCssVariables(clone, source);

    expect(clone.style.getPropertyValue('--pele-fg')).toBe('green');
  });

  it('leaves SVG without CSS variables unchanged', () => {
    const { source, clone } = setup(
      `<svg xmlns="${SVG_NS}" id="m"><style>#m .node { fill: #fff }</style><rect fill="#000"/></svg>`,
      { '--pele-fg': 'green' },
    );
    const before = clone.outerHTML;

    inlineExternalCssVariables(clone, source);

    expect(clone.outerHTML).toBe(before);
  });
});
