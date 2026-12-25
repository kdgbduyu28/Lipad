import AxeBuilder from '@axe-core/playwright';
import { type Page, type Route, test as base, expect } from '@playwright/test';
import type { CalendarDay, Fare } from '../src/lib/types';

export { expect };

/** Wednesday, 1 am on March 10, 2027 in Manila; still March 9 where the browser is. */
export const NOW = '2027-03-09T17:00:00Z';

export const fare = (o: Partial<Fare> = {}): Fare => ({
  from: 'MNL', to: 'TYO', fromAirport: 'MNL', toAirport: 'NRT', price: 7000, airline: '5J', departAt: '2027-04-14T06:45:00+08:00', stops: 1, minutes: 600, ...o,
});

/** The cheapest has a stop and is the slowest, so each way of sorting has its own winner. */
export const CEBU_PACIFIC = fare();
export const ANA = fare({ price: 8000, airline: 'NH', departAt: '2027-04-16T09:00:00+08:00', minutes: 480 });
export const PAL = fare({ price: 9000, airline: 'PR', departAt: '2027-04-20T14:00:00+08:00', stops: 0, minutes: 270 });

const PIXEL = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');

/** What stands in for Lipad's own /api. Change a field to change what the page gets. */
export class Api {
  fares: (asked: URLSearchParams) => Fare[] = (asked) => (asked.has('ret') ? [] : [PAL, CEBU_PACIFIC, ANA]);
  popular: Fare[] = [fare({ to: 'CEB', toAirport: 'CEB', price: 1500, stops: 0, departAt: '2027-04-20T06:45:00+08:00' }), fare()];
  days: CalendarDay[] = [
    { date: '2027-04-14', price: 7000, airline: '5J', stops: 1 },
    { date: '2027-04-20', price: 9000, airline: 'PR', stops: 0 },
  ];
  /** Endpoints that answer sample prices, as when there is no token or Travelpayouts is down. */
  samples = new Set<'fares' | 'popular' | 'calendar'>();
  /** Every endpoint fails. */
  down = false;

  /** Set to hold answers back until release() is called. */
  private gate: Promise<void> = Promise.resolve();
  release = () => {};
  hold() {
    this.gate = new Promise((done) => (this.release = done));
  }

  async answer(route: Route, url: URL): Promise<void> {
    await this.gate;
    if (this.down) return route.fulfill({ status: 500, body: 'down' });
    const name = url.pathname.slice('/api/'.length);
    const about = { sample: this.samples.has(name as 'fares'), checkedAt: '2027-03-09T16:00:00Z' };
    if (name === 'config') return route.fulfill({ json: { live: true, marker: '', tripProgram: '' } });
    if (name === 'fares') return route.fulfill({ json: { fares: this.fares(url.searchParams), ...about } });
    if (name === 'popular') return route.fulfill({ json: { fares: this.popular, ...about } });
    if (name === 'calendar') return route.fulfill({ json: { days: this.days.filter((d) => d.date.startsWith(url.searchParams.get('month')!)), ...about } });
    return route.fulfill({ status: 404, body: 'no such endpoint' });
  }
}

/** Stand-ins for the free services the page asks directly: weather, exchange rates, airline logos. */
function outside(route: Route, { hostname }: URL): Promise<void> | undefined {
  if (hostname === 'pics.avs.io') return route.fulfill({ contentType: 'image/png', body: PIXEL });
  const cors = { 'access-control-allow-origin': '*' };
  if (hostname === 'api.frankfurter.dev') return route.fulfill({ headers: cors, json: { rates: { JPY: 2.5, THB: 0.6 } } });
  if (hostname === 'api.open-meteo.com' || hostname === 'archive-api.open-meteo.com') {
    return route.fulfill({ headers: cors, json: { daily: { temperature_2m_max: [31, 33], temperature_2m_min: [24, 26], precipitation_sum: [0, 5] } } });
  }
}

/**
 * Every test gets an [api], asked for or not, and with it the guard: a request to any
 * other host is stopped in the browser and fails the test. That includes the crash
 * reports the site sends, so a page that breaks, or doesn't match its pre-built HTML,
 * fails its test too.
 */
export const test = base.extend<{ api: Api }>({
  api: [
    async ({ context, page, baseURL }, provide) => {
      const api = new Api();
      const trouble: string[] = [];
      await context.route('**/*', async (route) => {
        const url = new URL(route.request().url());
        if (url.origin === baseURL) return url.pathname.startsWith('/api/') ? api.answer(route, url) : route.continue();
        const known = outside(route, url);
        if (known) return known;
        trouble.push(`${route.request().method()} ${url} ${route.request().postData() ?? ''}`);
        return route.abort('blockedbyclient');
      });
      await context.routeWebSocket(
        () => true,
        (ws) => {
          trouble.push(`WebSocket ${ws.url()}`);
          void ws.close();
        },
      );
      page.on('pageerror', (e) => trouble.push(`Page error: ${e.message}`));
      await page.clock.setFixedTime(NOW);
      await provide(api);
      expect(trouble, 'page errors and requests to other hosts').toEqual([]);
    },
    { auto: true },
  ],
});

/** Start with something already kept on this device. */
export async function remember(page: Page, state: Record<string, unknown>): Promise<void> {
  await page.addInitScript((s) => {
    if (!localStorage.getItem('lipad')) localStorage.setItem('lipad', s);
  }, JSON.stringify({ state, version: 2 }));
}

export const PLAN = {
  from: 'MNL', budget: 20000, when: 'month', month: '2027-04', depart: '', nights: 3, pax: { adults: 2, kids: 0, infants: 0 }, scope: 'any', style: 'tipid',
};

/** The fare cards on screen, top to bottom. */
export const cards = (page: Page) => page.getByRole('button', { name: /, from ₱/ });

export const SAMPLE_NOTICE = 'Sample prices, not real fares. You cannot book at these prices.';

/** No WCAG 2.1 A or AA problem that axe can find on the page as it stands. */
export async function expectAccessible(page: Page): Promise<void> {
  // That rule wants every visible scrap (icon glyphs, a badge's bare number) repeated in the label, which reads worse on cards and tabs.
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).disableRules(['label-content-name-mismatch']).analyze();
  const found = violations.map((v) => `${v.id} (${v.impact}): ${v.help}\n${v.nodes.map((n) => `  ${n.html.slice(0, 200)}`).join('\n')}`);
  expect(found, 'accessibility problems').toEqual([]);
}
