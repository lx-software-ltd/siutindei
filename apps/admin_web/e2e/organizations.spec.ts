import {
  test,
  expect,
  mockOrganizations,
  mockCognitoUsers,
  showAllCatalogNeighbourhoods,
  catalogScopeDefaultName,
  MOCK_STANLEY_AREA_ID,
} from './fixtures/test-fixtures';

test.describe('Catalog default area', () => {
  test('opens Catalog on the SEARCH_AREA_SCOPE neighbourhood', async ({
    adminPage,
  }) => {
    const listRequests: string[] = [];
    adminPage.on('request', (request) => {
      if (
        request.method() === 'GET' &&
        request.url().includes('/admin/org-review') &&
        !request.url().includes('/summary')
      ) {
        listRequests.push(request.url());
      }
    });
    await adminPage.goto('/admin/dashboard?section=catalog');
    await expect(adminPage.getByLabel('Neighbourhood')).toHaveValue(
      catalogScopeDefaultName()
    );
    await expect(adminPage.getByText('Stanley Beach Club')).toBeVisible();
    await expect(adminPage.getByText('Test Organization 1')).toHaveCount(0);
    await expect(adminPage.getByText('Test Organization 2')).toHaveCount(0);
    expect(listRequests.length).toBeGreaterThan(0);
    expect(listRequests[0]).toContain(`area_id=${MOCK_STANLEY_AREA_ID}`);
    for (const url of listRequests) {
      expect(url).toContain(`area_id=${MOCK_STANLEY_AREA_ID}`);
    }
  });
});

test.describe('Organizations Panel', () => {
  test.beforeEach(async ({ adminPage }) => {
    await adminPage.goto('/admin/dashboard?section=catalog');
    await showAllCatalogNeighbourhoods(adminPage);
  });

  test('should display the organizations form', async ({ adminPage }) => {
    await adminPage.getByRole('button', { name: 'New organization', exact: true }).click();
    await expect(
      adminPage.getByRole('heading', { name: 'New organization' })
    ).toBeVisible();
    await expect(adminPage.getByRole('heading', { name: 'Details' })).toBeVisible();
    await expect(adminPage.getByText('operational', { exact: true })).toHaveCount(0);
    await expect(adminPage.getByText('pending review', { exact: true })).toHaveCount(0);

    // Check form fields
    await expect(adminPage.getByLabel('Name')).toBeVisible();
    await expect(adminPage.getByLabel('Manager')).toBeVisible();
    await expect(adminPage.getByLabel('Description', { exact: true })).toBeVisible();
    await expect(
      adminPage.getByLabel('Source', { exact: true }).getByRole('option', {
        name: 'Manual',
        exact: true,
      })
    ).toHaveCount(1);
    await expect(
      adminPage.getByLabel('Source', { exact: true }).getByRole('option', {
        name: 'Recommendation',
        exact: true,
      })
    ).toHaveCount(1);
    await expect(
      adminPage.getByLabel('Source', { exact: true }).getByRole('option', {
        name: 'None',
        exact: true,
      })
    ).toHaveCount(0);
    await expect(adminPage.getByLabel('Source URL')).toBeVisible();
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
    await expect(adminPage.locator('#org-email')).toBeVisible();
    await expect(adminPage.getByLabel('Website')).toBeVisible();
    await expect(adminPage.getByRole('link', { name: 'Send a new email' })).toHaveCount(0);
    await expect(adminPage.getByRole('link', { name: 'Open the website' })).toHaveCount(0);
    await expect(
      adminPage.getByRole('link', { name: 'Start a new chat (whatsapp)' })
    ).toHaveCount(0);
    const emailBox = await adminPage.locator('#org-email').boundingBox();
    const websiteBox = await adminPage.locator('#org-website').boundingBox();
    expect(emailBox && websiteBox).toBeTruthy();
    expect(Math.abs((emailBox?.y ?? 0) - (websiteBox?.y ?? 0))).toBeLessThan(8);
    await expect(adminPage.getByLabel('Phone country')).toBeVisible();
    await expect(adminPage.getByLabel('Phone number')).toBeVisible();
    await expect(adminPage.locator('#org-whatsapp')).toBeVisible();
    await expect(adminPage.locator('#org-twitter')).toBeVisible();
    await expect(adminPage.locator('#org-wechat')).toBeVisible();
    await expect(
      adminPage.getByText(
        'Catalog and page attribution, stored separately from the description.'
      )
    ).toHaveCount(0);
    await expect(
      adminPage.getByText('Use @handle or https:// URLs for each network.')
    ).toHaveCount(0);

    // Check for submit button
    await expect(adminPage.getByRole('button', { name: 'Create' })).toBeVisible();
  });

  test('should display the catalog of organizations', async ({ adminPage }) => {
    await expect(adminPage.getByRole('table', { name: 'Catalog' })).toBeVisible();
    const kpiCards = adminPage.getByTestId('admin-kpi-card');
    await expect(kpiCards).toHaveCount(4);
    for (const card of await kpiCards.all()) {
      await expect(card).toHaveCSS('background-color', 'rgb(255, 255, 255)');
    }
    await expect(kpiCards).toContainText([
      'Pending review',
      'With missing details',
      'Approved',
      'Added since rejected',
    ]);

    await expect(adminPage.getByRole('columnheader', { name: 'Name' })).toBeVisible();
    await expect(adminPage.getByRole('columnheader', { name: 'Review' })).toBeVisible();
    await expect(adminPage.getByRole('columnheader', { name: 'Contact' })).toHaveCount(0);
    await expect(adminPage.getByRole('columnheader', { name: 'Email' })).toHaveCount(0);
    await expect(adminPage.getByRole('columnheader', { name: 'Phone' })).toHaveCount(0);
    await expect(adminPage.getByRole('columnheader', { name: 'Manager' })).toHaveCount(0);
    await expect(adminPage.getByRole('columnheader', { name: 'Import', exact: true })).toBeVisible();
    await expect(adminPage.getByRole('columnheader', { name: 'Import job' })).toHaveCount(0);
    await expect(adminPage.getByRole('columnheader', { name: 'Version' })).toHaveCount(0);
    await expect(adminPage.getByRole('cell', { name: 'v2' })).toHaveCount(0);
    const reviewFilter = adminPage.locator('#review-status-filter');
    await expect(reviewFilter).toHaveValue('');
    await expect(
      reviewFilter.getByRole('option', { name: 'Pending', exact: true })
    ).toHaveCount(1);
    const sourceFilter = adminPage.locator('#review-source-filter');
    await expect(sourceFilter).toHaveValue('');
    for (const label of [
      'Any source',
      'Manual',
      'LCSD',
      'EDB',
      'SWD',
      'Places',
      'Competitor',
      'Recommendation',
    ]) {
      await expect(
        sourceFilter.getByRole('option', { name: label, exact: true })
      ).toHaveCount(1);
    }
    await expect(
      reviewFilter.getByRole('option', { name: 'Pending review' })
    ).toHaveCount(0);
    await expect(adminPage.getByText('First test organization')).toHaveCount(0);
    await expect(
      adminPage.getByRole('cell', { name: 'Pending', exact: true }).first()
    ).toBeVisible();
    await expect(
      adminPage.getByRole('cell', { name: /pending review/i })
    ).toHaveCount(0);
    await expect(adminPage.getByText('Test Organization 1')).toBeVisible();
    await expect(adminPage.getByText('Test Organization 2')).toBeVisible();
    await expect(adminPage.getByRole('cell', { name: 'contact@org-one.test' })).toHaveCount(0);
    await expect(adminPage.getByRole('cell', { name: '12345678' })).toHaveCount(0);
    await expect(adminPage.getByText('No phone')).toHaveCount(0);
    await expect(adminPage.getByText('No manager')).toHaveCount(0);
    const importedAt = await adminPage.evaluate(() => {
      const date = new Date('2024-02-01T00:00:00Z');
      const monthDay = date.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
      });
      const hours24 = date.getHours();
      const period = hours24 >= 12 ? 'PM' : 'AM';
      const hours12 = hours24 % 12 || 12;
      const pad = (value: number) => String(value).padStart(2, '0');
      return `${monthDay}, ${pad(hours12)}:${pad(date.getMinutes())} ${period}`;
    });
    const importedRow = adminPage.getByRole('row', { name: /Test Organization 1/ });
    await expect(importedRow).toContainText(importedAt);
    await expect(importedRow).toContainText('LCSD');
    await expect(importedRow).not.toContainText('job-1');
    const neverImported = adminPage.getByRole('row', { name: /Quiet Hall/ });
    await expect(neverImported).toContainText('—');
    await expect(neverImported).toContainText('Manual');
    await expect(
      adminPage.getByRole('row', { name: /Test Organization 2/ })
    ).toContainText('Manual');
    await expect(neverImported).not.toContainText('job-');
    await adminPage
      .getByRole('table', { name: 'Catalog' })
      .screenshot({ path: '/opt/cursor/artifacts/catalog-import-column.png' });
    await expect(adminPage.getByRole('cell', { name: 'manager-user-id-456' })).toHaveCount(0);
    await expect(adminPage.getByText('Manager manager-user-id-456')).toHaveCount(0);
  });

  test('filters the catalog by source', async ({ adminPage }) => {
    await expect(adminPage.getByText('Test Organization 2')).toBeVisible();
    await adminPage.screenshot({
      path: '/opt/cursor/artifacts/catalog-source-filter-any.png',
    });
    const requestPromise = adminPage.waitForRequest(
      (request) =>
        request.method() === 'GET' &&
        request.url().includes('/admin/org-review') &&
        !request.url().includes('/summary') &&
        new URL(request.url()).searchParams.get('source') === 'lcsd'
    );
    await adminPage.locator('#review-source-filter').selectOption('lcsd');
    await requestPromise;
    await expect(
      adminPage.getByRole('cell', { name: 'Test Organization 1', exact: true })
    ).toBeVisible();
    await expect(adminPage.getByText('Test Organization 2')).toHaveCount(0);
    await expect(adminPage.getByText('Quiet Hall')).toHaveCount(0);
    await adminPage.screenshot({
      path: '/opt/cursor/artifacts/catalog-source-filter-lcsd.png',
    });

    await adminPage.getByRole('button', { name: 'Map' }).click();
    await expect(adminPage.locator('#review-source-filter')).toHaveValue('lcsd');
    await expect(adminPage.getByText('1 organization has no map pin.')).toBeVisible();
    await expect(adminPage.getByText('Test Organization 2')).toHaveCount(0);
    await expect(adminPage.getByText('Quiet Hall')).toHaveCount(0);
    await adminPage.screenshot({
      path: '/opt/cursor/artifacts/catalog-source-filter-map.png',
    });
  });

  test('offers Manual as a catalog source', async ({ adminPage }) => {
    const sourceFilter = adminPage.locator('#review-source-filter');
    await expect(
      sourceFilter.getByRole('option', { name: 'Manual', exact: true })
    ).toHaveCount(1);
    await expect(
      sourceFilter.getByRole('option', { name: 'None', exact: true })
    ).toHaveCount(0);
    await sourceFilter.selectOption('manual');
    await expect(sourceFilter).toHaveValue('manual');
    await expect(adminPage.getByText('Test Organization 2')).toBeVisible();
    await expect(adminPage.getByText('Quiet Hall')).toBeVisible();
    await expect(
      adminPage.getByRole('cell', { name: 'Test Organization 1', exact: true })
    ).toHaveCount(0);
    await adminPage.screenshot({
      path: '/opt/cursor/artifacts/catalog-source-filter-manual.png',
    });

    await adminPage.getByRole('button', { name: 'New organization', exact: true }).click();
    const sourceField = adminPage.getByLabel('Source', { exact: true });
    await expect(sourceField).toHaveValue('manual');
    await expect(
      sourceField.getByRole('option', { name: 'Manual', exact: true })
    ).toHaveCount(1);
    await expect(
      sourceField.getByRole('option', { name: 'None', exact: true })
    ).toHaveCount(0);
    await adminPage.screenshot({
      path: '/opt/cursor/artifacts/org-editor-source-manual.png',
    });
  });

  test('offers Recommendation as a catalog source', async ({ adminPage }) => {
    const sourceFilter = adminPage.locator('#review-source-filter');
    await expect(
      sourceFilter.getByRole('option', { name: 'Recommendation', exact: true })
    ).toHaveCount(1);
    await sourceFilter.selectOption('recommendation');
    await expect(sourceFilter).toHaveValue('recommendation');
    await adminPage.screenshot({
      path: '/opt/cursor/artifacts/catalog-source-filter-recommendation.png',
    });

    await adminPage.getByRole('button', { name: 'New organization', exact: true }).click();
    const sourceField = adminPage.getByLabel('Source', { exact: true });
    await expect(
      sourceField.getByRole('option', { name: 'Recommendation', exact: true })
    ).toHaveCount(1);
    await sourceField.selectOption('recommendation');
    await expect(sourceField).toHaveValue('recommendation');
    await adminPage.screenshot({
      path: '/opt/cursor/artifacts/org-editor-source-recommendation.png',
    });
  });

  test('filters the catalog by an import time', async ({ adminPage }) => {
    const listed = adminPage.waitForRequest((request) => {
      const url = new URL(request.url());
      return (
        request.method() === 'GET' &&
        url.pathname.endsWith('/admin/imports') &&
        url.searchParams.get('limit') === '20'
      );
    });
    await adminPage.reload();
    await listed;
    await showAllCatalogNeighbourhoods(adminPage);

    const imports = adminPage.locator('#review-import-filter');
    const name = adminPage.locator('#review-name-filter');
    const sort = adminPage.locator('#review-sort');
    await expect(imports).toHaveValue('');
    await expect(imports.locator('option').first()).toHaveText('All imports');
    const followsName = await name.evaluate((nameField, importId) => {
      const importField = document.getElementById(importId);
      const sortField = document.getElementById('review-sort');
      if (!importField || !sortField) {
        return false;
      }
      const afterName =
        nameField.compareDocumentPosition(importField) &
        Node.DOCUMENT_POSITION_FOLLOWING;
      const beforeSort =
        importField.compareDocumentPosition(sortField) &
        Node.DOCUMENT_POSITION_FOLLOWING;
      return Boolean(afterName && beforeSort);
    }, 'review-import-filter');
    expect(followsName).toBe(true);
    await expect(sort).toBeVisible();

    const values = await imports.locator('option').evaluateAll((options) =>
      options.map((option) => (option as HTMLOptionElement).value)
    );
    expect(values[0]).toBe('');
    expect(values).toEqual([
      '',
      '2024-02-01T00:00:00Z',
      '2024-01-15T00:00:00Z',
      '2024-01-20T00:00:00Z',
    ]);
    const importedAt = await adminPage.evaluate(() => {
      const date = new Date('2024-02-01T00:00:00Z');
      const monthDay = date.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
      });
      const hours24 = date.getHours();
      const period = hours24 >= 12 ? 'PM' : 'AM';
      const hours12 = hours24 % 12 || 12;
      const pad = (value: number) => String(value).padStart(2, '0');
      return `${monthDay}, ${pad(hours12)}:${pad(date.getMinutes())} ${period}`;
    });
    await expect(
      imports.locator('option[value="2024-02-01T00:00:00Z"]')
    ).toHaveText(importedAt);

    const requestPromise = adminPage.waitForRequest((request) => {
      if (request.method() !== 'GET' || request.url().includes('/summary')) {
        return false;
      }
      const url = new URL(request.url());
      return (
        url.pathname.includes('/admin/org-review') &&
        url.searchParams.get('import_job_id') === 'job-1'
      );
    });
    await imports.selectOption('2024-02-01T00:00:00Z');
    await requestPromise;
    await expect(imports).toHaveValue('2024-02-01T00:00:00Z');
    await expect(adminPage.getByText('Filtered to this import.')).toBeVisible();
    await expect(
      adminPage.getByRole('cell', { name: 'Test Organization 1', exact: true })
    ).toBeVisible();
    await expect(
      adminPage.getByRole('cell', { name: 'Test Organization 2', exact: true })
    ).toBeVisible();
    await expect(adminPage.getByText('Quiet Hall')).toHaveCount(0);
    await adminPage.screenshot({
      path: '/opt/cursor/artifacts/catalog-import-filter.png',
    });

    await adminPage.getByRole('button', { name: 'Map' }).click();
    await expect(adminPage.locator('#review-import-filter')).toHaveValue(
      '2024-02-01T00:00:00Z'
    );
    await expect(adminPage.getByText('Quiet Hall')).toHaveCount(0);
    await expect(
      adminPage.getByRole('link', { name: 'Open Test Organization 2 in Google Maps' })
    ).toBeVisible();

    await adminPage.getByRole('button', { name: 'Table' }).click();
    await imports.selectOption('');
    await expect(imports).toHaveValue('');
    await expect(adminPage.getByText('Quiet Hall')).toBeVisible();
    await expect(adminPage.getByText('Filtered to this import.')).toHaveCount(0);
  });

  test('should display manager selector with Cognito users', async ({ adminPage }) => {
    await adminPage.getByRole('button', { name: 'New organization', exact: true }).click();
    const managerField = adminPage.getByLabel('Manager');
    await expect(managerField).toBeVisible();
    await expect(adminPage.locator('#org-manager-search')).toHaveCount(0);
    await expect(adminPage.getByLabel('Email prefix')).toHaveCount(0);

    await managerField.click();

    await expect(
      adminPage.getByRole('option', {
        name: 'manager@example.com (Manager User)',
      })
    ).toBeVisible();
  });

  test('should add a typed email as a manager on organization details', async ({
    adminPage,
  }) => {
    await expect(adminPage.getByText('Test Organization 1')).toBeVisible();
    await adminPage.getByRole('row', { name: /Test Organization 1/ }).first().click();
    const managerField = adminPage.getByLabel('Manager');
    const searchResponse = adminPage.waitForResponse(
      (response) =>
        response.request().method() === 'GET' &&
        response.url().includes('/admin/cognito-users') &&
        response.url().includes('new.manager%40example.com')
    );
    await managerField.fill('new.manager@example.com');
    await searchResponse;
    const addOption = adminPage.getByRole('option', {
      name: 'Add new.manager@example.com as manager',
    });
    await expect(addOption).toBeVisible();
    await adminPage.screenshot({
      path: '/opt/cursor/artifacts/add-manager-by-email.png',
    });

    await addOption.click();
    const dialog = adminPage.getByRole('alertdialog', { name: 'Add manager' });
    await expect(dialog).toContainText('new.manager@example.com');
    await expect(dialog).toContainText('signed out of every device');
    await adminPage.screenshot({
      path: '/opt/cursor/artifacts/add-manager-confirm.png',
    });
    const requestPromise = adminPage.waitForRequest(
      (request) =>
        request.method() === 'POST' &&
        request.url().includes('/admin/cognito-users') &&
        !request.url().includes('/groups/')
    );
    await dialog.getByRole('button', { name: 'Add manager' }).click();
    const request = await requestPromise;
    expect(request.postDataJSON()).toEqual({
      email: 'new.manager@example.com',
    });
    await expect(dialog).toBeHidden();
    await expect(adminPage.getByRole('combobox', { name: 'Manager' })).toHaveValue(
      'new.manager@example.com'
    );
  });

  test('should validate required fields on submit', async ({ adminPage }) => {
    // Try to submit empty form
    await adminPage.getByRole('button', { name: 'New organization', exact: true }).click();
    await adminPage.getByRole('button', { name: 'Create' }).click();

    // Should show error message
    await expect(adminPage.getByText('Name is required.')).toBeVisible();
  });

  test('warns when the organization name is too long for the search card', async ({
    adminPage,
  }) => {
    await adminPage.getByRole('button', { name: 'New organization', exact: true }).click();
    const name = adminPage.locator('#org-name');
    await name.fill('Hong Kong Aqua Bound Centre');
    await expect(
      adminPage.getByText('This name may be cut off on the search card (English).')
    ).toBeVisible();
    const nameControl = name.locator('..');
    await nameControl.getByRole('button', { name: 'Select Cantonese (yue)' }).click();
    await expect(
      adminPage.getByText('這個名稱在搜尋卡片上可能會被截斷（英文）。')
    ).toBeVisible();
    await nameControl.getByRole('button', { name: 'Select English (en)' }).click();
    await name.fill('Cafe');
    await expect(
      adminPage.getByText('This name may be cut off on the search card (English).')
    ).toHaveCount(0);
  });

  test('should create without a manager and default it on the server', async ({
    adminPage,
  }) => {
    await adminPage.getByRole('button', { name: 'New organization', exact: true }).click();
    await adminPage.locator('#org-name').fill('Test Org');
    await adminPage.getByRole('button', { name: 'Create' }).click();
    await expect(adminPage.getByText('Manager is required.')).toHaveCount(0);
  });

  test('should fill out the organization form', async ({ adminPage }) => {
    await adminPage.getByRole('button', { name: 'New organization', exact: true }).click();
    // Fill name
    await adminPage.getByLabel('Name').fill('New Test Organization');

    const managerField = adminPage.getByLabel('Manager');
    await managerField.click();
    await adminPage
      .getByRole('option', { name: 'manager@example.com (Manager User)' })
      .click();
    await expect(managerField).toHaveValue(
      'manager@example.com (Manager User)'
    );

    // Fill description
    await adminPage
      .getByLabel('Description', { exact: true })
      .fill('This is a test organization description');
    await adminPage.getByLabel('Source URL').fill('https://neworg.example');
    await adminPage.getByLabel('Website').fill('https://neworg.example/home');
    await adminPage.getByLabel('Source note').fill('Imported from the catalog');

    // Verify form is filled
    await expect(adminPage.getByLabel('Name')).toHaveValue('New Test Organization');
    await expect(adminPage.getByLabel('Description', { exact: true })).toHaveValue(
      'This is a test organization description'
    );
    await expect(adminPage.getByLabel('Source URL')).toHaveValue(
      'https://neworg.example'
    );
    await expect(adminPage.getByLabel('Website')).toHaveValue(
      'https://neworg.example/home'
    );
    await expect(adminPage.getByLabel('Source note')).toHaveValue(
      'Imported from the catalog'
    );
  });

  test('should create a new organization', async ({ adminPage }) => {
    await adminPage.getByRole('button', { name: 'New organization', exact: true }).click();
    // Fill the form
    await adminPage.getByLabel('Name').fill('Brand New Organization');
    await adminPage.getByLabel('Manager').click();
    await adminPage
      .getByRole('option', { name: 'manager@example.com (Manager User)' })
      .click();
    await adminPage
      .getByLabel('Description', { exact: true })
      .fill('A brand new organization');
    await adminPage.getByLabel('Source', { exact: true }).selectOption('recommendation');

    // Submit the form
    await adminPage.getByRole('button', { name: 'Create' }).click();

    // Form should be reset after successful creation
    // Note: In real test, we'd verify the API was called and the table updated
  });

  test('should show edit form when clicking row', async ({ adminPage }) => {
    // Wait for the table to load
    await expect(adminPage.getByText('Test Organization 1')).toBeVisible();

    // Click first organization row
    await adminPage.getByRole('row', { name: /Test Organization 1/ }).first().click();

    await expect(adminPage.getByRole('button', { name: 'Update' })).toBeVisible();
    await expect(adminPage.getByRole('button', { name: 'Cancel' })).toHaveCount(0);
  });

  test('should populate form with existing data when editing', async ({ adminPage }) => {
    // Wait for the table to load
    await expect(adminPage.getByText('Test Organization 1')).toBeVisible();

    // Click row
    await adminPage.getByRole('row', { name: /Test Organization 1/ }).first().click();

    // Form should be populated with existing data
    await expect(adminPage.getByLabel('Name')).toHaveValue('Test Organization 1');
    await expect(adminPage.getByLabel('Description', { exact: true })).toHaveValue(
      'First test organization'
    );
    await expect(adminPage.getByLabel('Source URL')).toHaveValue(
      'https://lcsd.example/org-one'
    );
    await expect(adminPage.getByLabel('Website')).toHaveValue(
      'https://org-one.example'
    );
    await expect(adminPage.getByLabel('Source note')).toHaveValue('Checked listing');
    await expect(adminPage.getByLabel('Source', { exact: true })).toHaveValue('lcsd');
    await expect(adminPage.getByLabel('Description origin')).toHaveValue('official');
    await expect(adminPage.getByLabel('Manager')).toHaveValue(
      'manager@example.com (Manager User)'
    );
    await expect(adminPage.getByLabel('Listing status')).toBeVisible();
    await expect(adminPage.getByText(/Review state is changed/)).toHaveCount(0);
  });

  test('saves the admin-only Parent-Verified flag', async ({ adminPage }) => {
    await expect(adminPage.getByText('Test Organization 1')).toBeVisible();
    await adminPage.getByRole('row', { name: /Test Organization 1/ }).first().click();
    const checkbox = adminPage.getByLabel('Parent-Verified');
    await expect(checkbox).not.toBeChecked();
    await checkbox.check();
    await adminPage.getByLabel('Phone number').fill('91234567');
    const request = adminPage.waitForRequest(
      (req) =>
        /\/admin\/organizations\/org-1$/.test(new URL(req.url()).pathname) &&
        ['PUT', 'PATCH'].includes(req.method())
    );
    await adminPage.getByRole('button', { name: 'Update' }).click();
    expect((await request).postDataJSON().parent_verified).toBe(true);
  });

  test('records the checked date with Checked today', async ({ adminPage }) => {
    await expect(adminPage.getByText('Test Organization 1')).toBeVisible();
    await adminPage.getByRole('row', { name: /Test Organization 1/ }).first().click();
    await adminPage.getByRole('button', { name: 'Checked today' }).click();
    await expect(adminPage.getByLabel('Parent-Verified')).toBeChecked();
    await expect(adminPage.getByLabel('Checked on')).not.toHaveValue('');
    await adminPage.getByLabel('Phone number').fill('91234567');
    const request = adminPage.waitForRequest(
      (req) =>
        /\/admin\/organizations\/org-1$/.test(new URL(req.url()).pathname) &&
        ['PUT', 'PATCH'].includes(req.method())
    );
    await adminPage.getByRole('button', { name: 'Update' }).click();
    const body = (await request).postDataJSON();
    expect(body.parent_verified).toBe(true);
    expect(body.parent_verified_at).toMatch(/^\d{4}-\d{2}-\d{2}T00:00:00\+08:00$/);
  });

  test('should leave the organization workspace from the catalog', async ({
    adminPage,
  }) => {
    await expect(adminPage.getByText('Test Organization 1')).toBeVisible();
    await adminPage.getByRole('row', { name: /Test Organization 1/ }).first().click();
    await expect(adminPage.getByRole('button', { name: 'Update' })).toBeVisible();
    await adminPage.getByRole('button', { name: 'Catalog' }).click();
    await expect(adminPage.getByRole('button', { name: 'Update' })).toHaveCount(0);
  });

  test('should have a delete button on the open organization', async ({
    adminPage,
  }) => {
    await expect(adminPage.getByText('Test Organization 1')).toBeVisible();
    await adminPage.getByRole('row', { name: /Test Organization 1/ }).first().click();
    await expect(adminPage.getByRole('button', { name: 'Delete' })).toBeVisible();
    await adminPage.getByRole('button', { name: 'Delete' }).click();
    await expect(adminPage.getByRole('alertdialog')).toContainText(
      'Import will skip this organization'
    );
    await adminPage.getByRole('button', { name: 'Cancel' }).click();
    await expect(adminPage.getByRole('alertdialog')).toHaveCount(0);
  });

  test('filters organizations by neighbourhood and maps them', async ({
    adminPage,
  }) => {
    await expect(adminPage.getByText('Test Organization 1')).toBeVisible();
    await expect(adminPage.getByText('Test Organization 2')).toBeVisible();
    await adminPage.getByLabel('Neighbourhood').click();
    await adminPage.getByRole('option', { name: 'Causeway Bay' }).click();
    await expect(adminPage.getByText('Test Organization 1')).toHaveCount(0);
    await expect(adminPage.getByText('Test Organization 2')).toBeVisible();

    await adminPage.getByRole('button', { name: 'Map' }).click();
    await expect(
      adminPage.getByRole('application', { name: 'Filtered organizations' })
    ).toBeVisible();
    const mapsLink = adminPage.getByRole('link', {
      name: 'Open Test Organization 2 in Google Maps',
    });
    await expect(mapsLink).toBeVisible();
    await expect(mapsLink).toHaveAttribute(
      'href',
      'https://www.google.com/maps/search/?api=1&query=22.2803,114.1846'
    );
    const orgLink = adminPage.getByRole('link', {
      name: 'Test Organization 2',
      exact: true,
    });
    await expect(orgLink).toBeVisible();
    await expect(orgLink).toHaveAttribute(
      'href',
      '/admin/dashboard?section=organizations&org=org-2'
    );
    await expect(adminPage.getByText('Test Organization 1')).toHaveCount(0);
    await orgLink.click();
    await expect(adminPage).toHaveURL(/section=organizations/);
    await expect(adminPage).toHaveURL(/org=org-2/);
    await expect(
      adminPage.getByRole('heading', { name: 'Test Organization 2' })
    ).toBeVisible();
  });

  test('should have a name filter for the catalog', async ({ adminPage }) => {
    await expect(adminPage.getByText('Test Organization 1')).toBeVisible();
    await expect(adminPage.locator('#review-name-filter')).toBeVisible();
    await expect(adminPage.getByPlaceholder('Organization name')).toBeVisible();
    await expect(adminPage.getByPlaceholder('Name', { exact: true })).toHaveCount(0);
    await expect(adminPage.locator('label', { hasText: /^Search$/ })).toHaveCount(0);
  });

  test('should filter organizations by search query', async ({ adminPage }) => {
    // Wait for the table to load
    await expect(adminPage.getByText('Test Organization 1')).toBeVisible();
    await expect(adminPage.getByText('Test Organization 2')).toBeVisible();

    // Type in search
    const searchInput = adminPage.locator('#review-name-filter');
    await searchInput.fill('Organization 1');
    await searchInput.press('Enter');

    await expect(adminPage.getByText('Test Organization 1')).toBeVisible();
    await expect(adminPage.getByText('Test Organization 2')).toHaveCount(0);
  });

  test('should show no results message when search has no matches', async ({ adminPage }) => {
    // Wait for the table to load
    await expect(adminPage.getByText('Test Organization 1')).toBeVisible();

    // Type in search with no matches
    const searchInput = adminPage.locator('#review-name-filter');
    await searchInput.fill('NonexistentOrganization');
    await searchInput.press('Enter');

    await expect(
      adminPage.getByText('No organizations match these filters.')
    ).toBeVisible();
  });

  test('should clear search and show all organizations', async ({ adminPage }) => {
    // Wait for the table to load
    await expect(adminPage.getByText('Test Organization 1')).toBeVisible();

    // Type in search
    const searchInput = adminPage.locator('#review-name-filter');
    await searchInput.fill('Organization 1');
    await searchInput.press('Enter');
    await expect(adminPage.getByText('Test Organization 2')).toHaveCount(0);

    await searchInput.fill('');
    await searchInput.press('Enter');

    // Should show all again
    await expect(adminPage.getByText('Test Organization 1')).toBeVisible();
    await expect(adminPage.getByText('Test Organization 2')).toBeVisible();
  });

  test('links email, website, and phone under the contact fields', async ({
    adminPage,
  }) => {
    await adminPage.goto('/admin/dashboard?section=organizations&org=org-1');
    await expect(adminPage.getByLabel('Email')).toHaveValue('contact@org-one.test');

    const email = adminPage.getByRole('link', { name: 'Send a new email' });
    const website = adminPage.getByRole('link', { name: 'Open the website' });
    const chat = adminPage.getByRole('link', { name: 'Start a new chat (whatsapp)' });
    await expect(email).toBeVisible();
    await expect(email).toHaveAttribute('href', 'mailto:contact@org-one.test');
    await expect(website).toHaveAttribute('href', 'https://org-one.example');
    await expect(website).toHaveAttribute('target', '_blank');
    await expect(chat).toHaveAttribute('href', 'https://wa.me/85212345678');
    await expect(chat).toHaveAttribute('target', '_blank');

    const emailBox = await adminPage.locator('#org-email').boundingBox();
    const websiteBox = await adminPage.locator('#org-website').boundingBox();
    const phoneBox = await adminPage.locator('#org-phone-number').boundingBox();
    const emailLinkBox = await email.boundingBox();
    const websiteLinkBox = await website.boundingBox();
    const chatLinkBox = await chat.boundingBox();
    expect(emailBox && websiteBox && phoneBox).toBeTruthy();
    expect(emailLinkBox && websiteLinkBox && chatLinkBox).toBeTruthy();
    expect(emailLinkBox!.y).toBeGreaterThan(emailBox!.y + emailBox!.height - 1);
    expect(websiteLinkBox!.y).toBeGreaterThan(websiteBox!.y + websiteBox!.height - 1);
    expect(chatLinkBox!.y).toBeGreaterThan(phoneBox!.y + phoneBox!.height - 1);

    await adminPage.getByLabel('Website').fill('');
    await expect(website).toHaveCount(0);
    await expect(email).toBeVisible();
  });

  test('shows listing status in the title after review is decided', async ({
    adminPage,
  }) => {
    await adminPage.goto('/admin/dashboard?section=organizations&org=org-2');
    await expect(
      adminPage.getByRole('heading', { name: 'Test Organization 2' })
    ).toBeVisible();
    const titleRow = adminPage.getByRole('heading', {
      name: 'Test Organization 2',
    }).locator('xpath=..');
    await expect(titleRow.getByText('operational', { exact: true })).toBeVisible();
    await expect(titleRow.getByText('approved', { exact: true })).toBeVisible();
  });

  test('shows the organization version dropdown and a previous snapshot', async ({ adminPage }) => {
    await adminPage.goto('/admin/dashboard?section=organizations&org=org-1');
    await expect(
      adminPage.getByRole('heading', { name: 'Test Organization 1' })
    ).toBeVisible();
    const titleRow = adminPage.getByRole('heading', {
      name: 'Test Organization 1',
    }).locator('xpath=..');
    await expect(titleRow.getByText('operational', { exact: true })).toHaveCount(0);
    await expect(titleRow.getByText('pending review', { exact: true })).toBeVisible();
    const details = adminPage.getByRole('heading', { name: 'Details' });
    await expect(details).toBeVisible();
    const card = details.locator('xpath=ancestor::section[1]');
    await expect(card.getByText('operational', { exact: true })).toHaveCount(0);
    await expect(adminPage.getByText('v2', { exact: true })).toHaveCount(0);
    await expect(adminPage.getByRole('button', { name: 'History' })).toHaveCount(0);
    await expect(adminPage.getByTestId('admin-field-divider')).toHaveCount(2);
    const version = adminPage.getByRole('button', { name: 'Version 2 · Latest' });
    await expect(version).toBeVisible();
    const detailsBox = await details.boundingBox();
    const versionBox = await version.boundingBox();
    const cardBox = await card.boundingBox();
    expect(detailsBox).toBeTruthy();
    expect(versionBox).toBeTruthy();
    expect(cardBox).toBeTruthy();
    expect(versionBox!.x).toBeGreaterThan(detailsBox!.x);
    expect(
      Math.abs(versionBox!.x + versionBox!.width - (cardBox!.x + cardBox!.width))
    ).toBeLessThan(48);
    await expect(adminPage.getByLabel('Name')).toHaveValue('Test Organization 1');
    await version.click();
    const menu = adminPage.getByRole('menu');
    await expect(menu).toBeVisible();
    const menuBox = await menu.boundingBox();
    expect(menuBox?.x ?? 0).toBeGreaterThan(240);
    await adminPage.getByRole('menuitem', { name: /Version 1/ }).click();
    await expect(adminPage.getByText(/Viewing version/)).toHaveCount(0);
    await expect(adminPage.getByLabel('Name')).toHaveValue('Organization One Original');
    await expect(adminPage.getByText('Latest: Test Organization 1')).toBeVisible();
    await expect(adminPage.getByRole('button', { name: 'Update' })).toHaveCount(0);
    const backToLatest = adminPage.getByRole('button', { name: 'Back to latest' });
    await expect(backToLatest).toHaveCount(1);
    const editor = adminPage.getByTestId('admin-editor-panel');
    await expect(editor.getByRole('button', { name: 'Back to latest' })).toBeVisible();
    const backBox = await backToLatest.boundingBox();
    const nameBox = await adminPage.getByLabel('Name').boundingBox();
    expect(backBox).toBeTruthy();
    expect(nameBox).toBeTruthy();
    expect(backBox!.y).toBeGreaterThan(nameBox!.y);
    await expect(adminPage.getByText('Removed records')).toBeVisible();
    await expect(adminPage.getByText(/Removed Class/)).toBeVisible();
    const forgetRequest = adminPage.waitForRequest(
      (request) =>
        request.method() === 'POST' &&
        request.url().includes('/admin/versions/ver-removed/forget')
    );
    await adminPage.getByRole('button', { name: 'Forget' }).click();
    await forgetRequest;
    await expect(adminPage.getByText(/Removed Class/)).toHaveCount(0);
    await backToLatest.click();
    await expect(adminPage.getByLabel('Name')).toHaveValue('Test Organization 1');
    await expect(adminPage.getByRole('button', { name: 'Update' })).toBeVisible();
  });

  test('enriches one organization from its website', async ({ adminPage }) => {
    await adminPage.goto('/admin/dashboard?section=organizations&org=org-1');
    const enrich = adminPage.getByTestId('enrich-from-website');
    const version = adminPage.getByRole('button', { name: 'Version 2 · Latest' });
    await expect(enrich).toBeVisible();
    await expect(version).toBeVisible();
    const enrichBox = await enrich.boundingBox();
    const versionBox = await version.boundingBox();
    expect(enrichBox).toBeTruthy();
    expect(versionBox).toBeTruthy();
    expect(enrichBox!.x + enrichBox!.width).toBeLessThanOrEqual(versionBox!.x);
    await expect(
      adminPage.getByRole('heading', { name: 'Website enrichment' })
    ).toHaveCount(0);
    const started = adminPage.waitForRequest(
      (request) =>
        request.method() === 'POST' &&
        request.url().includes('/organizations/org-1/enrichment') &&
        !request.url().includes('/apply')
    );
    await enrich.click();
    await started;
    await expect(
      adminPage.getByRole('heading', { name: 'Website enrichment' })
    ).toBeVisible();
    const proposal = adminPage.locator('td').filter({
      hasText: 'description: Saturday classes for children.',
    }).filter({ hasText: 'Now: Empty' });
    await expect(
      proposal.getByText('description: Saturday classes for children.')
    ).toBeVisible();
    await expect(proposal.getByText('Now: Empty')).toBeVisible();
    const media = adminPage
      .getByRole('heading', { name: 'Media', exact: true })
      .locator('xpath=ancestor::section[1]');
    const preview = media.getByRole('img', { name: 'Children painting' });
    await expect(preview).toBeVisible();
    await expect(preview).toHaveAttribute('src', 'https://cdn.example/class.png');
    await expect(media.getByText('Now: 2 photos')).toBeVisible();
    await expect(media.getByText('https://cdn.example/class.png')).toHaveCount(0);
    await expect(media.getByText(/source_url/)).toHaveCount(0);
    await adminPage.setViewportSize({ width: 390, height: 844 });
    await expect(preview).toBeVisible();
    await adminPage.setViewportSize({ width: 1280, height: 720 });
    await expect(
      adminPage.getByText(
        'Copied from the provider website for this catalog. Copyright remains with the provider.'
      )
    ).toBeVisible();
    await version.click();
    await adminPage.getByRole('menuitem', { name: /Version 1/ }).click();
    await expect(enrich).toHaveCount(0);
    await expect(
      adminPage.getByRole('heading', { name: 'Website enrichment' })
    ).toHaveCount(0);
  });

  test('shows a crawled picture when the provider address is not an image', async ({
    adminPage,
  }) => {
    await adminPage.route('https://cdn.example/class.png', (route) => route.abort());
    await adminPage.route('https://i0.wp.com/cdn.example/class.png', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'image/png',
        body: Buffer.from(
          'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
          'base64'
        ),
      })
    );
    await adminPage.goto('/admin/dashboard?section=organizations&org=org-1');
    await adminPage.getByTestId('enrich-from-website').click();
    const media = adminPage
      .getByRole('heading', { name: 'Media', exact: true })
      .locator('xpath=ancestor::section[1]');
    const preview = media.getByRole('img', { name: 'Children painting' });
    await expect(preview).toBeVisible();
    await expect(preview).toHaveAttribute(
      'src',
      'https://i0.wp.com/cdn.example/class.png'
    );
  });

  test('applies a picture that was dismissed', async ({ adminPage }) => {
    let applyBody: { ids?: string[] } = {};
    await adminPage.route(
      '**/api/mock/**/admin/organizations/*/enrichment/apply',
      async (route) => {
        applyBody = route.request().postDataJSON();
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            results: (applyBody.ids ?? []).map((id) => ({
              id,
              status: 'applied',
            })),
          }),
        });
      }
    );
    await adminPage.goto('/admin/dashboard?section=organizations&org=org-1');
    await adminPage.getByTestId('enrich-from-website').click();
    const card = adminPage.getByTestId('website-enrichment');
    const picture = card.getByRole('checkbox', { name: 'Select Photo · dismissed' });
    await expect(picture).toBeEnabled();
    await expect(card.getByRole('checkbox', { name: 'Select Old description' })).toBeDisabled();
    await picture.check();
    await expect(card.getByRole('button', { name: 'Dismiss selected' })).toBeDisabled();
    await card.getByRole('button', { name: 'Apply selected' }).click();
    await expect(card.getByText('Selected changes were applied.')).toBeVisible();
    expect(applyBody.ids).toEqual(['prop-dismissed-photo']);
  });

  test('dismisses a picture that was applied', async ({ adminPage }) => {
    let dismissBody: { ids?: string[] } = {};
    await adminPage.route(
      '**/api/mock/**/admin/organizations/*/enrichment/dismiss',
      async (route) => {
        dismissBody = route.request().postDataJSON();
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            results: (dismissBody.ids ?? []).map((id) => ({
              id,
              status: 'dismissed',
            })),
          }),
        });
      }
    );
    await adminPage.goto('/admin/dashboard?section=organizations&org=org-1');
    await adminPage.getByTestId('enrich-from-website').click();
    const card = adminPage.getByTestId('website-enrichment');
    const picture = card.getByRole('checkbox', { name: 'Select Photo · applied' });
    await expect(picture).toBeEnabled();
    await picture.check();
    await expect(card.getByRole('button', { name: 'Apply selected' })).toBeDisabled();
    await card.getByRole('button', { name: 'Dismiss selected' }).click();
    await expect(card.getByText('Selected changes were dismissed.')).toBeVisible();
    expect(dismissBody.ids).toEqual(['prop-applied-photo']);
  });

  test('enriches one organization from a leaflet url', async ({ adminPage }) => {
    let started = false;
    await adminPage.route(
      '**/api/mock/**/admin/organizations/org-1/enrichment',
      async (route) => {
        const request = route.request();
        if (request.method() === 'POST') {
          const body = request.postDataJSON();
          if (!body.leaflet) {
            await route.fallback();
            return;
          }
          expect(body.leaflet.items).toEqual([
            { url: 'https://leaflets.example/term.pdf' },
          ]);
          started = true;
          await route.fulfill({
            status: 202,
            contentType: 'application/json',
            body: JSON.stringify({
              run: {
                id: 'run-leaflet',
                org_id: 'org-1',
                status: 'queued',
                source: 'leaflet',
                seed_url: 'https://leaflets.example/term.pdf',
                pages_fetched: 0,
                bytes_fetched: 0,
                model: null,
                cost_usd: 0,
                error: null,
                created_at: new Date().toISOString(),
                finished_at: null,
              },
            }),
          });
          return;
        }
        if (!started) {
          await route.fallback();
          return;
        }
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            run: {
              id: 'run-leaflet',
              org_id: 'org-1',
              status: 'ready',
              source: 'leaflet',
              seed_url: 'https://leaflets.example/term.pdf',
              pages_fetched: 1,
              bytes_fetched: 80,
              model: 'qwen/qwen3-vl-30b-a3b-instruct',
              cost_usd: 0.02,
              error: null,
              created_at: new Date().toISOString(),
              finished_at: new Date().toISOString(),
            },
            proposals: [
              {
                id: 'prop-leaflet-media',
                section: 'Media',
                kind: 'add_media',
                field: 'media',
                label: 'Leaflet · term.pdf',
                current_value: null,
                proposed_value: {
                  source_url: 'https://media.example/term.pdf',
                  object_key: 'organizations/org-1/enrichment/leaflets/term.pdf',
                  leaflet: true,
                  alt: 'Leaflet · term.pdf',
                  logo: false,
                  copyright_notice:
                    'Copied from a leaflet supplied for this catalog. Copyright remains with the provider.',
                },
                confidence: 0.99,
                unverified: false,
                evidence: [],
                status: 'pending',
              },
            ],
            venues: [],
          }),
        });
      }
    );
    await adminPage.goto('/admin/dashboard?section=organizations&org=org-1');
    const leaflet = adminPage.getByTestId('enrich-from-leaflet');
    await expect(leaflet).toBeEnabled();
    await leaflet.click();
    const dialog = adminPage.getByRole('dialog');
    await expect(
      dialog.getByRole('heading', { name: 'Enrich from leaflet' })
    ).toBeVisible();
    await dialog.getByRole('button', { name: 'Read leaflet' }).click();
    await expect(
      dialog.getByText('Add a picture, a PDF, or a public URL.')
    ).toBeVisible();
    await adminPage.setViewportSize({ width: 390, height: 844 });
    await expect(dialog.getByLabel('Leaflet URLs')).toBeVisible();
    await dialog.getByLabel('Leaflet URLs').fill('https://leaflets.example/term.pdf');
    await dialog.getByRole('button', { name: 'Read leaflet' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(
      adminPage.getByRole('heading', { name: 'Leaflet enrichment' })
    ).toBeVisible();
    await expect(adminPage.getByText('1 leaflet')).toBeVisible();
    await expect(
      adminPage.getByText(
        'Copied from a leaflet supplied for this catalog. Copyright remains with the provider.'
      )
    ).toBeVisible();
    await expect(
      adminPage.getByRole('checkbox', { name: 'Select Leaflet · term.pdf' })
    ).toBeChecked();
    await adminPage.setViewportSize({ width: 1280, height: 720 });
  });

  test('uploads a leaflet with the signed form fields', async ({ adminPage }) => {
    let posted = false;
    await adminPage.route('**/upload.example/**', async (route) => {
      expect(route.request().method()).toBe('POST');
      const raw = route.request().postData() ?? '';
      expect(raw).toContain('name="policy"');
      expect(raw).toContain('name="file"');
      posted = true;
      await route.fulfill({ status: 204, body: '' });
    });
    await adminPage.route(
      '**/api/mock/**/admin/organizations/org-1/enrichment/leaflet-upload',
      async (route) => {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            upload_url: 'https://upload.example/leaflets',
            upload_fields: {
              key: 'organizations/org-1/enrichment/leaflets/incoming/flyer.png',
              policy: 'signed',
            },
            media_url: 'https://media.example/flyer.png',
            object_key: 'organizations/org-1/enrichment/leaflets/incoming/flyer.png',
            content_type: 'image/png',
            expires_in: 900,
          }),
        });
      }
    );
    await adminPage.route(
      '**/api/mock/**/admin/organizations/org-1/enrichment',
      async (route) => {
        const request = route.request();
        if (
          request.method() !== 'POST' ||
          request.url().includes('leaflet-upload')
        ) {
          await route.fallback();
          return;
        }
        expect(route.request().postDataJSON()).toEqual({
          leaflet: {
            items: [
              {
                object_key:
                  'organizations/org-1/enrichment/leaflets/incoming/flyer.png',
              },
            ],
          },
        });
        await route.fulfill({
          status: 202,
          contentType: 'application/json',
          body: JSON.stringify({
            run: {
              id: 'run-upload',
              org_id: 'org-1',
              status: 'queued',
              source: 'leaflet',
              seed_url: 'https://media.example/flyer.png',
              pages_fetched: 0,
              bytes_fetched: 0,
              model: null,
              cost_usd: 0,
              error: null,
            },
          }),
        });
      }
    );
    await adminPage.goto('/admin/dashboard?section=organizations&org=org-1');
    await adminPage.getByTestId('enrich-from-leaflet').click();
    const dialog = adminPage.getByRole('dialog');
    await dialog.getByLabel('Leaflet files').setInputFiles({
      name: 'flyer.png',
      mimeType: 'image/png',
      buffer: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a]),
    });
    await dialog.getByRole('button', { name: 'Read leaflet' }).click();
    await expect(dialog).toHaveCount(0);
    expect(posted).toBe(true);
  });

  test('enables website enrichment as soon as a website is typed', async ({
    adminPage,
  }) => {
    await adminPage.goto('/admin/dashboard?section=organizations&org=org-2');
    const enrich = adminPage.getByTestId('enrich-from-website');
    await expect(enrich).toBeDisabled();
    await expect(enrich).toHaveAttribute('title', 'Add a website first');
    await adminPage.getByLabel('Website').fill('https://typed.example');
    await expect(enrich).toBeEnabled();
    await expect(enrich).toHaveAttribute('title', 'Enrich from the website');
    const started = adminPage.waitForRequest(
      (request) =>
        request.method() === 'POST' &&
        request.url().includes('/organizations/org-2/enrichment') &&
        !request.url().includes('/apply')
    );
    await enrich.click();
    expect((await started).postDataJSON()).toEqual({
      website: 'https://typed.example',
    });
    await expect(adminPage.getByLabel('Website')).toHaveValue(
      'https://typed.example'
    );
  });

  test('applies enrichment with the fields the website left out', async ({
    adminPage,
  }) => {
    const org = mockOrganizations.find((item) => item.id === 'org-1');
    await adminPage.route(
      '**/api/mock/**/admin/organizations/org-1',
      async (route) => {
        if (route.request().method() !== 'GET') {
          await route.fallback();
          return;
        }
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            ...org,
            description: 'Saturday classes for children.',
          }),
        });
      }
    );
    await adminPage.route(
      '**/api/mock/**/admin/enrichment-settings',
      async (route) => {
        const saved = {
          monthly_cost_limit_usd: 25,
          max_pages: route.request().method() === 'PUT' ? 4 : 6,
          max_page_bytes: 1000000,
          copy_media: true,
          min_confidence_shown: 0.5,
          leaflet_model: null,
        };
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(saved),
        });
      }
    );
    let applyBody: { ids?: string[]; overrides?: Record<string, unknown> } = {};
    await adminPage.route(
      '**/api/mock/**/admin/organizations/*/enrichment/apply',
      async (route) => {
        applyBody = route.request().postDataJSON();
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            results: (applyBody.ids ?? []).map((id) => ({
              id,
              status: 'applied',
            })),
            data_quality_run_id: 'run-enrich-1',
          }),
        });
      }
    );
    await adminPage.goto('/admin/dashboard?section=organizations&org=org-1');
    await adminPage.getByTestId('enrich-from-website').click();
    await adminPage.getByTestId('enrichment-settings').click();
    await expect(adminPage.getByLabel('Pages per site')).toHaveValue('6');
    await adminPage.getByLabel('Pages per site').fill('4');
    await adminPage.getByRole('button', { name: 'Save limits' }).click();
    await expect(adminPage.getByText('Crawl limits saved.')).toBeVisible();
    await adminPage.getByLabel('Description', { exact: true }).fill('Unsaved edit');
    await expect(adminPage.getByRole('button', { name: 'Apply selected' })).toBeDisabled();
    await expect(
      adminPage.getByText('Save or discard the Details edits before applying')
    ).toBeVisible();
    await adminPage.reload();
    await expect(
      adminPage.getByRole('heading', { name: 'Website enrichment' })
    ).toBeVisible();
    await adminPage.getByRole('checkbox', { name: 'Select Description' }).check();
    await adminPage.getByRole('checkbox', { name: 'Select Activity · Painting' }).check();
    await adminPage.getByRole('checkbox', { name: 'Select Location · 1 Test Street' }).check();
    await expect(
      adminPage.getByText('Matched Hong Kong Island · Wan Chai.')
    ).toBeVisible();
    await expect(adminPage.getByLabel('Region')).toHaveValue('area-hk-island');
    await expect(adminPage.getByLabel('District')).toHaveValue('area-hk-wanchai');
    await adminPage.getByLabel('Minimum age').fill('5');
    await adminPage.getByLabel('Maximum age').fill('8');
    await adminPage.getByLabel('Category').selectOption({ label: 'Sport' });
    await adminPage.getByLabel('Neighbourhood').selectOption({ label: 'Causeway Bay' });
    await adminPage.getByRole('button', { name: 'Apply selected' }).click();
    await expect(adminPage.getByText('Selected changes were applied.')).toBeVisible();
    await expect(adminPage.getByRole('link', { name: 'done' })).toHaveAttribute(
      'href',
      '/admin/dashboard?section=data-quality&tab=runs&run=run-enrich-1'
    );
    await expect(adminPage.getByLabel('Description', { exact: true })).toHaveValue(
      'Saturday classes for children.'
    );
    expect(applyBody.ids).toEqual(
      expect.arrayContaining(['prop-1', 'prop-activity', 'prop-location'])
    );
    expect(applyBody.overrides?.['prop-activity']).toMatchObject({
      category_id: 'cat-sport',
      age_min: 5,
      age_max: 8,
    });
    expect(applyBody.overrides?.['prop-location']).toMatchObject({
      area_id: 'area-hk-causeway',
    });
  });

  test('applies a leaflet term price after the class count is filled', async ({
    adminPage,
  }) => {
    let applyBody: { ids?: string[]; overrides?: Record<string, unknown> } = {};
    await adminPage.route(
      '**/api/mock/**/admin/organizations/org-1/enrichment',
      async (route) => {
        if (route.request().method() !== 'GET') {
          await route.fallback();
          return;
        }
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            run: {
              id: 'run-leaflet-price',
              org_id: 'org-1',
              status: 'ready',
              source: 'leaflet',
              seed_url: 'https://leaflets.example/term.jpg',
              pages_fetched: 1,
              bytes_fetched: 120,
              model: null,
              cost_usd: 0.01,
              error: null,
              created_at: new Date().toISOString(),
              finished_at: new Date().toISOString(),
            },
            proposals: [
              {
                id: 'prop-price',
                section: 'Pricing',
                kind: 'create_pricing',
                field: null,
                label: 'Price · Painting Workshops',
                current_value: null,
                proposed_value: {
                  activity_name: 'Painting Workshops',
                  pricing_type: 'per_sessions',
                  amount: '500',
                  currency: 'USD',
                  location_address: '',
                },
                confidence: 0.5,
                unverified: true,
                evidence: [],
                status: 'pending',
                blockers: [
                  {
                    field: 'sessions_count',
                    message: 'Add the number of classes for this term price',
                  },
                ],
              },
            ],
            venues: [{ id: 'venue-1', address: '1 Test Street', status: 'open' }],
          }),
        });
      }
    );
    await adminPage.route(
      '**/api/mock/**/admin/organizations/org-1/enrichment/apply',
      async (route) => {
        applyBody = route.request().postDataJSON();
        const sessions = applyBody.overrides?.['prop-price'] as
          | { sessions_count?: number }
          | undefined;
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            results: [
              sessions?.sessions_count
                ? { id: 'prop-price', status: 'applied' }
                : {
                    id: 'prop-price',
                    status: 'error',
                    error: 'Add the number of classes for this term price',
                  },
            ],
          }),
        });
      }
    );
    await adminPage.goto('/admin/dashboard?section=organizations&org=org-1');
    const card = adminPage.getByTestId('leaflet-enrichment');
    await expect(card.getByRole('heading', { name: 'Leaflet enrichment' })).toBeVisible();
    await expect(
      card.getByText('Add the number of classes for this term price')
    ).toBeVisible();
    await card.getByRole('checkbox', { name: 'Select Price · Painting Workshops' }).check();
    await expect(card.getByRole('button', { name: 'Apply selected' })).toHaveAttribute(
      'title',
      'Add the number of classes for this term price'
    );
    await card.getByRole('button', { name: 'Apply selected' }).click();
    await expect(
      card.getByText('Add the number of classes for this term price')
    ).toHaveCount(1);
    await card.getByLabel('Classes in the term').fill('8.5');
    await card.getByRole('checkbox', { name: 'Select Price · Painting Workshops' }).check();
    await expect(card.getByRole('button', { name: 'Apply selected' })).toHaveAttribute(
      'title',
      'Add the number of classes for this term price'
    );
    await card.getByLabel('Classes in the term').fill('8a');
    await expect(card.getByLabel('Classes in the term')).toHaveValue('8a');
    await card.getByLabel('Classes in the term').fill('8');
    await card.getByLabel('Currency').selectOption('HKD');
    await card.getByRole('checkbox', { name: 'Select Price · Painting Workshops' }).check();
    await expect(card.getByRole('button', { name: 'Apply selected' })).toHaveAttribute(
      'title',
      'Apply selected'
    );
    await card.getByRole('button', { name: 'Apply selected' }).click();
    await expect(card.getByText('Selected changes were applied.')).toBeVisible();
    expect(applyBody.overrides?.['prop-price']).toEqual({
      sessions_count: 8,
      currency: 'HKD',
    });
  });

  test('sends a free trial the reviewer ticks on a class price', async ({
    adminPage,
  }) => {
    let applyBody: { ids?: string[]; overrides?: Record<string, unknown> } = {};
    await adminPage.route(
      '**/api/mock/**/admin/organizations/org-1/enrichment',
      async (route) => {
        if (route.request().method() !== 'GET') {
          await route.fallback();
          return;
        }
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            run: {
              id: 'run-trial-price',
              org_id: 'org-1',
              status: 'ready',
              source: 'leaflet',
              seed_url: 'https://leaflets.example/class.jpg',
              pages_fetched: 1,
              bytes_fetched: 80,
              model: null,
              cost_usd: 0.01,
              error: null,
              created_at: new Date().toISOString(),
              finished_at: new Date().toISOString(),
            },
            proposals: [
              {
                id: 'prop-trial',
                section: 'Pricing',
                kind: 'create_pricing',
                field: null,
                label: 'Price · Painting Workshops',
                current_value: null,
                proposed_value: {
                  activity_name: 'Painting Workshops',
                  pricing_type: 'per_class',
                  amount: '180',
                  currency: 'HKD',
                  location_address: '',
                },
                confidence: 0.8,
                unverified: false,
                evidence: [],
                status: 'pending',
                blockers: [],
              },
            ],
            venues: [{ id: 'venue-1', address: '1 Test Street', status: 'open' }],
          }),
        });
      }
    );
    await adminPage.route(
      '**/api/mock/**/admin/organizations/org-1/enrichment/apply',
      async (route) => {
        applyBody = route.request().postDataJSON();
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            results: [{ id: 'prop-trial', status: 'applied' }],
          }),
        });
      }
    );
    await adminPage.goto('/admin/dashboard?section=organizations&org=org-1');
    const card = adminPage.getByTestId('leaflet-enrichment');
    const trial = card.getByRole('checkbox', { name: 'Free trial class offered' });
    await expect(trial).toBeVisible();
    await card.getByLabel('Pricing type').selectOption('per_hour');
    await expect(trial).toHaveCount(0);
    await card.getByLabel('Pricing type').selectOption('per_class');
    await expect(trial).toBeVisible();
    await trial.check();
    await card.getByRole('checkbox', { name: 'Select Price · Painting Workshops' }).check();
    await card.getByRole('button', { name: 'Apply selected' }).click();
    await expect(card.getByText('Selected changes were applied.')).toBeVisible();
    expect(applyBody.overrides?.['prop-trial']).toEqual({
      free_trial_class_offered: true,
    });
  });

  test('says the model is reading once the pages are stored', async ({
    adminPage,
  }) => {
    await adminPage.route(
      '**/api/mock/**/admin/organizations/org-1/enrichment',
      async (route) => {
        if (route.request().method() !== 'GET') {
          await route.fallback();
          return;
        }
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            run: {
              id: 'run-extracting',
              org_id: 'org-1',
              status: 'extracting',
              seed_url: 'https://org-one.example',
              pages_fetched: 12,
              bytes_fetched: 1200,
              model: null,
              cost_usd: 0,
              error: null,
              created_at: new Date().toISOString(),
              finished_at: null,
            },
            proposals: [],
            venues: [],
          }),
        });
      }
    );
    await adminPage.goto('/admin/dashboard?section=organizations&org=org-1');
    await expect(adminPage.getByTestId('enrichment-activity')).toHaveText(
      'Reading pages with the model…'
    );
    await expect(adminPage.getByText('12 pages')).toBeVisible();
    await expect(adminPage.getByText('Reading the website…')).toHaveCount(0);
    await expect(adminPage.getByTestId('enrichment-settings')).toBeVisible();
  });
});

test.describe('Organizations Panel - versions unavailable', () => {
  test.use({ versionsUnavailable: true });

  test('shows an unavailable version control when history returns 404', async ({
    adminPage,
  }) => {
    await adminPage.goto('/admin/dashboard?section=organizations&org=org-1');
    await expect(adminPage.getByRole('heading', { name: 'Test Organization 1' })).toBeVisible();
    await expect(adminPage.getByRole('heading', { name: 'Details' })).toBeVisible();
    await expect(adminPage.getByRole('button', { name: 'Versions unavailable' })).toBeDisabled();
    await expect(adminPage.getByRole('button', { name: /Latest/ })).toHaveCount(0);
  });
});

test.describe('Organizations Panel - Admin vs Manager', () => {
  test('admin should see all organizations', async ({ adminPage }) => {
    await adminPage.goto('/admin/dashboard');
    await showAllCatalogNeighbourhoods(adminPage);

    // Should see both organizations
    await expect(adminPage.getByText('Test Organization 1')).toBeVisible();
    await expect(adminPage.getByText('Test Organization 2')).toBeVisible();
  });

  test('admin should see the review column', async ({ adminPage }) => {
    await adminPage.goto('/admin/dashboard?section=catalog');
    await expect(adminPage.getByRole('columnheader', { name: 'Review' })).toBeVisible();
  });

  test('admin should see manager selector in form', async ({ adminPage }) => {
    await adminPage.goto('/admin/dashboard');
    await adminPage.getByRole('button', { name: 'New organization', exact: true }).click();

    // Should see Manager field
    await expect(adminPage.getByLabel('Manager')).toBeVisible();
  });

  test('admin should be able to create new organizations', async ({ adminPage }) => {
    await adminPage.goto('/admin/dashboard');

    await expect(adminPage.getByRole('button', { name: 'New organization', exact: true })).toBeVisible();
    await adminPage.getByRole('button', { name: 'New organization', exact: true }).click();
    await expect(adminPage.getByRole('button', { name: 'Create' })).toBeVisible();
  });
});
