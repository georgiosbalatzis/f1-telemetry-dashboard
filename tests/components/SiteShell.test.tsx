import { afterEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { DashboardHeader } from '../../src/components/shell/DashboardHeader';
import { SiteFooter } from '../../src/components/shell/SiteFooter';
vi.hoisted(() => {
  vi.stubEnv('VITE_F1STORIES_BUILD', 'true');
});
import { copy } from '../../src/copy';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

it('keeps canonical destinations and Data as the sole current item in both menus', () => {
  const noop = () => {};
  const { container } = render(
    <DashboardHeader
      presetName=""
      presetNames={[]}
      splitMode={false}
      embedMode={false}
      themeMode="light"
      openDashboardUrl="/"
      heroSubtitle="Monza · Γύρος 52"
      nextMeeting={null}
      onPresetNameChange={noop}
      onSavePreset={noop}
      onPrint={noop}
      onToggleSplit={noop}
      onToggleTheme={noop}
      onBack={noop}
    />,
  );
  const destinations = [
    ['Αρχική', '/'],
    ['Άρθρα', '/blog-module/blog/index.html'],
    ['YouTube', 'https://www.youtube.com/@f1_stories_original'],
    ['Βαθμολογία', '/standings/'],
    ['Δεδομένα', '/standings/?tab=tyre-pace'],
    ['Συντάκτες', '/authors/'],
    ['BetCast', '/betcast/'],
  ];
  for (const selector of ['.site-nav-links', '.nav-mobile-panel']) {
    const menu = container.querySelector(selector)!;
    expect(
      [...menu.querySelectorAll('a')].map((a) => [a.textContent, a.getAttribute('href')]),
    ).toEqual(destinations);
    expect(
      [...menu.querySelectorAll('[aria-current]')].map((a) => [
        a.textContent,
        a.getAttribute('aria-current'),
      ]),
    ).toEqual([['Δεδομένα', 'page']]);
    for (const link of menu.querySelectorAll('[target="_blank"]'))
      expect(link).toHaveAttribute('rel', 'noopener');
  }
  expect(container.querySelector('h1')).toHaveTextContent('Telemetry.');
  expect(container.querySelector('.kicker-row')).toHaveTextContent('F1 Stories / Race Desk');
  const mobile = container.querySelector<HTMLDetailsElement>('.nav-mobile')!;
  mobile.open = true;
  const summary = mobile.querySelector('summary')!;
  expect(summary).toHaveAttribute('aria-controls', 'site-mobile-links');
  fireEvent.keyDown(within(mobile).getByText('Δεδομένα'), { key: 'Escape' });
  expect(mobile.open).toBe(false);
  expect(summary).toHaveFocus();
  mobile.open = true;
  fireEvent.click(within(mobile).getByText('YouTube'));
  expect(mobile.open).toBe(false);
});

it('links the three Race Desk products in canonical order with Telemetry as the sole current one', () => {
  const noop = () => {};
  render(
    <DashboardHeader
      presetName=""
      presetNames={[]}
      splitMode={false}
      embedMode={false}
      themeMode="light"
      openDashboardUrl="/"
      heroSubtitle="Monza · Γύρος 52"
      nextMeeting={null}
      onPresetNameChange={noop}
      onSavePreset={noop}
      onPrint={noop}
      onToggleSplit={noop}
      onToggleTheme={noop}
      onBack={noop}
    />,
  );
  const raceDesk = screen.getByRole('navigation', { name: 'Race Desk' });
  const links = within(raceDesk).getAllByRole('link');
  expect(links.map((a) => [a.textContent, a.getAttribute('href')])).toEqual([
    ['THE GRID', '/standings/'],
    ['TELEMETRY', import.meta.env.BASE_URL],
    ['GHOST CAR', '/ghostcar/'],
    ['TYRES', '/tyres/'],
  ]);
  expect(raceDesk.querySelectorAll('[aria-current]')).toHaveLength(1);
  expect(within(raceDesk).getByRole('link', { current: 'page' })).toHaveTextContent('TELEMETRY');
  for (const link of links) expect(link).not.toHaveAttribute('target');
  expect(raceDesk).not.toHaveTextContent(/BetCast/i);
  // Two current items at different levels: Δεδομένα in the global nav, TELEMETRY in Race Desk.
  expect(
    within(screen.getByRole('navigation', { name: 'F1 Stories' }))
      .getAllByRole('link', { current: 'page' })
      .map((a) => a.textContent),
  ).toEqual(['Δεδομένα', 'Δεδομένα']);
  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
    /^Telemetry\.Τηλεμετρία & ανάλυση γύρου$/,
  );
});

it('closes an open header menu once focus moves outside it, so the focused item is not hidden beneath it', () => {
  const noop = () => {};
  const { container } = render(
    <DashboardHeader
      presetName=""
      presetNames={[]}
      splitMode={false}
      embedMode={false}
      themeMode="light"
      openDashboardUrl="/"
      heroSubtitle="Monza · Γύρος 52"
      nextMeeting={null}
      onPresetNameChange={noop}
      onSavePreset={noop}
      onPrint={noop}
      onToggleSplit={noop}
      onToggleTheme={noop}
      onBack={noop}
    />,
  );
  const raceDeskLink = within(screen.getByRole('navigation', { name: 'Race Desk' })).getAllByRole(
    'link',
  )[0];
  for (const selector of ['.nav-mobile', '.utility-menu']) {
    const menu = container.querySelector<HTMLDetailsElement>(selector)!;
    const summary = menu.querySelector('summary')!;
    menu.open = true;
    fireEvent.focusOut(summary, { relatedTarget: menu.querySelector('a, input') });
    expect(menu.open).toBe(true);
    // A pointer press on non-focusable content has no next target: keep the native disclosure behaviour.
    fireEvent.focusOut(summary, { relatedTarget: null });
    expect(menu.open).toBe(true);
    fireEvent.focusOut(menu.querySelector('a, input')!, { relatedTarget: raceDeskLink });
    expect(menu.open).toBe(false);
  }
});

it('retains the live countdown update and hides an elapsed meeting', () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-10-01T00:00:00Z'));
  const noop = () => {};
  const { container } = render(
    <DashboardHeader
      presetName=""
      presetNames={[]}
      splitMode={false}
      embedMode={false}
      themeMode="dark"
      openDashboardUrl="/"
      heroSubtitle="Race"
      nextMeeting={{ name: 'Grand Prix', start: Date.now() + 120_000 }}
      onPresetNameChange={noop}
      onSavePreset={noop}
      onPrint={noop}
      onToggleSplit={noop}
      onToggleTheme={noop}
      onBack={noop}
    />,
  );
  expect(container.querySelector('.nav-countdown-time')).toHaveTextContent('2m');
  act(() => vi.advanceTimersByTime(60_000));
  expect(container.querySelector('.nav-countdown-time')).toHaveTextContent('1m');
  act(() => vi.advanceTimersByTime(60_000));
  expect(container.querySelector('.nav-countdown')).toBeNull();
});

it('keeps F1 Stories footer hierarchy, legal destinations and product attribution', () => {
  const { container } = render(<SiteFooter />);
  const footer = container.querySelector('footer')!;
  expect(within(footer).getByRole('link', { name: copy.masthead.homeAria })).toHaveAttribute(
    'href',
    '/',
  );
  expect(within(footer).getByRole('navigation', { name: 'Ενότητες' })).toHaveTextContent(
    'ΆρθραΒαθμολογίαΣυντάκτεςYouTube ↗BetCast ↗',
  );
  expect(within(footer).getByRole('link', { name: 'Πολιτική Απορρήτου' })).toHaveAttribute(
    'href',
    '/privacy/privacy.html',
  );
  expect(within(footer).getByRole('link', { name: 'Όροι Χρήσης' })).toHaveAttribute(
    'href',
    '/privacy/terms.html',
  );
  expect(within(footer).getByRole('link', { name: /Δεδομένα από OpenF1/ })).toHaveAttribute(
    'href',
    'https://openf1.org/',
  );
  expect(container.querySelectorAll('.colophon-social a')).toHaveLength(4);
  expect(within(footer).getByRole('link', { name: 'Email στο F1 Stories' })).toHaveAttribute(
    'href',
    'mailto:myf1stories@gmail.com',
  );
  for (const link of footer.querySelectorAll('[target="_blank"]'))
    expect(link.getAttribute('rel')).toMatch(/noopener|noreferrer/);
  expect(footer).toHaveTextContent(`© ${new Date().getFullYear()} F1 Stories.`);
  expect(footer).not.toHaveTextContent('TELEMETRY');
});

it('places the canonical homepage sponsors directly above the footer', () => {
  const { container } = render(<SiteFooter />);
  const sponsors = within(container).getByRole('region', { name: 'ΜΑΖΙ ΣΤΗΝ ΕΚΚΙΝΗΣΗ' });
  expect(sponsors.nextElementSibling).toBe(container.querySelector('footer'));
  expect([...sponsors.querySelectorAll('a')].map((a) => a.getAttribute('href'))).toEqual([
    'https://balatzis.gr/',
    'https://pourtsidisgenerators.gr/',
    'https://balatzis.gr/#domika',
    'https://ambrosiadis.gr/',
    'https://www.bedandhome.gr/',
    'https://www.grandrealm.gr/',
  ]);
  expect(
    within(sponsors)
      .getAllByRole('img')
      .map((img) => img.getAttribute('alt')),
  ).toEqual([
    'Μπαλατζής Χωματουργικά',
    'Πουρτσίδης Γεννήτριες',
    'Μπαλατζής Δομικά',
    'Αμβροσιάδης',
    'Bed and Home',
    'Grand Realm',
  ]);
  for (const link of sponsors.querySelectorAll('a')) {
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener sponsored');
    const img = link.querySelector('img')!;
    expect(img).toHaveAttribute('loading', 'lazy');
    expect(img.getAttribute('srcset')).toMatch(/-1x\.webp 1x, .*\.webp 2x$/);
  }
});
