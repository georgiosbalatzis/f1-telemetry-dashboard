import { useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Download, Expand, Shrink } from 'lucide-react';
import { COLORS } from '../../lib/colors';
import { copy } from '../../copy';
import {
  exportChartAsSvg,
  sanitizeFilename,
  stackChartSvgs,
  type ExportChartLegendItem,
} from '../../lib/exportChart';
import { EmbedPanelButton, Panel, ToolbarButton } from './shared';
import { TabLeadContext } from '../../lib/tabLeadContext';
import { cn } from '../../lib/utils';

export type ChartLegendItem = ExportChartLegendItem;

type Props = {
  title: string;
  sub?: string;
  children: ReactNode;
  className?: string;
  headerRight?: ReactNode;
  exportName: string;
  legend?: ChartLegendItem[];
  panelId?: string;
  embedMode?: boolean;
  lead?: boolean;
  source?: string;
  onEmbedPanel?: (panelId: string) => void;
};

export function ChartPanel({
  title,
  sub,
  children,
  className,
  headerRight,
  exportName,
  legend = [],
  panelId,
  embedMode = false,
  lead = false,
  source = copy.chart.source,
  onEmbedPanel,
}: Props) {
  const frameRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<HTMLDivElement | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const headline = useContext(TabLeadContext)?.headline;
  // Screen readers get what the chart says (its headline or caption), not just that a chart exists.
  const chartSummary =
    lead && headline ? `${headline.title}. ${headline.lede}` : sub ? `${title}. ${sub}` : title;

  useEffect(() => {
    const onFullscreenChange = () => {
      setIsFullscreen(document.fullscreenElement === frameRef.current);
    };

    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange);
  }, []);

  const handleToggleFullscreen = async () => {
    const frame = frameRef.current;
    if (!frame) return;

    // Both calls return promises that reject when the browser refuses (iframe without allowfullscreen, no user gesture).
    try {
      if (document.fullscreenElement === frame) await document.exitFullscreen();
      else await frame.requestFullscreen();
    } catch {
      /* stay in the normal layout */
    }
  };

  const handleDownload = () => {
    const surfaces = [
      ...(chartRef.current?.querySelectorAll<SVGSVGElement>('.recharts-wrapper > svg') ?? []),
    ];
    const chartSvg =
      surfaces.length > 1 ? stackChartSvgs(surfaces) : chartRef.current?.querySelector('svg');
    if (!(chartSvg instanceof SVGSVGElement)) return;

    const textColor =
      getComputedStyle(document.documentElement).getPropertyValue('--text-strong').trim() ||
      COLORS.fallback.exportText;
    const background =
      getComputedStyle(document.documentElement).getPropertyValue('--bg').trim() ||
      COLORS.fallback.exportBackground;
    void exportChartAsSvg(chartSvg, `${sanitizeFilename(exportName)}.svg`, {
      legend,
      textColor,
      backgroundColor: background,
    });
  };

  const actions = !embedMode && (
    <div className="dashboard-chart-actions">
      {headerRight}
      <details className="panel-menu">
        <summary aria-label={copy.panel.menu}>
          <span aria-hidden="true">⋯</span>
        </summary>
        <div
          className="panel-menu-list"
          onClick={(event) => event.currentTarget.closest('details')?.removeAttribute('open')}
        >
          {panelId && onEmbedPanel && <EmbedPanelButton onClick={() => onEmbedPanel(panelId)} />}
          <ToolbarButton
            icon={<Download size={16} />}
            label={copy.panel.download}
            onClick={handleDownload}
          />
          {/* iPhone Safari has no element fullscreen (fullscreenEnabled is false): hide the item instead of a dead button. */}
          {document.fullscreenEnabled && (
            <ToolbarButton
              icon={isFullscreen ? <Shrink size={16} /> : <Expand size={16} />}
              label={isFullscreen ? copy.panel.exitFull : copy.panel.fullScreen}
              onClick={handleToggleFullscreen}
              active={isFullscreen}
            />
          )}
        </div>
      </details>
    </div>
  );

  return (
    <div ref={frameRef} className="dashboard-chart-frame">
      <Panel
        title={title}
        sub={sub}
        className={className}
        headerRight={actions}
        panelId={panelId}
        lead={lead}
      >
        <div className="space-y-3">
          {legend.length > 0 && (
            <div className="dashboard-chart-legend">
              {legend.map((item) => (
                <span
                  key={`${item.label}-${item.color}-${item.variant || 'line'}-${item.dashed ? 'dashed' : 'solid'}`}
                  className="dashboard-chart-legend-item"
                >
                  <svg
                    width="22"
                    height="10"
                    role="img"
                    aria-label={`${item.label} ${item.strokeDasharray || item.dashed ? 'dashed' : 'solid'} colour indicator`}
                  >
                    {item.variant === 'bar' ? (
                      <rect width="22" height="8" fill={item.color} />
                    ) : (
                      <line
                        x1="0"
                        y1="5"
                        x2="22"
                        y2="5"
                        stroke={item.color}
                        strokeWidth={item.variant === 'area' ? 6 : 2}
                        strokeDasharray={item.strokeDasharray || (item.dashed ? '6 5' : undefined)}
                        opacity={item.variant === 'area' ? 0.6 : 1}
                      />
                    )}
                  </svg>
                  <span>{item.label}</span>
                </span>
              ))}
            </div>
          )}
          <div
            ref={chartRef}
            role="group"
            aria-label={chartSummary}
            className={cn('dashboard-chart-stage', isFullscreen && 'min-h-[70vh]')}
          >
            {children}
          </div>
          <p className="chart-source">{source}</p>
        </div>
      </Panel>
    </div>
  );
}
