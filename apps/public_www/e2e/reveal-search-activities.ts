import { expect, type Page } from '@playwright/test';

/** Expands the first venue when its activities are closed. */
export async function revealSearchActivities(page: Page): Promise<void> {
  const card = page.locator('article.listing-card').first();
  const venue = page
    .locator('article.search-venue-group')
    .filter({ has: page.getByRole('button') })
    .first()
    .getByRole('button');
  // One selector: a full area shows both a card and a venue, and or() then
  // matches two elements.
  const results = page.locator('article.listing-card, article.search-venue-group').first();
  await expect(results).toBeVisible({ timeout: 30_000 });
  // A closed venue keeps its cards in the document. They can report a box
  // while `inert` blocks the click, so open that venue before using a card.
  const closed = await card
    .evaluate((element) => element.closest('[inert]') !== null)
    .catch(() => false);
  if (closed || !(await card.isVisible())) {
    await venue.click();
    await expect
      .poll(() => card.evaluate((element) => element.closest('[inert]') === null))
      .toBe(true);
    await expect(card).toBeVisible();
  }
}
