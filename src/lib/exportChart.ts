export type ExportChartLegendItem = {
  label: string;
  color: string;
  variant?: 'line' | 'area' | 'bar';
  dashed?: boolean;
  strokeDasharray?: string;
};

type ExportChartOptions = {
  legend?: ExportChartLegendItem[];
  textColor: string;
  backgroundColor: string;
  legendFontSize?: number;
};

const SVG_NS = 'http://www.w3.org/2000/svg';
const DEFAULT_EXPORT_WIDTH = 1200;
const DEFAULT_EXPORT_HEIGHT = 480;
const LEGEND_PADDING_X_PX = 20;
const LEGEND_ROW_HEIGHT_PX = 22;
const LEGEND_MARKER_WIDTH_PX = 18;
const LEGEND_MARKER_GAP_PX = 10;
const LEGEND_ITEM_GAP_PX = 16;
const LEGEND_TOP_PADDING_PX = 26;
const PORTABLE_FONT = "Arial, 'DejaVu Sans', sans-serif";

function getChartDimensions(svg: SVGSVGElement, fallbackWidth: number, fallbackHeight: number) {
  const widthAttr = Number(svg.getAttribute('width'));
  const heightAttr = Number(svg.getAttribute('height'));
  const viewBox = svg.viewBox.baseVal;

  return {
    width:
      Number.isFinite(widthAttr) && widthAttr > 0
        ? widthAttr
        : viewBox?.width || fallbackWidth || DEFAULT_EXPORT_WIDTH,
    height:
      Number.isFinite(heightAttr) && heightAttr > 0
        ? heightAttr
        : viewBox?.height || fallbackHeight || DEFAULT_EXPORT_HEIGHT,
  };
}

function appendLegend(
  root: SVGSVGElement,
  legend: ExportChartLegendItem[],
  chartHeight: number,
  chartWidth: number,
  fontSize = 12,
  rowHeight = LEGEND_ROW_HEIGHT_PX,
) {
  if (legend.length === 0) return;

  let cursorX = LEGEND_PADDING_X_PX;
  let cursorY = chartHeight + LEGEND_ROW_HEIGHT_PX;
  let rows = 1;
  const measure = document.createElementNS(SVG_NS, 'text');
  measure.setAttribute('font-size', String(fontSize));
  measure.setAttribute('font-family', PORTABLE_FONT);
  measure.setAttribute('visibility', 'hidden');
  root.appendChild(measure);

  legend.forEach((item) => {
    measure.textContent = item.label;
    const textWidth = measure.getComputedTextLength?.() || item.label.length * fontSize * 0.62;
    const itemWidth = LEGEND_MARKER_WIDTH_PX + LEGEND_MARKER_GAP_PX + textWidth;
    if (cursorX + itemWidth > chartWidth - LEGEND_PADDING_X_PX) {
      cursorX = LEGEND_PADDING_X_PX;
      cursorY += rowHeight;
      rows += 1;
    }

    if (item.variant === 'bar') {
      const rect = document.createElementNS(SVG_NS, 'rect');
      rect.setAttribute('x', String(cursorX));
      rect.setAttribute('y', String(cursorY - 9));
      rect.setAttribute('width', '14');
      rect.setAttribute('height', '14');
      rect.setAttribute('rx', '3');
      rect.setAttribute('fill', item.color);
      root.appendChild(rect);
    } else {
      const line = document.createElementNS(SVG_NS, 'line');
      line.setAttribute('x1', String(cursorX));
      line.setAttribute('y1', String(cursorY - 2));
      line.setAttribute('x2', String(cursorX + LEGEND_MARKER_WIDTH_PX));
      line.setAttribute('y2', String(cursorY - 2));
      line.setAttribute('stroke', item.color);
      line.setAttribute('stroke-width', item.variant === 'area' ? '8' : '4');
      line.setAttribute('stroke-linecap', 'round');
      if (item.variant === 'area') {
        line.setAttribute('stroke-opacity', '0.55');
      }
      if (item.strokeDasharray || item.dashed) {
        line.setAttribute('stroke-dasharray', item.strokeDasharray || '6 5');
      }
      root.appendChild(line);
    }

    const label = document.createElementNS(SVG_NS, 'text');
    label.setAttribute('x', String(cursorX + LEGEND_MARKER_WIDTH_PX + 8));
    label.setAttribute('y', String(cursorY + 2));
    label.setAttribute('fill', 'currentColor');
    label.setAttribute('font-size', String(fontSize));
    label.setAttribute('font-family', PORTABLE_FONT);
    label.textContent = item.label;
    root.appendChild(label);

    cursorX += itemWidth + LEGEND_ITEM_GAP_PX;
  });
  measure.remove();
  return rows;
}

const CSS_VAR = /var\(\s*(--[\w-]+)\s*(?:,\s*([^)]*))?\)/g;
// Page rules that style Recharts on screen (src/styles/dashboard.css, `.recharts-*`). A standalone file can't see them, so they ship inline.
const CHART_PAGE_CSS =
  '.recharts-text{font-family:var(--font-body);font-variant-numeric:tabular-nums}' +
  '.recharts-cartesian-grid line,.recharts-cartesian-axis-line,.recharts-cartesian-axis-tick-line{stroke:var(--chart-grid)}';

const resolveVars = (value: string, styles = getComputedStyle(document.documentElement)) =>
  value.replace(
    CSS_VAR,
    (_match, name: string, fallback?: string) =>
      styles.getPropertyValue(name).trim() || fallback?.trim() || '',
  );

/**
 * Chart attributes use `var(--chart-grid)` and friends, which only exist inside this page: in a downloaded .svg they are
 * undefined, so grid, ticks and lines turn black or vanish. Replaces them with the values they have right now (current theme).
 * @internal exported for unit tests only
 */
export function resolveCssVariables(
  root: Element,
  styleSource: Element = document.documentElement,
) {
  const styles = getComputedStyle(styleSource);
  for (const element of [root, ...root.querySelectorAll('*')]) {
    for (const attribute of Array.from(element.attributes)) {
      if (attribute.value.includes('var('))
        element.setAttribute(attribute.name, resolveVars(attribute.value, styles));
    }
  }
}

/** @internal exported for unit tests only */
export function buildExportMarkup(
  svg: SVGSVGElement,
  options: Required<Pick<ExportChartOptions, 'legend' | 'textColor' | 'backgroundColor'>> &
    Pick<ExportChartOptions, 'legendFontSize'>,
  styleSource: Element = document.documentElement,
) {
  const serializer = new XMLSerializer();
  const clonedSvg = svg.cloneNode(true) as SVGSVGElement;
  resolveCssVariables(clonedSvg, styleSource);
  const parent = svg.parentElement as HTMLElement | null;
  const { width, height } = getChartDimensions(
    svg,
    parent?.clientWidth || DEFAULT_EXPORT_WIDTH,
    parent?.clientHeight || DEFAULT_EXPORT_HEIGHT,
  );
  const computed = getComputedStyle(styleSource);
  const legendFontSize = options.legendFontSize ?? 12;
  const legendRowHeight = legendFontSize > 12 ? 28 : LEGEND_ROW_HEIGHT_PX;
  const legendProbe = document.createElementNS(SVG_NS, 'svg');
  legendProbe.setAttribute('width', String(width));
  legendProbe.setAttribute('height', '1');
  const legendRows =
    appendLegend(legendProbe, options.legend, 0, width, legendFontSize, legendRowHeight) ?? 0;
  const legendHeight =
    legendRows > 0
      ? Math.max(LEGEND_TOP_PADDING_PX, legendFontSize + 14) + legendRows * legendRowHeight
      : 0;
  const totalHeight = height + legendHeight;

  const exportSvg = document.createElementNS(SVG_NS, 'svg');
  exportSvg.setAttribute('width', String(width));
  exportSvg.setAttribute('height', String(totalHeight));
  exportSvg.setAttribute('viewBox', `0 0 ${width} ${totalHeight}`);
  exportSvg.setAttribute('fill', 'none');
  exportSvg.setAttribute('color', options.textColor);

  const pageCss = document.createElementNS(SVG_NS, 'style');
  pageCss.textContent = resolveVars(CHART_PAGE_CSS, computed);
  exportSvg.appendChild(pageCss);

  const backgroundRect = document.createElementNS(SVG_NS, 'rect');
  backgroundRect.setAttribute('x', '0');
  backgroundRect.setAttribute('y', '0');
  backgroundRect.setAttribute('width', String(width));
  backgroundRect.setAttribute('height', String(totalHeight));
  backgroundRect.setAttribute('fill', options.backgroundColor);
  exportSvg.appendChild(backgroundRect);

  clonedSvg.setAttribute('x', '0');
  clonedSvg.setAttribute('y', '0');
  clonedSvg.setAttribute('width', String(width));
  clonedSvg.setAttribute('height', String(height));
  exportSvg.appendChild(clonedSvg);

  appendLegend(exportSvg, options.legend, height, width, legendFontSize, legendRowHeight);

  return serializer.serializeToString(exportSvg);
}

function downloadSvg(filename: string, markup: string) {
  const blob = new Blob([markup], { type: 'image/svg+xml;charset=utf-8' });
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(objectUrl);
}

/** Combines charts stacked in one panel (e.g. Weather's shared-time traces) into one SVG, keeping their on-screen offsets. */
export function stackChartSvgs(svgs: SVGSVGElement[]): SVGSVGElement {
  const top = svgs[0].getBoundingClientRect().top;
  const stacked = document.createElementNS(SVG_NS, 'svg');
  let width = 0;
  let height = 0;
  for (const svg of svgs) {
    const rect = svg.getBoundingClientRect();
    const copy = svg.cloneNode(true) as SVGSVGElement;
    copy.setAttribute('y', String(rect.top - top));
    stacked.appendChild(copy);
    width = Math.max(width, rect.width);
    height = Math.max(height, rect.bottom - top);
  }
  stacked.setAttribute('width', String(width));
  stacked.setAttribute('height', String(height));
  return stacked;
}

export function sanitizeFilename(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

export async function exportChartAsSvg(
  svg: SVGSVGElement,
  filename: string,
  options: ExportChartOptions,
) {
  const markup = buildExportMarkup(svg, {
    legend: options.legend ?? [],
    textColor: options.textColor,
    backgroundColor: options.backgroundColor,
    legendFontSize: options.legendFontSize ?? 12,
  });
  downloadSvg(filename, markup);
}
