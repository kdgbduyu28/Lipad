import { CEBU_PACIFIC, expect, test } from '../fixtures';

const RESULTS = '/results?from=MNL&to=TYO&depart=2027-04&a=1';

test('save a search, watch its price, remove it', async ({ page, api }) => {
  await page.goto(RESULTS);
  await expect(page.getByRole('status')).toHaveText('3 fares');
  await page.getByRole('button', { name: 'Save search' }).click();
  await expect(page.getByRole('button', { name: 'Remove from saved' })).toBeVisible();

  await page.goto('/saved');
  await expect(page.getByText('₱7,000')).toBeVisible();
  await expect(page.getByText('checked 1h ago')).toBeVisible();

  api.fares = () => [{ ...CEBU_PACIFIC, price: 6500 }];
  await page.getByRole('button', { name: 'Check prices now' }).click();
  await expect(page.getByRole('img', { name: '₱500 cheaper than before' })).toBeVisible();

  // Travelpayouts goes down: the last real price stays.
  api.samples = new Set(['fares']);
  api.fares = () => [{ ...CEBU_PACIFIC, price: 1000 }];
  const answered = page.waitForResponse(/\/api\/fares/);
  await page.getByRole('button', { name: 'Check prices now' }).click();
  await answered;
  await expect(page.getByRole('status')).toHaveText('Prices checked');
  await expect(page.getByText('₱6,500')).toBeVisible();
  await expect(page.getByText('₱1,000')).toHaveCount(0);

  await page.getByRole('button', { name: 'Remove Manila → Tokyo' }).click();
  await expect(page.getByRole('heading', { name: 'Nothing saved yet' })).toBeVisible();
});

test('settings stay after a reload', async ({ page }) => {
  await page.goto('/settings');
  await page.getByRole('button', { name: 'Filipino' }).click();
  await expect(page.getByRole('heading', { name: 'Wika' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'fil');
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Wika' })).toBeVisible();
});
