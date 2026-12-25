import { type Page } from '@playwright/test';
import { cards, expect, test } from '../fixtures';

const RESULTS = '/results?from=MNL&to=TYO&depart=2027-04&a=1';

async function pickTokyo(page: Page) {
  await page.getByRole('button', { name: /^To:/ }).click();
  const sheet = page.getByRole('dialog', { name: 'To' });
  await sheet.getByRole('textbox').fill('tokyo');
  await sheet.getByRole('button', { name: /^Tokyo.*TYO$/ }).click();
  await expect(page.getByRole('button', { name: 'To: Tokyo' })).toBeVisible();
}

test('from the home page to a booking site', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Cheapest from Manila in April 2027' })).toBeVisible();
  const search = page.getByRole('button', { name: 'Search flights' });
  await expect(search).toBeDisabled();

  await pickTokyo(page);
  await page.getByRole('button', { name: /^Depart:/ }).click();
  const dates = page.getByRole('dialog', { name: 'Depart' });
  await dates.getByRole('button', { name: 'Next month' }).click();
  await dates.getByRole('button', { name: 'Any day in April 2027' }).click();
  await search.click();

  await expect(page).toHaveURL(/\/results\?.*to=TYO/);
  await expect(page.getByRole('heading', { level: 1, name: 'Manila → Tokyo' })).toBeVisible();
  await expect(cards(page)).toHaveCount(3);
  await expect(page.getByText('3 fares · updated 1h ago')).toBeVisible();

  await page.evaluate(() => {
    window.open = (url) => ((document.title = String(url)), null);
  });
  await cards(page).first().click();
  const sheet = page.getByRole('dialog', { name: 'Where to book' });
  await expect(sheet.getByRole('link', { name: 'Book on Cebu Pacific' })).toBeVisible();
  await sheet.getByRole('link', { name: 'Book on Trip.com' }).click();
  await expect(page).toHaveTitle(/^https:\/\/www\.trip\.com\/.*dcity=mnl&acity=tyo&ddate=2027-04-14/);
});

test('sorting and filtering', async ({ page }) => {
  await page.goto(RESULTS);
  const first = cards(page).first();
  await expect(first).toHaveAccessibleName(/^Cheapest, Cebu Pacific, .*1 stop.*from ₱7,000/);

  await page.getByRole('button', { name: 'Fastest', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Fastest', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(first).toHaveAccessibleName(/Philippine Airlines/);

  await page.getByRole('button', { name: 'ANA', exact: true }).click();
  await expect(cards(page)).toHaveCount(1);
  await expect(first).toHaveAccessibleName(/ANA/);

  await page.getByRole('button', { name: 'Direct only', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'No fares match these filters' })).toBeVisible();
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await expect(cards(page)).toHaveCount(3);
});

test('a round trip needs a return, and any day of the same month will do', async ({ page }) => {
  await page.goto('/');
  await pickTokyo(page);
  await page.getByRole('button', { name: 'Round trip', exact: true }).click();
  await page.getByRole('button', { name: /^Depart:/ }).click();
  await page.getByRole('dialog', { name: 'Depart' }).getByRole('button', { name: /\b14\b/ }).click();

  const search = page.getByRole('button', { name: 'Search flights' });
  await expect(page.getByRole('alert')).toHaveText('Pick a return date or month.');
  await expect(search).toBeDisabled();

  await page.getByRole('button', { name: /^Return:/ }).click();
  await page.getByRole('dialog', { name: 'Return' }).getByRole('button', { name: 'Any day in March 2027' }).click();
  await search.click();
  await expect(page).toHaveURL(/depart=2027-03-14/);
  await expect(page).toHaveURL(/ret=2027-03(&|$)/);
});

test('the price calendar leads to one day', async ({ page }) => {
  await page.goto(RESULTS);
  await page.getByRole('button', { name: 'Price calendar' }).click();
  await expect(page.getByRole('heading', { name: 'April 2027' })).toBeVisible();
  await page.getByRole('button', { name: /₱7,000, Cheapest$/ }).click();
  await expect(page).toHaveURL(/\/results\?.*depart=2027-04-14/);
});

test('fits the screen without scrolling sideways', async ({ page }) => {
  for (const url of ['/', RESULTS, '/calendar?from=MNL&to=TYO&month=2027-04', '/plan', '/flights/mnl-tyo']) {
    await page.goto(url);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), url).toBeLessThanOrEqual(0);
  }
});
