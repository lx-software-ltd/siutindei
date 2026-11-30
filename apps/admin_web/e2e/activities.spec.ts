import { existsSync } from 'node:fs';

import { test, expect, mockActivities, mockOrganizations } from './fixtures/test-fixtures';

test.describe('Activities Panel', () => {
  test.beforeEach(async ({ adminPage }) => {
  await adminPage.goto('/admin/dashboard?section=activities&org=org-1');
  });

  test('should display the activities form', async ({ adminPage }) => {
    await adminPage.getByRole('button', { name: 'New activity' }).click();

    await expect(adminPage.getByLabel('Category')).toBeVisible();
    await expect(adminPage.getByLabel('Name')).toBeVisible();
    await expect(adminPage.getByLabel('Description')).toBeVisible();
    await expect(
      adminPage
        .getByRole('button', { name: 'Select English (en)' })
        .first()
    ).toBeVisible();
    await expect(
      adminPage
        .getByRole('button', { name: 'Select Chinese (zh)' })
        .first()
    ).toBeVisible();
    await expect(
      adminPage
        .getByRole('button', { name: 'Select Cantonese (yue)' })
        .first()
    ).toBeVisible();
    await expect(adminPage.getByLabel('Age Min')).toBeVisible();
    await expect(adminPage.getByLabel('Age Max')).toBeVisible();
    await expect(adminPage.getByLabel('Source URL')).toBeVisible();
    await expect(adminPage.getByLabel('Source note')).toBeVisible();

    // Check for submit button
    await expect(adminPage.getByRole('button', { name: 'Create' })).toBeVisible();
  });

  test('should display existing activities table', async ({ adminPage }) => {
    // Check for existing activities section
    await expect(adminPage.getByRole('table', { name: 'Activities' })).toBeVisible();

    // Check for table headers
    await expect(adminPage.getByRole('columnheader', { name: 'Name' })).toBeVisible();
    await expect(adminPage.getByRole('columnheader', { name: 'Category' })).toBeVisible();
    await expect(adminPage.getByRole('columnheader', { name: 'Age Range' })).toBeVisible();
    await expect(adminPage.getByRole('columnheader', { name: 'Version' })).toHaveCount(0);
    await expect(adminPage.getByRole('cell', { name: 'v1' })).toHaveCount(0);
    await adminPage.getByRole('row', { name: /Swimming Class/ }).first().click();
    await expect(adminPage.getByText('Organization Version 2')).toBeVisible();
    const editor = adminPage.getByTestId('admin-editor-panel');
    const accessory = editor.getByTestId('admin-editor-accessory');
    const version = accessory.getByRole('button', { name: 'Version 1 · Latest' });
    await expect(version).toBeVisible();
    await expect(adminPage.getByRole('button', { name: 'History' })).toHaveCount(0);
    const editorBox = await editor.boundingBox();
    const versionBox = await version.boundingBox();
    const nameBox = await editor.getByLabel('Name').boundingBox();
    expect(editorBox).toBeTruthy();
    expect(versionBox).toBeTruthy();
    expect(nameBox).toBeTruthy();
    expect(versionBox!.y).toBeLessThan(nameBox!.y);
    expect(
      Math.abs(versionBox!.x + versionBox!.width - (editorBox!.x + editorBox!.width))
    ).toBeLessThan(32);
    await expect(adminPage.getByRole('columnheader', { name: 'Operations' })).toBeVisible();

    // Check for activity data
    await expect(adminPage.getByText('Swimming Class')).toBeVisible();
    await expect(adminPage.getByText('Art Workshop')).toBeVisible();
    await expect(
      adminPage.getByRole('cell', { name: 'Sport / Water Sports' })
    ).toBeVisible();
  });

  test('should validate required fields on submit', async ({ adminPage }) => {
    // Try to submit empty form
    await adminPage.getByRole('button', { name: 'New activity' }).click();
    await adminPage.getByRole('button', { name: 'Create' }).click();

    // Should show error message
    await expect(adminPage.getByText('Organization and name are required.')).toBeVisible();
  });

  test('should validate age range is numeric', async ({ adminPage }) => {
    await adminPage.getByRole('button', { name: 'New activity' }).click();
    // Fill required fields but leave age range empty
    await adminPage.getByLabel('Category').selectOption({ label: 'Sport' });
    await adminPage.getByLabel('Subcategory').selectOption({ label: 'Water Sports' });
    await adminPage.getByLabel('Name').fill('Test Activity');

    // Submit without age range
    await adminPage.getByRole('button', { name: 'Create' }).click();

    // Should show error message about age range
    await expect(adminPage.getByText('Age range must be numeric.')).toBeVisible();
  });

  test('should validate age min is less than age max', async ({ adminPage }) => {
    await adminPage.getByRole('button', { name: 'New activity' }).click();
    // Fill form with invalid age range
    await adminPage.getByLabel('Category').selectOption({ label: 'Sport' });
    await adminPage.getByLabel('Subcategory').selectOption({ label: 'Water Sports' });
    await adminPage.getByLabel('Name').fill('Test Activity');
    await adminPage.getByLabel('Age Min').fill('10');
    await adminPage.getByLabel('Age Max').fill('5'); // Max less than min

    // Submit
    await adminPage.getByRole('button', { name: 'Create' }).click();

    // Should show error message
    await expect(adminPage.getByText('Age min cannot exceed age max.').first()).toBeVisible();
  });

  test('should store an age max over 18 as 18', async ({ adminPage }) => {
    await adminPage.getByRole('button', { name: 'New activity' }).click();
    await adminPage.getByLabel('Category').selectOption({ label: 'Sport' });
    await adminPage.getByLabel('Subcategory').selectOption({ label: 'Water Sports' });
    await adminPage.getByLabel('Name').fill('Test Activity');
    await adminPage.getByLabel('Age Min').fill('5');
    await adminPage.getByLabel('Age Max').fill('19');

    const posted = adminPage.waitForRequest(
      (request) =>
        request.method() === 'POST' && request.url().includes('/activities')
    );
    await adminPage.getByRole('button', { name: 'Create' }).click();

    await expect(adminPage.getByText('Age min cannot exceed age max.')).toHaveCount(0);
    expect((await posted).postDataJSON()).toMatchObject({ age_min: 5, age_max: 18 });
  });

  test('should fill out the activity form', async ({ adminPage }) => {
    await adminPage.getByRole('button', { name: 'New activity' }).click();
    // Select organization
    await adminPage.getByLabel('Category').selectOption({ label: 'Sport' });
    await adminPage.getByLabel('Subcategory').selectOption({ label: 'Water Sports' });

    // Fill name
    await adminPage.getByLabel('Name').fill('New Test Activity');

    // Fill description
    await adminPage.getByLabel('Description').fill('This is a test activity description');

    // Fill age range
    await adminPage.getByLabel('Age Min').fill('3');
    await adminPage.getByLabel('Age Max').fill('12');

    // Verify form is filled
    await expect(adminPage.getByLabel('Name')).toHaveValue('New Test Activity');
    await expect(adminPage.getByLabel('Description')).toHaveValue(
      'This is a test activity description'
    );
    await expect(adminPage.getByLabel('Age Min')).toHaveValue('3');
    await expect(adminPage.getByLabel('Age Max')).toHaveValue('12');
  });

  test('takes the kind from a fixed root category', async ({ adminPage }) => {
    await adminPage.getByRole('button', { name: 'New activity' }).click();
    await adminPage.getByLabel('Category').selectOption({ label: 'Places to play' });
    await adminPage
      .getByLabel('Subcategory')
      .selectOption({ label: 'Playground and park' });
    const kind = adminPage.getByLabel('Listing kind');
    await expect(kind).toHaveValue('place');
    await expect(kind).toBeDisabled();
    await expect(adminPage.getByText('Set by the category: Places to play.')).toBeVisible();
  });

  test('should create a new activity', async ({ adminPage }) => {
    await adminPage.getByRole('button', { name: 'New activity' }).click();
    // Fill the form completely
    await adminPage.getByLabel('Category').selectOption({ label: 'Sport' });
    await adminPage.getByLabel('Subcategory').selectOption({ label: 'Water Sports' });
    await adminPage.getByLabel('Name').fill('New Swimming Class');
    await adminPage.getByLabel('Description').fill('Learn advanced swimming techniques');
    await adminPage.getByLabel('Age Min').fill('8');
    await adminPage.getByLabel('Age Max').fill('18');

    // Submit the form
    await adminPage.getByRole('button', { name: 'Create' }).click();

    // Form should be reset after successful creation
  });

  test('should show edit form when clicking row', async ({ adminPage }) => {
    // Wait for the table to load
    await expect(adminPage.getByText('Swimming Class')).toBeVisible();

    // Click first activity row
    await adminPage.getByRole('row', { name: /Swimming Class/ }).first().click();

    await expect(adminPage.getByRole('button', { name: 'Update' })).toBeVisible();
    await expect(adminPage.getByRole('button', { name: 'Cancel' })).toHaveCount(0);
  });

  test('should populate form with existing data when editing', async ({ adminPage }) => {
    // Wait for the table to load
    await expect(adminPage.getByText('Swimming Class')).toBeVisible();

    // Click row
    await adminPage.getByRole('row', { name: /Swimming Class/ }).first().click();

    // Form should be populated with existing data
    await expect(adminPage.getByLabel('Name')).toHaveValue('Swimming Class');
    await expect(adminPage.getByLabel('Description')).toHaveValue('Learn to swim');
    await expect(adminPage.getByLabel('Source URL')).toHaveValue(
      'https://lcsd.example/swim'
    );
    await expect(adminPage.getByLabel('Source note')).toHaveValue('Class listing');
    await expect(adminPage.getByLabel('Age Min')).toHaveValue('5');
    await expect(adminPage.getByLabel('Age Max')).toHaveValue('12');
  });

  test('should cancel editing and reset form', async ({ adminPage }) => {
    // Wait for the table to load
    await expect(adminPage.getByText('Swimming Class')).toBeVisible();

    // Click row
    await adminPage.getByRole('row', { name: /Swimming Class/ }).first().click();

    // Verify we're in edit mode
    await expect(adminPage.getByRole('button', { name: 'Update' })).toBeVisible();

    await adminPage.getByRole('row', { name: /Swimming Class/ }).first().click();

    await expect(adminPage.getByRole('button', { name: 'New activity' })).toBeVisible();
    await expect(adminPage.getByLabel('Name')).toHaveCount(0);
  });

  test('should have delete button for each activity', async ({ adminPage }) => {
    // Wait for the table to load
    await expect(adminPage.getByText('Swimming Class')).toBeVisible();

    // Each row should have a Delete button
    const deleteButtons = adminPage.getByRole('button', { name: 'Delete' });
    await expect(deleteButtons).toHaveCount(2); // We have 2 mock activities
  });

  test('should display age range in the table', async ({ adminPage }) => {
    // Wait for the table to load
    await expect(adminPage.getByText('Swimming Class')).toBeVisible();

    // Check age ranges are displayed
    await expect(adminPage.getByRole('cell', { name: '5–12' })).toBeVisible();
    await expect(adminPage.getByRole('cell', { name: '3–10' })).toBeVisible();
  });

  test('lists every activity without a search bar', async ({ adminPage }) => {
    await expect(adminPage.getByText('Swimming Class')).toBeVisible();
    await expect(adminPage.getByText('Art Workshop')).toBeVisible();
    await expect(adminPage.getByTestId('admin-filter-bar')).toHaveCount(0);
    await expect(
      adminPage.getByPlaceholder('Name, description, or category')
    ).toHaveCount(0);
    await expect(adminPage.getByText('No activities match your search.')).toHaveCount(0);
  });

  test('adds a subcategory and offers it on another activity', async ({ adminPage }) => {
    await adminPage.getByRole('button', { name: 'New activity' }).click();
    await adminPage.getByLabel('Category').selectOption({ label: 'Sport' });
    await adminPage
      .getByLabel('Subcategory')
      .selectOption({ label: '— Add a new subcategory —' });
    await expect(adminPage.getByLabel('New subcategory')).toBeVisible();
    await adminPage.getByRole('button', { name: 'Add subcategory' }).click();
    await expect(adminPage.getByText('Enter a subcategory name.')).toBeVisible();

    const created = adminPage.waitForResponse(
      (response) =>
        response.url().includes('/admin/activity-categories') &&
        response.request().method() === 'POST'
    );
    await adminPage.getByLabel('New subcategory').fill('Kayaking');
    await adminPage.getByRole('button', { name: 'Add subcategory' }).click();
    const response = await created;
    const body = (await response.json()) as { id: string; parent_id: string };
    expect(body.parent_id).toBe('cat-sport');
    await expect(adminPage.getByLabel('Subcategory')).toHaveValue(body.id);
    await expect(adminPage.getByRole('option', { name: 'Kayaking' })).toHaveCount(1);

    await adminPage.getByRole('row', { name: /Swimming Class/ }).first().click();
    await adminPage.getByRole('button', { name: 'Discard changes' }).click();
    await expect(adminPage.getByLabel('Name')).toHaveValue('Swimming Class');
    await expect(adminPage.getByRole('option', { name: 'Kayaking' })).toHaveCount(1);
    await adminPage.getByLabel('Subcategory').selectOption({ label: 'Kayaking' });
    await expect(adminPage.getByLabel('Subcategory')).toHaveValue(body.id);
  });
});

test.describe('Activities Panel - Form Validation', () => {
  test.beforeEach(async ({ adminPage }) => {
    await adminPage.goto('/admin/dashboard?section=activities&org=org-1');
  });

  test('should accept valid age range with 0 as minimum', async ({ adminPage }) => {
    await adminPage.getByRole('button', { name: 'New activity' }).click();
    // Fill form with 0 as minimum age
    await adminPage.getByLabel('Category').selectOption({ label: 'Sport' });
    await adminPage.getByLabel('Subcategory').selectOption({ label: 'Water Sports' });
    await adminPage.getByLabel('Name').fill('Baby Activity');
    await adminPage.getByLabel('Age Min').fill('0');
    await adminPage.getByLabel('Age Max').fill('3');

    // Submit should work (no validation error about age range)
    await adminPage.getByRole('button', { name: 'Create' }).click();

    // Should not show age validation error
    await expect(adminPage.getByText('Age min cannot exceed age max.')).toHaveCount(0);
  });

  test('should accept equal age min and max', async ({ adminPage }) => {
    await adminPage.getByRole('button', { name: 'New activity' }).click();
    await adminPage.getByLabel('Category').selectOption({ label: 'Sport' });
    await adminPage.getByLabel('Subcategory').selectOption({ label: 'Water Sports' });
    await adminPage.getByLabel('Name').fill('Test Activity');
    await adminPage.getByLabel('Age Min').fill('5');
    await adminPage.getByLabel('Age Max').fill('5');

    const posted = adminPage.waitForRequest(
      (request) =>
        request.method() === 'POST' && request.url().includes('/activities')
    );
    await adminPage.getByRole('button', { name: 'Create' }).click();

    await expect(adminPage.getByText('Age min cannot exceed age max.')).toHaveCount(0);
    expect((await posted).postDataJSON()).toMatchObject({ age_min: 5, age_max: 5 });
  });

  test('pins an existing photo on an activity', async ({ adminPage }) => {
    const photo = 'https://images.example/pool.jpg';
    const logo = 'https://images.example/logo.png';
    await adminPage.route('**/api/mock/**/admin/organizations/org-1', async (route) => {
      if (route.request().method() !== 'GET') {
        await route.fallback();
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          ...mockOrganizations[0],
          media_urls: [logo, photo],
          logo_media_url: logo,
        }),
      });
    });
    await adminPage.route('**/api/mock/**/admin/activities/activity-1', async (route) => {
      if (route.request().method() !== 'PUT') {
        await route.fallback();
        return;
      }
      const body = route.request().postDataJSON();
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          id: 'activity-1',
          ...body,
          updated_at: new Date().toISOString(),
        }),
      });
    });
    await adminPage.reload();
    await adminPage.getByRole('row', { name: /Swimming Class/ }).first().click();
    await adminPage.getByRole('radio', { name: 'pool.jpg' }).check();
    if (existsSync('/opt/cursor/artifacts')) {
      await adminPage
        .getByText('Automatic', { exact: true })
        .locator('xpath=ancestor::div[contains(@class,"space-y-2")]')
        .screenshot({ path: '/opt/cursor/artifacts/activity-tile-pin.png' });
    }
    const saved = adminPage.waitForRequest(
      (request) =>
        request.method() === 'PUT' && request.url().includes('/activities/activity-1')
    );
    await adminPage.getByRole('button', { name: 'Update' }).click();
    expect((await saved).postDataJSON()).toMatchObject({ tile_media_url: photo });
  });

  test('drops a pin that is no longer in media', async ({ adminPage }) => {
    const photo = 'https://images.example/pool.jpg';
    const logo = 'https://images.example/logo.png';
    const gone = 'https://images.example/gone.jpg';
    await adminPage.route('**/api/mock/**/admin/organizations/org-1', async (route) => {
      if (route.request().method() !== 'GET') {
        await route.fallback();
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          ...mockOrganizations[0],
          media_urls: [logo, photo],
          logo_media_url: logo,
        }),
      });
    });
    await adminPage.route('**/api/mock/**/admin/activities?*', async (route) => {
      if (route.request().method() !== 'GET') {
        await route.fallback();
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          items: [{ ...mockActivities[0], tile_media_url: gone }],
          next_cursor: null,
        }),
      });
    });
    await adminPage.route('**/api/mock/**/admin/activities/activity-1', async (route) => {
      if (route.request().method() !== 'PUT') {
        await route.fallback();
        return;
      }
      const body = route.request().postDataJSON();
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          id: 'activity-1',
          ...body,
          updated_at: new Date().toISOString(),
        }),
      });
    });
    await adminPage.reload();
    await adminPage.getByRole('row', { name: /Swimming Class/ }).first().click();
    await expect(adminPage.getByRole('radio', { name: 'Automatic' })).toBeChecked();
    const saved = adminPage.waitForRequest(
      (request) =>
        request.method() === 'PUT' && request.url().includes('/activities/activity-1')
    );
    await adminPage.getByRole('button', { name: 'Update' }).click();
    expect((await saved).postDataJSON()).toMatchObject({ tile_media_url: null });
  });

  test('should use number input for age fields', async ({ adminPage }) => {
    await adminPage.getByRole('button', { name: 'New activity' }).click();
    // Check that age inputs are type="number"
    const ageMinInput = adminPage.getByLabel('Age Min');
    const ageMaxInput = adminPage.getByLabel('Age Max');

    await expect(ageMinInput).toHaveAttribute('type', 'number');
    await expect(ageMaxInput).toHaveAttribute('type', 'number');
  });
});
