import { expect, type Locator, type Page } from '@playwright/test';

/**
 * The first activity a person can open. A venue with several activities
 * contributes its listing card. A venue with one activity is itself the link.
 */
export function activityResultLink(page: Page): Locator {
  return page
    .locator('article.listing-card h3 a, a.search-venue-group__activity')
    .first();
}

/** Expands the venue that holds the first listing card, when that card is closed. */
export async function revealSearchActivities(page: Page): Promise<void> {
  const card = page.locator('article.listing-card').first();
  const results = page.locator('article.listing-card, article.search-venue-group').first();
  await expect(results).toBeVisible({ timeout: 30_000 });
  if ((await card.count()) === 0) {
    await expect(activityResultLink(page)).toBeVisible();
    return;
  }
  // A closed venue keeps its cards in the document. They can report a box
  // while `inert` blocks the click, so open that venue before using a card.
  const closed = await card
    .evaluate((element) => element.closest('[inert]') !== null)
    .catch(() => false);
  if (closed || !(await card.isVisible())) {
    const venue = card
      .locator('xpath=ancestor::article[contains(@class,"search-venue-group")][1]')
      .getByRole('button');
    await venue.click();
    await expect
      .poll(() => card.evaluate((element) => element.closest('[inert]') === null))
      .toBe(true);
    await expect(card).toBeVisible();
  }
}
