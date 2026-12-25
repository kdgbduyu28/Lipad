import { PLAN, SAMPLE_NOTICE, cards, expect, remember, test } from '../fixtures';

const RESULTS = '/results?from=MNL&to=TYO&depart=2027-04&a=1';

test.describe('sample prices', () => {
  const saved = { id: 'x', q: { from: 'MNL', to: 'TYO', depart: '2027-04', pax: PLAN.pax }, lastPrice: 7000, checkedAt: '2027-03-09T16:00:00Z', sample: true };

  for (const [name, url] of [
    ['deals on the home page', '/'],
    ['results', RESULTS],
    ['the price calendar', '/calendar?from=MNL&to=TYO&month=2027-04'],
    ['a route page', '/flights/mnl-tyo'],
    ['the trip planner', '/trip'],
    ['saved searches', '/saved'],
  ]) {
    test(`are called samples on ${name}`, async ({ page, api }) => {
      await remember(page, { plan: PLAN, saved: [saved] });
      api.samples = new Set(['fares', 'popular', 'calendar']);
      await page.goto(url);
      await expect(page.getByText(/₱\d/).filter({ visible: true }).first()).toBeVisible();
      await expect(page.getByText(SAMPLE_NOTICE)).toBeVisible();
      await expect(page.getByText(/found recently|seen recently|from recent searches/)).toHaveCount(0);
    });
  }

  test('are called samples on each fare and where it is booked', async ({ page, api }) => {
    api.samples = new Set(['fares']);
    await page.goto(RESULTS);
    await expect(cards(page).first()).toHaveAccessibleName(/sample price$/);
    await expect(page.getByText('Sample price, not a real fare')).toHaveCount(3);
    await cards(page).first().click();
    await expect(page.getByRole('dialog').getByText('₱7,000 is a sample price, not a real fare.', { exact: false })).toBeVisible();
  });

  test('take over, labeled, when Lipad cannot be reached', async ({ page, api }) => {
    api.down = true;
    await page.goto(RESULTS);
    await expect(page.getByText(SAMPLE_NOTICE)).toBeVisible();
    await expect(cards(page).first()).toHaveAccessibleName(/sample price$/);
  });

  test('are not mentioned next to real fares', async ({ page }) => {
    await page.goto(RESULTS);
    await expect(cards(page)).toHaveCount(3);
    await expect(page.getByText(/sample/i)).toHaveCount(0);
  });
});

test('says it is looking, then what it found', async ({ page, api }) => {
  api.hold();
  await page.goto(RESULTS);
  await expect(page.getByRole('status')).toHaveText('Finding fares…');
  await expect(page.getByRole('progressbar', { name: 'Finding fares…' })).toBeVisible();
  api.release();
  await expect(page.getByRole('status')).toHaveText('3 fares');
});

test('no fares, then the whole month', async ({ page, api }) => {
  api.fares = (asked) => (asked.get('depart') === '2027-04' ? [{ ...api.popular[1] }] : []);
  await page.goto('/results?from=MNL&to=TYO&depart=2027-04-02&a=1');
  await expect(page.getByRole('heading', { name: 'No recent prices for this route' })).toBeVisible();
  await page.getByRole('button', { name: 'Whole month' }).click();
  await expect(cards(page)).toHaveCount(1);
});

test('"Allow stops" shows the flights with stops', async ({ page, api }) => {
  const withStop = api.popular[1];
  api.fares = (asked) => (asked.get('direct') === '1' ? [] : [withStop]);
  await page.goto(`${RESULTS}&direct=1`);
  await page.getByRole('button', { name: 'Allow stops' }).click();
  await expect(cards(page)).toHaveCount(1);
});

for (const [name, url, says] of [
  ['without a route', '/results', 'Pick where you fly from and to.'],
  ['with a date that has passed', '/results?from=MNL&to=TYO&depart=2027-03-09&a=1', 'That departure date has passed.'],
  ['with a date that does not exist', '/results?from=MNL&to=TYO&depart=2027-02-30&a=1', 'Pick a departure date or month.'],
  ['to a calendar without a route', '/calendar', 'We do not know this route.'],
]) {
  test(`a link ${name} explains itself`, async ({ page }) => {
    await page.goto(url);
    await expect(page.getByRole('heading', { name: says })).toBeVisible();
  });
}
