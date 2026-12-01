import { expect, type Page } from '@playwright/test';

/** Expands the first venue when its activities are closed. */
export async function revealSearchActivities(page: Page): Promise<void> {
  const card = page.locator('article.listing-card').first();
  const venue = page.locator('article.search-venue-group').first().getByRole('button');
  // One selector: a full area shows both a card and a venue, and or() then
  // matches two elements.
  const results = page.locator('article.listing-card, article.search-venue-group').first();
  await expect(results).toBeVisible({ timeout: 30_000 });
  if (!(await card.isVisible())) {
    await venue.click();
    await expect(card).toBeVisible();
  }
}
