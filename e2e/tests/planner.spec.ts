import { PLAN, expect, fare, remember, test } from '../fixtures';

test('from seven questions to trips that fit', async ({ page }) => {
  await page.goto('/plan');
  const next = page.getByRole('button', { name: 'Next', exact: true });
  await expect(page.getByRole('heading', { name: 'Where are you flying from?' })).toBeVisible();
  await next.click();
  await page.getByRole('textbox', { name: 'Budget in pesos' }).fill('500');
  await expect(next).toBeDisabled();
  await page.getByRole('textbox', { name: 'Budget in pesos' }).fill('20000');
  await next.click();
  await page.getByRole('button', { name: 'April 2027', exact: true }).click();
  await next.click();
  await expect(page.getByRole('heading', { name: 'Who is going?' })).toBeVisible();
  await next.click();
  await next.click();
  await expect(page.getByRole('heading', { name: 'How many nights?' })).toBeVisible();
  await next.click();
  await page.getByRole('button', { name: /^Tipid/ }).click();
  await page.getByRole('button', { name: 'Show trips' }).click();

  // Two people to Cebu: flights 1500 × 2 ways × 2, and 1400 a day each for 3 nights.
  await expect(page.getByRole('heading', { level: 1, name: 'Trips for ₱20,000' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 2, name: 'Cebu' })).toBeVisible();
  await expect(page.getByText('₱14,400')).toBeVisible();
  await expect(page.getByText('₱5,600 left')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Tokyo' })).toHaveCount(0);

  await page.getByRole('button', { name: /^See flights from/ }).click();
  for (const part of [/to=CEB/, /depart=2027-04-20/, /ret=2027-04-23/]) await expect(page).toHaveURL(part);
});

test('says so when nothing fits, and shows the closest', async ({ page }) => {
  await remember(page, { plan: { ...PLAN, budget: 5000 } });
  await page.goto('/trip');
  await expect(page.getByRole('heading', { name: 'Nothing fits ₱5,000 yet' })).toBeVisible();
  await expect(page.getByText('₱9,400 over')).toBeVisible();
});

test('says so when there are no fares', async ({ page, api }) => {
  api.popular = [];
  await remember(page, { plan: PLAN });
  await page.goto('/trip');
  await expect(page.getByRole('heading', { name: 'No trips to show yet' })).toBeVisible();
});

test('a real price never mixes with a sample', async ({ page, api }) => {
  api.samples = new Set(['fares']);
  api.fares = () => [fare({ to: 'CEB', price: 100, returnAt: '2027-04-23T10:00:00+08:00' })];
  await remember(page, { plan: PLAN });
  await page.goto('/trip');
  await expect(page.getByText('Checking real round-trip fares for the top picks…')).toHaveCount(0);
  await expect(page.getByText('₱14,400')).toBeVisible();
});

test('a long weekend keeps its own dates', async ({ page }) => {
  await remember(page, { plan: { ...PLAN, when: 'longweekend', depart: '2027-04-09', nights: 2 } });
  await page.goto('/trip');
  await expect(page.getByText(/^Your dates: .*\b9\b.*\b11\b/)).toBeVisible();
  await expect(page.getByText(/^No fare found for your exact dates\..*\b20\b/)).toBeVisible();
});

test('answers for a month that has passed are asked again', async ({ page }) => {
  await remember(page, { plan: { ...PLAN, month: '2027-02' } });
  await page.goto('/trip');
  await expect(page.getByRole('heading', { name: 'Start with a few questions' })).toBeVisible();
});
