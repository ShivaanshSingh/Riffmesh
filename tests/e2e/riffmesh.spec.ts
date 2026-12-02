import { expect, test } from '@playwright/test';

test('Riffmesh core flow: search -> preview -> add to track -> export', async ({ page }) => {
  await page.goto('/library');
  await expect(page.getByRole('heading', { name: 'Sample Library' })).toBeVisible();

  // Filter / search curated open sample
  const searchInput = page.getByLabel('Search open audio samples');
  await searchInput.fill('Kyoto');
  await page.getByRole('button', { name: 'Search' }).click();

  // Preview sample in global MiniPlayer
  await page.locator('article button[aria-label^="Preview"]').first().click();
  await expect(page.getByLabel('Global audio mini player')).toBeVisible();

  // Open detail drawer and queue sample to Studio
  await page.locator('article button[aria-label^="Inspect waveform"]').first().click();
  await page.getByRole('button', { name: 'Add to Project' }).click();
  await page.getByRole('link', { name: /Open Studio/ }).click();

  await expect(page.getByLabel('Multi-track timeline canvas')).toBeVisible();

  // Open Export Mix & Attribution Modal
  await page.getByRole('button', { name: 'Export Mix' }).click();
  await expect(page.getByRole('heading', { name: /Export Mix/ })).toBeVisible();
  await expect(page.getByText(/ATTRIBUTION\.txt/)).toBeVisible();
});
