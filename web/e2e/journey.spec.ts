import { test, expect } from '@playwright/test';

/**
 * Requires the API running with seeded data (`npm run seed` in the repo root).
 * Journey: log in -> create a ticket -> see it in the list.
 */
test('customer logs in, creates a ticket and sees it in the list', async ({ page }) => {
  const title = `E2E printer jam ${Date.now()}`;

  await page.goto('/login');
  await page.getByLabel('Email').fill('customer1@acme.test');
  await page.getByLabel('Password').fill('Password123!');
  await page.getByRole('button', { name: 'Log in' }).click();

  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByTestId('current-role')).toHaveText('customer');

  await page.getByRole('link', { name: 'Tickets' }).first().click();
  await expect(page).toHaveURL(/\/tickets$/);

  await page.getByRole('button', { name: 'New ticket' }).click();
  await page.getByLabel('Title').fill(title);
  await page.getByLabel('Description').fill('The office printer jams on every second page.');
  await page.getByLabel('Priority').selectOption('high');
  await page.getByRole('button', { name: 'Create ticket' }).click();

  await expect(page.getByText(/Ticket #\d+ created/)).toBeVisible();
  await expect(page.getByTestId('ticket-rows').getByRole('link', { name: title })).toBeVisible();

  // and the detail page opens
  await page.getByRole('link', { name: title }).click();
  await expect(page.getByRole('heading', { name: title })).toBeVisible();
});
