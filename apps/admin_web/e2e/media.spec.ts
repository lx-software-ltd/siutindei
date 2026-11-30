import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

import type { Page } from '@playwright/test';

import { test, expect } from './fixtures/test-fixtures';

async function showsBothMarkerColours(adminPage: Page, src: string) {
  const image = adminPage.locator(`img[src="${src}"]`);
  await expect(image).toBeVisible();
  await image.evaluate((element: HTMLImageElement) => element.decode());
  const shot = await image.screenshot();
  const seen = await adminPage.evaluate(async (encoded) => {
    const bytes = Uint8Array.from(atob(encoded), (char) => char.charCodeAt(0));
    const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('canvas');
    }
    context.drawImage(bitmap, 0, 0);
    const data = context.getImageData(0, 0, bitmap.width, bitmap.height).data;
    let red = false;
    let blue = false;
    for (let index = 0; index < data.length; index += 16) {
      const redChannel = data[index] ?? 0;
      const greenChannel = data[index + 1] ?? 0;
      const blueChannel = data[index + 2] ?? 0;
      if (redChannel > 180 && greenChannel < 80 && blueChannel < 80) {
        red = true;
      }
      if (redChannel < 80 && greenChannel < 120 && blueChannel > 160) {
        blue = true;
      }
    }
    return { red, blue };
  }, shot.toString('base64'));
  expect(seen.red).toBe(true);
  expect(seen.blue).toBe(true);
}

test.describe('Media Panel', () => {
  test('adds, reorders, removes, and saves media', async ({ adminPage }) => {
    await adminPage.goto('/admin/dashboard?section=media&org=org-1');
    await expect(
      adminPage.getByRole('heading', { name: 'Test Organization 1' })
    ).toBeVisible();
    await expect(adminPage.getByText('Organization Version 2')).toBeVisible();
    await expect(adminPage.getByRole('heading', { name: 'Media' })).toBeVisible();
    const chooseFiles = adminPage.getByRole('button', { name: 'Choose files' });
    await expect(chooseFiles).toBeVisible();
    const chooseLines = await chooseFiles.evaluate((element) => {
      const range = document.createRange();
      range.selectNodeContents(element);
      return range.getClientRects().length;
    });
    expect(chooseLines).toBe(1);
    await expect(
      adminPage.getByText('A logo must be a PNG or WebP with a transparent pixel.')
    ).toBeVisible();
    await expect(adminPage.getByText(/Drag or use arrows to reorder/)).toHaveCount(0);
    if (existsSync('/opt/cursor/artifacts')) {
      await chooseFiles.locator('xpath=..').screenshot({
        path: '/opt/cursor/artifacts/admin-media-choose-files.png',
      });
    }
    await expect(adminPage.getByRole('button', { name: 'History' })).toHaveCount(0);
    const mediaHeading = adminPage.getByRole('heading', { name: 'Media' });
    const versionControl = adminPage.getByRole('button', { name: 'Version 2 · Latest' });
    const headingBox = await mediaHeading.boundingBox();
    const versionBox = await versionControl.boundingBox();
    const cardBox = await mediaHeading.locator('xpath=ancestor::section[1]').boundingBox();
    expect(headingBox).toBeTruthy();
    expect(versionBox).toBeTruthy();
    expect(cardBox).toBeTruthy();
    expect(versionBox!.x).toBeGreaterThan(headingBox!.x + headingBox!.width);
    expect(cardBox!.x + cardBox!.width - (versionBox!.x + versionBox!.width)).toBeLessThan(48);
    await versionControl.click();
    await adminPage.getByRole('menuitem', { name: /Version 1/ }).click();
    await expect(adminPage.getByText(/Viewing version/)).toHaveCount(0);
    const historicalImage = adminPage.locator(
      'img[src="https://example.com/original.jpg"]'
    );
    await expect(historicalImage).toBeVisible();
    await expect(historicalImage).toHaveClass(/object-contain/);
    await expect(historicalImage).not.toHaveClass(/object-cover/);
    await expect(adminPage.locator('#media-url')).toHaveCount(0);
    await expect(adminPage.getByRole('button', { name: 'Save media' })).toHaveCount(0);
    const backToLatest = adminPage.getByRole('button', { name: 'Back to latest' });
    await expect(backToLatest).toHaveCount(1);
    const imageBox = await historicalImage.boundingBox();
    const backBox = await backToLatest.boundingBox();
    expect(imageBox).toBeTruthy();
    expect(backBox).toBeTruthy();
    expect(backBox!.y).toBeGreaterThan(imageBox!.y);
    await backToLatest.click();

    const mediaInput = adminPage.locator('#media-url');
    await mediaInput.fill('https://example.com/media-one.jpg');
    await adminPage.getByTitle('Add URL').click();

    await mediaInput.fill('https://example.com/media-two.jpg');
    await adminPage.getByTitle('Add URL').click();

    await expect(adminPage.getByRole('button', { name: 'Remove' })).toHaveCount(2);
    const addedImage = adminPage.locator('img[src="https://example.com/media-one.jpg"]');
    await expect(addedImage).toHaveClass(/object-contain/);
    await expect(addedImage).not.toHaveClass(/object-cover/);

    await adminPage.getByRole('button', { name: 'Down' }).first().click();
    await adminPage.getByRole('button', { name: 'Remove' }).first().click();
    await expect(adminPage.getByRole('button', { name: 'Remove' })).toHaveCount(1);

    await adminPage.getByRole('button', { name: 'Save media' }).click();
    await expect(adminPage.getByText('Media saved successfully.')).toBeVisible();
  });

  test('shows the top and bottom of a tall picture and both ends of a wide one', async ({
    adminPage,
  }) => {
    const fixture = (name: string) =>
      readFileSync(path.join(__dirname, 'fixtures', name));
    await adminPage.route('https://example.com/crest.png', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'image/png',
        body: fixture('crest.png'),
      })
    );
    await adminPage.route('https://example.com/banner.png', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'image/png',
        body: fixture('banner.png'),
      })
    );
    await adminPage.goto('/admin/dashboard?section=media&org=org-1');
    const mediaInput = adminPage.locator('#media-url');
    await mediaInput.fill('https://example.com/crest.png');
    await adminPage.getByTitle('Add URL').click();
    await mediaInput.fill('https://example.com/banner.png');
    await adminPage.getByTitle('Add URL').click();

    await showsBothMarkerColours(adminPage, 'https://example.com/crest.png');
    await showsBothMarkerColours(adminPage, 'https://example.com/banner.png');

    if (existsSync('/opt/cursor/artifacts')) {
      const grid = adminPage
        .locator('img[src="https://example.com/crest.png"]')
        .locator('xpath=ancestor::div[contains(@class,"grid")][1]');
      await grid.screenshot({ path: '/opt/cursor/artifacts/admin-media-fit.png' });
    }
  });
});
