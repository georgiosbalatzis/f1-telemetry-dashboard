import { describe, expect, it } from 'vitest';
import { parseFigureBundle } from '../../src/embeds/contract';
import { buildDashboardLink, buildFigureAnalysisLink } from '../../src/embeds/links';
import fixture from './fixtures/publication-v1.json';

const { scope } = parseFigureBundle(JSON.stringify(fixture));
const legacy = 'https://georgiosbalatzis.github.io/f1-telemetry-dashboard/';

describe('explicit deployment links', () => {
  it.each([legacy, 'https://f1stories.gr/telemetry/', 'https://f1-stories.gr/telemetry/'])(
    'builds analysis link with scope and panel under %s',
    (base) => {
      const link = new URL(buildFigureAnalysisLink(base, scope, 'telemetry-speed-trace'));
      expect(link.origin + link.pathname).toBe(base);
      expect(link.searchParams.get('year')).toBe(String(scope.year));
      expect(link.searchParams.get('circuit')).toBe(scope.circuit);
      expect(link.searchParams.get('session')).toBe(String(scope.sessionKey));
      expect(link.searchParams.get('drivers')).toBe(scope.driverNums.join(','));
      expect(link.searchParams.get('lap')).toBe(String(scope.lapNum));
      expect(link.searchParams.get('tab')).toBe(scope.tab);
      expect(link.searchParams.has('embed')).toBe(false);
      expect(link.hash).toBe('#telemetry-speed-trace');
    },
  );

  it('preserves layout/theme, clears unrelated base state, and deliberately selects the anchor', () => {
    const link = new URL(
      buildDashboardLink(legacy + '?unrelated=x#article', scope, {
        split: true,
        embed: true,
        theme: 'dark',
      }),
    );
    expect(link.hash).toBe('');
    expect(link.searchParams.get('layout')).toBe('split');
    expect(link.searchParams.get('embed')).toBe('1');
    expect(link.searchParams.get('theme')).toBe('dark');
    expect(link.searchParams.get('unrelated')).toBeNull();
  });

  it('rejects non-http(s) and credentialed base URLs', () => {
    expect(() => buildDashboardLink('javascript:alert(1)', scope)).toThrow();
    expect(() => buildDashboardLink('https://user@f1-stories.gr/telemetry/', scope)).toThrow();
  });
});
