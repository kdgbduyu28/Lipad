import { PLAN, cards, expect, expectAccessible, remember, test } from '../fixtures';

const RESULTS = '/results?from=MNL&to=TYO&depart=2027-04&a=1';
const TEXT = { light: 'rgb(15, 23, 42)', dark: 'rgb(226, 232, 240)' };

const saved = {
  id: 'x', q: { from: 'MNL', to: 'TYO', depart: '2027-04', pax: PLAN.pax }, lastPrice: 7000, prevPrice: 7500, checkedAt: '2027-03-09T16:00:00Z', sample: false,
};
const past = { ...saved, id: 'y', q: { ...saved.q, depart: '2027-02' } };

for (const scheme of ['light', 'dark'] as const) {
  test.describe(scheme, () => {
    test.use({ colorScheme: scheme });

    for (const [name, url, ready] of [
      ['home', '/', '₱1,500'],
      ['results', RESULTS, '₱9,000'],
      ['price calendar', '/calendar?from=MNL&to=TYO&month=2027-04', '7.0k'],
      ['route page', '/flights/mnl-tyo', '₱7,000'],
      ['planner', '/plan', 'Where are you flying from?'],
      ['trips', '/trip', '₱14,400'],
      ['saved', '/saved', '₱500'],
      ['settings', '/settings', 'About Lipad'],
    ]) {
      test(`${name} has no problems axe can find`, async ({ page }) => {
        await remember(page, { plan: PLAN, saved: [saved, past] });
        await page.goto(url);
        await expect(page.getByText(ready).first()).toBeVisible();
        await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
        await expect(page.getByRole('heading', { level: 1 })).toHaveCSS('color', 'rgb(255, 255, 255)');
        await expectAccessible(page);
      });
    }

    test('sample results and their booking sheet have no problems axe can find', async ({ page, api }) => {
      api.samples = new Set(['fares']);
      await page.goto(RESULTS);
      await expect(cards(page)).toHaveCount(3);
      await expectAccessible(page);
      await cards(page).first().click();
      await expect(page.getByRole('dialog', { name: 'Where to book' })).toBeVisible();
      await expectAccessible(page);
    });

    test('pre-built pages open in the right colours', async ({ page }) => {
      await page.goto('/');
      await expect(page.getByRole('heading', { name: 'Popular routes' })).toHaveCSS('color', TEXT[scheme]);
    });
  });
}

test('the place picker works from the keyboard and gives the focus back', async ({ page }) => {
  await page.goto('/');
  const field = page.getByRole('button', { name: /^To:/ });
  await field.focus();
  await page.keyboard.press('Enter');
  const sheet = page.getByRole('dialog', { name: 'To' });
  await expect(sheet.getByRole('textbox')).toBeFocused();
  await page.keyboard.type('tokyo');
  await expect(sheet.getByRole('status')).toHaveText(/places? found/);
  for (let i = 0; i < 20; i++) {
    await page.keyboard.press('Tab');
    expect(await sheet.evaluate((box) => box.contains(document.activeElement)), `Tab ${i + 1} left the sheet`).toBe(true);
  }
  await page.keyboard.press('Escape');
  await expect(sheet).toHaveCount(0);
  await expect(field).toBeFocused();
});
