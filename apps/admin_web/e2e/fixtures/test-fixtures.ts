import { expect, test as base, Page, Route } from '@playwright/test';

import type { GeographicAreaNode } from '../../src/lib/api-client-user';
import {
  areaIdForCatalogDefault,
  areaNameInTree,
} from '../../src/lib/catalog-defaults';
import { E2E_SEARCH_AREA_SCOPE } from '../catalog-scope';

/**
 * Mock user data for testing different auth states
 */
export interface MockUser {
  email: string;
  sub: string;
  groups: string[];
  name?: string;
}

export const mockAdminUser: MockUser = {
  email: 'admin@example.com',
  sub: 'admin-user-id-123',
  groups: ['admin'],
  name: 'Admin User',
};

export const mockManagerUser: MockUser = {
  email: 'manager@example.com',
  sub: 'manager-user-id-456',
  groups: ['manager'],
  name: 'Manager User',
};

export const mockAdminManagerUser: MockUser = {
  email: 'admin-manager@example.com',
  sub: 'admin-manager-id-789',
  groups: ['admin', 'manager'],
  name: 'Admin Manager User',
};

export const mockRegularUser: MockUser = {
  email: 'user@example.com',
  sub: 'regular-user-id-000',
  groups: [],
  name: 'Regular User',
};

/**
 * Creates a mock JWT token payload for testing
 */
function createMockIdToken(user: MockUser): string {
  const payload = {
    sub: user.sub,
    email: user.email,
    'cognito:groups': user.groups,
    name: user.name,
    email_verified: true,
    iss: 'https://cognito-idp.us-east-1.amazonaws.com/us-east-1_mock',
    aud: 'mock-client-id-12345',
    token_use: 'id',
    auth_time: Math.floor(Date.now() / 1000),
    exp: Math.floor(Date.now() / 1000) + 3600, // 1 hour from now
    iat: Math.floor(Date.now() / 1000),
  };

  // Simple base64 encoding (not a real JWT, but sufficient for testing)
  const header = btoa(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const body = btoa(JSON.stringify(payload));
  const signature = btoa('mock-signature');

  return `${header}.${body}.${signature}`;
}

/**
 * Creates mock tokens object for localStorage
 */
function createMockTokens(user: MockUser) {
  return {
    accessToken: 'mock-access-token-' + user.sub,
    idToken: createMockIdToken(user),
    refreshToken: 'mock-refresh-token-' + user.sub,
    expiresAt: Date.now() + 3600 * 1000,
  };
}

/**
 * Mock organization data
 */
export const mockOrganizations = [
  {
    id: 'org-1',
    name: 'Test Organization 1',
    description: 'First test organization',
    name_translations: {
      en: 'Test Organization 1',
      zh: 'Test Organization 1 (zh)',
      yue: 'Test Organization 1 (yue)',
    },
    description_translations: {
      en: 'First test organization',
      zh: 'First test organization (zh)',
      yue: 'First test organization (yue)',
    },
    manager_id: 'manager-user-id-456',
    phone_country_code: 'HK',
    phone_number: '12345678',
    email: 'contact@org-one.test',
    website: 'https://org-one.example',
    whatsapp: '@orgone',
    facebook: 'https://facebook.com/orgone',
    instagram: '@orgone',
    tiktok: '@orgone',
    twitter: '@orgone',
    xiaohongshu: '@orgone',
    wechat: '@orgone',
    media_urls: [],
    logo_media_url: null,
    source: 'lcsd',
    source_id: 'lcsd-1',
    source_url: 'https://lcsd.example/org-one',
    source_note: 'Checked listing',
    description_source: 'official',
    status: 'operational',
    review_status: 'pending_review',
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
    version: 2,
    media_version: 2,
  },
  {
    id: 'org-2',
    name: 'Test Organization 2',
    description: 'Second test organization',
    name_translations: {
      en: 'Test Organization 2',
      zh: 'Test Organization 2 (zh)',
      yue: 'Test Organization 2 (yue)',
    },
    description_translations: {
      en: 'Second test organization',
      zh: 'Second test organization (zh)',
      yue: 'Second test organization (yue)',
    },
    manager_id: 'admin-manager-id-789',
    phone_country_code: 'HK',
    phone_number: '87654321',
    email: 'contact@org-two.test',
    website: null,
    whatsapp: '',
    facebook: '',
    instagram: '',
    tiktok: '',
    twitter: '',
    xiaohongshu: '',
    wechat: '',
    media_urls: [],
    logo_media_url: null,
    status: 'operational',
    review_status: 'approved',
    created_at: '2024-01-02T00:00:00Z',
    updated_at: '2024-01-02T00:00:00Z',
    version: 1,
    media_version: 1,
  },
];

/**
 * Mock activities data
 */
export const mockActivities = [
  {
    id: 'activity-1',
    org_id: 'org-1',
    category_id: 'cat-water',
    name: 'Swimming Class',
    description: 'Learn to swim',
    name_translations: {
      en: 'Swimming Class',
      zh: 'Swimming Class (zh)',
      yue: 'Swimming Class (yue)',
    },
    description_translations: {
      en: 'Learn to swim',
      zh: 'Learn to swim (zh)',
      yue: 'Learn to swim (yue)',
    },
    age_min: 5,
    age_max: 12,
    source_url: 'https://lcsd.example/swim',
    source_note: 'Class listing',
    kind: 'class',
    facts: { drop_in: false },
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
    version: 1,
  },
  {
    id: 'activity-2',
    org_id: 'org-1',
    category_id: 'cat-paint',
    name: 'Art Workshop',
    description: 'Creative art activities',
    name_translations: {
      en: 'Art Workshop',
      zh: 'Art Workshop (zh)',
      yue: 'Art Workshop (yue)',
    },
    description_translations: {
      en: 'Creative art activities',
      zh: 'Creative art activities (zh)',
      yue: 'Creative art activities (yue)',
    },
    age_min: 3,
    age_max: 10,
    kind: 'camp',
    facts: {},
    created_at: '2024-01-02T00:00:00Z',
    updated_at: '2024-01-02T00:00:00Z',
    version: 1,
  },
];

export const mockActivityCategoryTree = [
  {
    id: 'cat-sport',
    parent_id: null,
    name: 'Sport',
    name_translations: {
      en: 'Sport',
      zh: 'Sport (zh)',
      yue: 'Sport (yue)',
    },
    display_order: 1,
    children: [
      {
        id: 'cat-water',
        parent_id: 'cat-sport',
        name: 'Water Sports',
        name_translations: {
          en: 'Water Sports',
          zh: 'Water Sports (zh)',
          yue: 'Water Sports (yue)',
        },
        display_order: 1,
        children: [],
      },
      {
        id: 'cat-team',
        parent_id: 'cat-sport',
        name: 'Team Sports',
        name_translations: {
          en: 'Team Sports',
          zh: 'Team Sports (zh)',
          yue: 'Team Sports (yue)',
        },
        display_order: 2,
        children: [],
      },
    ],
  },
  {
    id: 'cat-arts',
    parent_id: null,
    name: 'Arts',
    name_translations: {
      en: 'Arts',
      zh: 'Arts (zh)',
      yue: 'Arts (yue)',
    },
    display_order: 2,
    children: [
      {
        id: 'cat-paint',
        parent_id: 'cat-arts',
        name: 'Painting',
        name_translations: {
          en: 'Painting',
          zh: 'Painting (zh)',
          yue: 'Painting (yue)',
        },
        display_order: 1,
        children: [],
      },
    ],
  },
  {
    id: 'cat-places',
    parent_id: null,
    name: 'Places to play',
    name_translations: { en: 'Places to play' },
    display_order: 110,
    show_in_wizard: false,
    hidden_from_public: false,
    is_system: true,
    system_role: 'places',
    children: [
      {
        id: 'cat-playground',
        parent_id: 'cat-places',
        name: 'Playground and park',
        name_translations: { en: 'Playground and park' },
        display_order: 1,
        children: [],
      },
    ],
  },
  {
    id: 'cat-schools',
    parent_id: null,
    name: 'Schools',
    name_translations: { en: 'Schools' },
    display_order: 140,
    show_in_wizard: false,
    hidden_from_public: true,
    is_system: true,
    system_role: 'schools',
    children: [
      {
        id: 'cat-primary',
        parent_id: 'cat-schools',
        name: 'Primary school',
        name_translations: { en: 'Primary school' },
        display_order: 1,
        children: [],
      },
    ],
  },
];

export const mockActivityCategories = [
  {
    id: 'cat-paint',
    parent_id: 'cat-arts',
    name: 'Painting',
    name_translations: {
      en: 'Painting',
      zh: 'Painting (zh)',
      yue: 'Painting (yue)',
    },
    display_order: 1,
    children: [],
  },
  {
    id: 'cat-team',
    parent_id: 'cat-sport',
    name: 'Team Sports',
    name_translations: {
      en: 'Team Sports',
      zh: 'Team Sports (zh)',
      yue: 'Team Sports (yue)',
    },
    display_order: 2,
    children: [],
  },
  {
    id: 'cat-sport',
    parent_id: null,
    name: 'Sport',
    name_translations: {
      en: 'Sport',
      zh: 'Sport (zh)',
      yue: 'Sport (yue)',
    },
    display_order: 1,
    children: [],
  },
  {
    id: 'cat-arts',
    parent_id: null,
    name: 'Arts',
    name_translations: {
      en: 'Arts',
      zh: 'Arts (zh)',
      yue: 'Arts (yue)',
    },
    display_order: 2,
    children: [],
  },
  {
    id: 'cat-water',
    parent_id: 'cat-sport',
    name: 'Water Sports',
    name_translations: {
      en: 'Water Sports',
      zh: 'Water Sports (zh)',
      yue: 'Water Sports (yue)',
    },
    display_order: 1,
    children: [],
  },
  {
    id: 'cat-places',
    parent_id: null,
    name: 'Places to play',
    name_translations: { en: 'Places to play' },
    display_order: 110,
    show_in_wizard: false,
    hidden_from_public: false,
    is_system: true,
    system_role: 'places',
    children: [],
  },
  {
    id: 'cat-schools',
    parent_id: null,
    name: 'Schools',
    name_translations: { en: 'Schools' },
    display_order: 140,
    show_in_wizard: false,
    hidden_from_public: true,
    is_system: true,
    system_role: 'schools',
    children: [],
  },
  {
    id: 'cat-primary',
    parent_id: 'cat-schools',
    name: 'Primary school',
    name_translations: { en: 'Primary school' },
    display_order: 1,
    show_in_wizard: false,
    hidden_from_public: false,
    is_system: false,
    system_role: null,
    children: [],
  },
];

/**
 * Mock Cognito users data
 */
export const mockCognitoUsers = [
  {
    sub: 'manager-user-id-456',
    username: 'manager@example.com',
    email: 'manager@example.com',
    name: 'Manager User',
    enabled: true,
    status: 'CONFIRMED',
    groups: ['manager'],
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
    last_auth_time: '2024-01-10T00:00:00Z',
    attributes: {
      email: 'manager@example.com',
      name: 'Manager User',
      'custom:feedback_stars': '2',
    },
    managed_organizations: [
      { id: 'org-harbor', name: 'Harbor Studio' },
      { id: 'org-1', name: 'Test Organization 1' },
    ],
  },
  {
    sub: 'admin-manager-id-789',
    username: 'admin-manager@example.com',
    email: 'admin-manager@example.com',
    name: 'Admin Manager User',
    enabled: true,
    status: 'CONFIRMED',
    groups: ['admin', 'manager'],
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
    last_auth_time: '2024-01-12T00:00:00Z',
    attributes: {
      email: 'admin-manager@example.com',
      name: 'Admin Manager User',
      'custom:feedback_stars': '5',
    },
    managed_organizations: [{ id: 'org-2', name: 'Test Organization 2' }],
  },
  {
    sub: 'admin-user-id-123',
    username: 'admin@example.com',
    email: 'admin@example.com',
    name: 'Admin User',
    enabled: true,
    status: 'CONFIRMED',
    groups: ['admin'],
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
    last_auth_time: '2024-01-10T00:00:00Z',
    attributes: {
      email: 'admin@example.com',
      name: 'Admin User',
    },
    managed_organizations: [],
  },
];

/**
 * Mock locations data
 */
export const mockLocations = [
  {
    id: 'loc-1',
    org_id: 'org-1',
    area_id: 'area-hk-wanchai-centre',
    name: 'Harbour Hall',
    status: 'temporarily_closed',
    address: '123 Test Street',
    lat: 22.278,
    lng: 114.175,
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
    version: 1,
  },
  {
    id: 'loc-2',
    org_id: 'org-1',
    area_id: 'area-hk-wanchai-centre',
    name: 'Harbour Hall',
    status: 'open',
    address: '9 Hill Road',
    lat: 22.279,
    lng: 114.176,
    created_at: '2024-01-02T00:00:00Z',
    updated_at: '2024-01-02T00:00:00Z',
    version: 1,
  },
];

export const mockPricing = [
  {
    id: 'pricing-1',
    activity_id: 'activity-1',
    location_id: 'loc-1',
    pricing_type: 'per_class',
    amount: 220,
    currency: 'HKD',
    sessions_count: null,
    free_trial_class_offered: false,
    created_at: '2024-01-05T00:00:00Z',
    updated_at: '2024-01-05T00:00:00Z',
    version: 1,
  },
];

export const mockSchedules = [
  {
    id: 'schedule-1',
    activity_id: 'activity-1',
    location_id: 'loc-1',
    schedule_type: 'weekly',
    weekly_entries: [
      {
        day_of_week_utc: 1,
        start_minutes_utc: 60,
        end_minutes_utc: 120,
      },
    ],
    languages: ['zh-HK'],
    created_at: '2024-01-06T00:00:00Z',
    updated_at: '2024-01-06T00:00:00Z',
    version: 1,
  },
];

export const mockAuditLogs = [
  {
    id: 'audit-1',
    table_name: 'organizations',
    record_id: 'org-1',
    action: 'UPDATE',
    source: 'admin',
    user_id: 'admin-user-id-123',
    request_id: 'req-1',
    changed_fields: ['name', 'description'],
    old_values: { name: 'Test Organization 1' },
    new_values: { name: 'Test Organization 1 Updated' },
    timestamp: '2024-01-07T10:00:00Z',
    ip_address: '127.0.0.1',
    user_agent: 'playwright',
  },
  {
    id: 'audit-2',
    table_name: 'activities',
    record_id: 'activity-1',
    action: 'INSERT',
    source: '',
    user_id: null,
    request_id: null,
    changed_fields: ['activity_id', 'location_id'],
    old_values: {},
    new_values: { activity_id: 'activity-1' },
    timestamp: '2024-01-07T11:00:00Z',
    ip_address: null,
    user_agent: null,
  },
  {
    id: 'audit-3',
    table_name: 'locations',
    record_id: 'loc-1',
    action: 'DELETE',
    source: 'partner',
    user_id: 'api-key:api-key-1',
    request_id: 'req-key',
    changed_fields: ['name'],
    old_values: { name: 'Old place' },
    new_values: { name: 'New place' },
    timestamp: '2024-01-07T12:00:00Z',
    ip_address: null,
    user_agent: null,
  },
  {
    id: 'audit-4',
    table_name: 'tickets',
    record_id: 'ticket-1',
    action: 'DELETE',
    source: 'category-scan',
    user_id: 'category-scan:run-1',
    request_id: 'req-scan',
    changed_fields: ['category_id'],
    old_values: { category_id: 'old' },
    new_values: { category_id: 'new' },
    timestamp: '2024-01-07T13:00:00Z',
    ip_address: null,
    user_agent: null,
  },
];

export const MOCK_STANLEY_AREA_ID = '8e20eb5e-f30a-5b98-b60c-6c9b4b4a81e3';

export const mockAreaTree = [
  {
    id: 'area-hk',
    parent_id: null,
    name: 'Hong Kong',
    name_translations: {
      en: 'Hong Kong',
      zh: 'Hong Kong (zh)',
      yue: 'Hong Kong (yue)',
    },
    level: 'country',
    code: 'HK',
    active: true,
    display_order: 1,
    children: [
      {
        id: 'area-hk-island',
        parent_id: 'area-hk',
        name: 'Hong Kong Island',
        name_translations: {
          en: 'Hong Kong Island',
          zh: 'Hong Kong Island (zh)',
          yue: 'Hong Kong Island (yue)',
        },
        level: 'region',
        code: null,
        active: true,
        display_order: 1,
        children: [
          {
            id: 'area-hk-wanchai',
            parent_id: 'area-hk-island',
            name: 'Wan Chai',
            name_translations: {
              en: 'Wan Chai',
              zh: 'Wan Chai (zh)',
              yue: 'Wan Chai (yue)',
            },
            level: 'district',
            code: null,
            active: true,
            display_order: 1,
            children: [
              {
                id: 'area-hk-wanchai-centre',
                parent_id: 'area-hk-wanchai',
                name: 'Wan Chai',
                name_translations: {
                  en: 'Wan Chai',
                  zh: 'Wan Chai (zh)',
                  yue: 'Wan Chai (yue)',
                },
                level: 'neighbourhood',
                code: null,
                active: true,
                display_order: 1,
                lat: 22.2772,
                lng: 114.1728,
                children: [],
              },
              {
                id: 'area-hk-causeway',
                parent_id: 'area-hk-wanchai',
                name: 'Causeway Bay',
                name_translations: {
                  en: 'Causeway Bay',
                  zh: 'Causeway Bay (zh)',
                  yue: 'Causeway Bay (yue)',
                },
                level: 'neighbourhood',
                code: null,
                active: true,
                display_order: 2,
                lat: 22.2803,
                lng: 114.1846,
                children: [],
              },
            ],
          },
          {
            id: 'area-hk-southern',
            parent_id: 'area-hk-island',
            name: 'Southern',
            name_translations: {
              en: 'Southern',
              zh: 'Southern (zh)',
              yue: 'Southern (yue)',
            },
            level: 'district',
            code: null,
            active: true,
            display_order: 2,
            children: [
              {
                id: MOCK_STANLEY_AREA_ID,
                parent_id: 'area-hk-southern',
                name: 'Stanley',
                name_translations: {
                  en: 'Stanley',
                  zh: 'Stanley (zh)',
                  yue: 'Stanley (yue)',
                },
                level: 'neighbourhood',
                code: null,
                active: true,
                display_order: 1,
                lat: 22.2188,
                lng: 114.2114,
                children: [],
              },
            ],
          },
        ],
      },
    ],
  },
];

/** Name Catalog shows for `E2E_SEARCH_AREA_SCOPE` against the areas mock. */
export function catalogScopeDefaultName(): string {
  const tree = mockAreaTree as unknown as GeographicAreaNode[];
  return areaNameInTree(tree, areaIdForCatalogDefault(tree, E2E_SEARCH_AREA_SCOPE));
}

/** Clear Catalog's default area so list assertions see every org. */
export async function showAllCatalogNeighbourhoods(page: Page): Promise<void> {
  const input = page.getByLabel('Neighbourhood');
  const expected = catalogScopeDefaultName();
  await expect(input).toHaveValue(expected);
  if (!expected) {
    return;
  }
  await input.click();
  await page.getByRole('option', { name: 'All neighbourhoods' }).click();
  await expect(input).toHaveValue('');
}

/**
 * Mock tickets data
 */
export const mockTickets = [
  {
    id: 'ticket-1',
    ticket_id: 'T00001',
    ticket_type: 'access_request',
    submitter_id: 'pending-user-id',
    submitter_email: 'pending@example.com',
    organization_name: 'New Organization',
    status: 'pending',
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
    reviewed_at: null,
    reviewed_by: null,
    admin_notes: null,
  },
];

export const mockFeedbackLabels = [
  {
    id: 'label-friendly',
    name: 'Friendly staff',
    name_translations: { zh: '親切職員', yue: '親切職員' },
    display_order: 0,
  },
  {
    id: 'label-clean',
    name: 'Clean space',
    name_translations: { zh: '乾淨環境', yue: '乾淨環境' },
    display_order: 1,
  },
];

export const mockApiKeys = [
  {
    id: 'api-key-1',
    name: 'Partner read key',
    key_prefix: 'stk_readkey1',
    scope: 'read',
    org_id: null,
    status: 'active',
    created_by: 'admin-user-id-123',
    created_at: '2024-01-01T00:00:00Z',
    expires_at: null,
    revoked_at: null,
    last_used_at: '2024-01-10T08:00:00Z',
  },
  {
    id: 'api-key-2',
    name: 'Org One CRUD key',
    key_prefix: 'stk_crudkey2',
    scope: 'crud',
    org_id: 'org-1',
    status: 'active',
    created_by: 'admin-user-id-123',
    created_at: '2024-01-02T00:00:00Z',
    expires_at: '2030-01-01T00:00:00Z',
    revoked_at: null,
    last_used_at: null,
  },
  {
    id: 'api-key-3',
    name: 'Old revoked key',
    key_prefix: 'stk_oldkey33',
    scope: 'read',
    org_id: null,
    status: 'revoked',
    created_by: 'admin-user-id-123',
    created_at: '2023-06-01T00:00:00Z',
    expires_at: null,
    revoked_at: '2023-12-01T00:00:00Z',
    last_used_at: '2023-11-30T00:00:00Z',
  },
];

export const mockOrganizationFeedback = [
  {
    id: 'feedback-1',
    organization_id: 'org-1',
    organization_name: 'Test Organization 1',
    submitter_id: 'regular-user-id-000',
    submitter_email: 'user@example.com',
    stars: 4,
    label_ids: ['label-friendly'],
    description: 'Great staff and friendly environment.',
    source_ticket_id: 'F00001',
    created_at: '2024-01-03T00:00:00Z',
    updated_at: '2024-01-03T00:00:00Z',
  },
];

/**
 * Sets up authentication state in the browser for a given user
 */
export async function setupAuth(page: Page, user: MockUser | null): Promise<void> {
  if (user) {
    const tokens = createMockTokens(user);
    await page.addInitScript((tokensStr) => {
      localStorage.setItem('admin_auth_tokens', tokensStr);
    }, JSON.stringify(tokens));
  } else {
    await page.addInitScript(() => {
      localStorage.removeItem('admin_auth_tokens');
    });
  }
}

/**
 * Sets up API mocks for common endpoints
 */
function resourceIdFromUrl(url: string): string {
  const pathname = new URL(url).pathname.replace(/\/+$/, '');
  return decodeURIComponent(pathname.split('/').pop() ?? '');
}

export async function setupApiMocks(
  page: Page,
  options: { versionsUnavailable?: boolean } = {}
): Promise<void> {
  await page.route('https://cdn.example/class.png', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'image/png',
      body: Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAHgAAABQCAIAAABd+SbeAAAAg0lEQVR42u3QQQkAAAgEsAtmCPtjGFuIj8ESLNPFgSgQLRrRokVbEC0a0aJFWxAtGtGiRSNaNKJFi0a0aESLFo1o0YgWLRrRohEtWjSiRSNatGhEi0a0aNGIFo1o0aIRLRrRokUjWjSiRYtGtGhEixaNaNGIFi0a0aIRLVo0okUj+o8Flp6/DZENHX4AAAAASUVORK5CYII=',
        'base64'
      ),
    });
  });

  await page.route('https://maps.googleapis.com/**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/javascript',
      body: [
        'window.google = window.google || {};',
        'function installPinDrag(marker, el) {',
        '  let origin = null;',
        '  function draggable() { return Boolean(marker.draggable || marker.gmpDraggable); }',
        '  function down(event) {',
        '    if (!draggable()) return;',
        '    origin = { x: event.clientX, y: event.clientY, moved: false };',
        '  }',
        '  function move(event) {',
        '    if (!origin) return;',
        '    if (Math.abs(event.clientX - origin.x) + Math.abs(event.clientY - origin.y) > 8) origin.moved = true;',
        '  }',
        '  function up() {',
        '    if (!origin || !origin.moved || !draggable()) { origin = null; return; }',
        '    origin = null;',
        '    const position = typeof marker.getPosition === "function" ? marker.getPosition() : marker.position;',
        '    if (!position) return;',
        '    const lat = (typeof position.lat === "function" ? position.lat() : position.lat) + 0.001;',
        '    const lng = (typeof position.lng === "function" ? position.lng() : position.lng) + 0.001;',
        '    const next = { lat: lat, lng: lng };',
        '    if (typeof marker.setPosition === "function") marker.setPosition(next);',
        '    else marker.position = next;',
        '    (marker._listeners.dragend || []).forEach(function (fn) { fn(); });',
        '  }',
        '  el.addEventListener("pointerdown", down);',
        '  el.addEventListener("pointermove", move);',
        '  el.addEventListener("pointerup", up);',
        '  el.addEventListener("mousedown", down);',
        '  window.addEventListener("mousemove", move);',
        '  window.addEventListener("mouseup", up);',
        '}',
        'function markDraggable(marker) {',
        '  if (!marker.el) return;',
        '  const on = Boolean(marker.draggable || marker.gmpDraggable);',
        '  marker.el.dataset.draggable = on ? "true" : "false";',
        '}',
        'function paintPin(marker, title) {',
        '  const el = document.createElement("button");',
        '  el.type = "button";',
        '  el.textContent = title || "Pin";',
        '  el.setAttribute("aria-label", title || "Pin");',
        '  el.style.cssText = "position:absolute;left:45%;top:45%;background:#fff;border:1px solid #334155;border-radius:999px;padding:4px 10px;font:14px sans-serif;";',
        '  marker.el = el;',
        '  marker._listeners = { dragend: [] };',
        '  installPinDrag(marker, el);',
        '  return el;',
        '}',
        'function rememberPin(marker, value) {',
        '  marker._position = value;',
        '  if (!marker.el || !value) return;',
        '  const lat = typeof value.lat === "function" ? value.lat() : value.lat;',
        '  const lng = typeof value.lng === "function" ? value.lng() : value.lng;',
        '  marker.el.dataset.lat = String(lat);',
        '  marker.el.dataset.lng = String(lng);',
        '}',
        'window.google.maps = {',
        '  Map: class {',
        '    constructor(el, opts) {',
        '      this.el = el;',
        '      this.opts = opts || {};',
        '      el.style.position = "relative";',
        '      el.style.background = "#dbe7f3";',
        '      if (this.opts.mapId === "DEMO_MAP_ID") {',
        '        const note = document.createElement("p");',
        '        note.textContent = "For development purposes only";',
        '        el.appendChild(note);',
        '      }',
        '    }',
        '    fitBounds() {}',
        '    setCenter() {}',
        '    setZoom() {}',
        '  },',
        '  Marker: class {',
        '    constructor(opts) {',
        '      opts = opts || {};',
        '      paintPin(this, opts.title);',
        '      this.draggable = Boolean(opts.draggable);',
        '      markDraggable(this);',
        '      this._map = opts.map || null;',
        '      this._position = null;',
        '      if (opts.position) this.setPosition(opts.position);',
        '      if (opts.map && opts.map.el) opts.map.el.appendChild(this.el);',
        '    }',
        '    setPosition(value) { rememberPin(this, value); }',
        '    getPosition() { return this._position; }',
        '    setDraggable(value) { this.draggable = Boolean(value); markDraggable(this); }',
        '    setMap(value) {',
        '      this._map = value;',
        '      if (!value && this.el) this.el.remove();',
        '    }',
        '    addListener(name, fn) {',
        '      const el = this.el;',
        '      if (name === "click") el.addEventListener("click", fn);',
        '      if (name === "dragend") this._listeners.dragend.push(fn);',
        '      return { remove() { el.removeEventListener("click", fn); } };',
        '    }',
        '  },',
        '  marker: {',
        '    AdvancedMarkerElement: class {',
        '      constructor(opts) {',
        '        opts = opts || {};',
        '        paintPin(this, opts.title);',
        '        this._map = opts.map || null;',
        '        this.gmpDraggable = Boolean(opts.gmpDraggable);',
        '        this.position = opts.position || null;',
        '        if (opts.map && opts.map.el) opts.map.el.appendChild(this.el);',
        '      }',
        '      set gmpDraggable(value) {',
        '        this._gmpDraggable = Boolean(value);',
        '        markDraggable(this);',
        '      }',
        '      get gmpDraggable() { return this._gmpDraggable; }',
        '      set position(value) { rememberPin(this, value); }',
        '      get position() { return this._position; }',
        '      setPosition(value) { this.position = value; }',
        '      getPosition() { return this._position; }',
        '      set map(value) {',
        '        this._map = value;',
        '        if (!value && this.el) this.el.remove();',
        '      }',
        '      get map() { return this._map; }',
        '      addListener(name, fn) {',
        '        const el = this.el;',
        '        if (name === "click") el.addEventListener("click", fn);',
        '        if (name === "dragend") this._listeners.dragend.push(fn);',
        '        return { remove() { el.removeEventListener("click", fn); } };',
        '      }',
        '    }',
        '  },',
        '  InfoWindow: class {',
        '    constructor() {}',
        '    setContent(node) { this.node = node; }',
        '    open(opts) {',
        '      if (!opts || !opts.map || !this.node) return;',
        '      const host = document.createElement("div");',
        '      host.style.cssText = "position:absolute;left:45%;top:30%;background:#fff;padding:8px;border:1px solid #334155;";',
        '      host.append(this.node);',
        '      opts.map.el.appendChild(host);',
        '    }',
        '    close() {}',
        '  },',
        '  LatLng: class { constructor(lat, lng) { this.lat = lat; this.lng = lng; } },',
        '  LatLngBounds: class { extend() {} },',
        '  event: { trigger() {} },',
        '  importLibrary: async function (name) {',
        '    if (name === "marker") return { AdvancedMarkerElement: window.google.maps.marker.AdvancedMarkerElement };',
        '    return window.google.maps;',
        '  },',
        '};',
      ].join('\n'),
    });
  });

  // Mock organizations list
  await page.route('**/api/mock/**/admin/organizations*', async (route) => {
    const method = route.request().method();

    if (method === 'GET') {
      const pathname = new URL(route.request().url()).pathname.replace(/\/+$/, '');
      const idMatch = pathname.match(/\/organizations\/([^/]+)$/);
      if (idMatch) {
        const org = mockOrganizations.find((item) => item.id === idMatch[1]);
        await route.fulfill({
          status: org ? 200 : 404,
          contentType: 'application/json',
          body: JSON.stringify(org ?? { error: 'Not found' }),
        });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ items: mockOrganizations, next_cursor: null }),
      });
    } else if (method === 'POST') {
      const body = route.request().postDataJSON();
      const newOrg = {
        id: 'org-new-' + Date.now(),
        ...body,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify(newOrg),
      });
    } else {
      await route.continue();
    }
  });

  // Mock organization by ID
  await page.route('**/api/mock/**/admin/organizations/*', async (route) => {
    const method = route.request().method();

    if (method === 'GET') {
      const orgId = resourceIdFromUrl(route.request().url());
      const org = mockOrganizations.find((item) => item.id === orgId);
      await route.fulfill({
        status: org ? 200 : 404,
        contentType: 'application/json',
        body: JSON.stringify(org ?? { error: 'Not found' }),
      });
      return;
    }
    if (method === 'DELETE') {
      await route.fulfill({
        status: 204,
      });
    } else if (method === 'PUT' || method === 'PATCH') {
      const body = route.request().postDataJSON();
      const orgId = resourceIdFromUrl(route.request().url());
      const updatedOrg = {
        id: orgId,
        ...body,
        updated_at: new Date().toISOString(),
      };
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(updatedOrg),
      });
    } else {
      await route.continue();
    }
  });

  const enrichmentReady = new Set<string>();
  await page.route(
    '**/api/mock/**/admin/organizations/*/enrichment',
    async (route) => {
      const url = route.request().url();
      const orgId = url.match(/\/organizations\/([^/]+)\/enrichment/)?.[1] ?? '';
      if (route.request().method() === 'POST') {
        enrichmentReady.add(orgId);
        await route.fulfill({
          status: 202,
          contentType: 'application/json',
          body: JSON.stringify({
            run: {
              id: 'run-1',
              org_id: orgId,
              status: 'queued',
              seed_url: 'https://org-one.example',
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
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(
          enrichmentReady.has(orgId)
            ? {
                run: {
                  id: 'run-1',
                  org_id: orgId,
                  status: 'ready',
                  seed_url: 'https://org-one.example',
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
                    id: 'prop-1',
                    section: 'Organization',
                    kind: 'update_organization',
                    field: 'description',
                    label: 'Description',
                    current_value: null,
                    proposed_value: {
                      description: 'Saturday classes for children.',
                    },
                    confidence: 0.9,
                    unverified: false,
                    evidence: [],
                    status: 'pending',
                  },
                  {
                    id: 'prop-media',
                    section: 'Media',
                    kind: 'add_media',
                    field: 'media',
                    label: 'Photo 1',
                    current_value: { photos: 2 },
                    proposed_value: {
                      source_url: 'https://cdn.example/class.png',
                      alt: 'Children painting',
                      logo: false,
                      copyright_notice:
                        'Copied from the provider website for this catalog. Copyright remains with the provider.',
                    },
                    confidence: 0.9,
                    unverified: false,
                    evidence: [],
                    status: 'pending',
                  },
                  {
                    id: 'prop-applied-photo',
                    section: 'Media',
                    kind: 'add_media',
                    field: 'media',
                    label: 'Photo · applied',
                    current_value: null,
                    proposed_value: {
                      source_url: 'https://cdn.example/applied.png',
                      alt: 'Applied class photo',
                      logo: false,
                      stored_url: 'https://cdn.example/applied-stored.png',
                    },
                    confidence: 0.9,
                    unverified: false,
                    evidence: [],
                    status: 'applied',
                  },
                  {
                    id: 'prop-dismissed-photo',
                    section: 'Media',
                    kind: 'add_media',
                    field: 'media',
                    label: 'Photo · dismissed',
                    current_value: null,
                    proposed_value: {
                      source_url: 'https://cdn.example/class.png',
                      alt: 'Dismissed class photo',
                      logo: false,
                    },
                    confidence: 0.8,
                    unverified: false,
                    evidence: [],
                    status: 'dismissed',
                  },
                  {
                    id: 'prop-dismissed-text',
                    section: 'Organization',
                    kind: 'update_organization',
                    field: 'description',
                    label: 'Old description',
                    current_value: null,
                    proposed_value: {
                      description: 'An older sentence that stays dismissed.',
                    },
                    confidence: 0.4,
                    unverified: false,
                    evidence: [],
                    status: 'dismissed',
                  },
                  {
                    id: 'prop-activity',
                    section: 'Activities',
                    kind: 'create_activity',
                    field: null,
                    label: 'Activity · Painting',
                    current_value: null,
                    proposed_value: {
                      name: 'Painting',
                      category_name: 'Art',
                    },
                    confidence: 0.8,
                    unverified: false,
                    evidence: [],
                    status: 'pending',
                  },
                  {
                    id: 'prop-location',
                    section: 'Locations',
                    kind: 'create_location',
                    field: null,
                    label: 'Location · 1 Test Street',
                    current_value: null,
                    proposed_value: {
                      address: '1 Test Street',
                      area_name: 'Wan Chai',
                      area_path: 'Hong Kong Island · Wan Chai',
                    },
                    confidence: 0.8,
                    unverified: false,
                    evidence: [],
                    status: 'pending',
                  },
                ],
                venues: [
                  { id: 'venue-1', address: '1 Test Street' },
                  { id: 'venue-2', address: '2 Test Street' },
                ],
              }
            : { run: null, proposals: [], venues: [] }
        ),
      });
    }
  );

  // Mock activities list
  await page.route('**/api/mock/**/admin/activities*', async (route) => {
    const method = route.request().method();

    if (method === 'GET') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ items: mockActivities, next_cursor: null }),
      });
    } else if (method === 'POST') {
      const body = route.request().postDataJSON();
      const newActivity = {
        id: 'activity-new-' + Date.now(),
        ...body,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify(newActivity),
      });
    } else {
      await route.continue();
    }
  });

  let categoryScanStarted = false;
  let categoryReviewStatus = 'pending';
  await page.route('**/api/mock/**/admin/category-suggestions**', async (route) => {
    const url = route.request().url();
    const method = route.request().method();
    if (url.includes('/scan')) {
      categoryScanStarted = true;
      await route.fulfill({
        status: method === 'POST' ? 202 : 200,
        contentType: 'application/json',
        body: JSON.stringify({
          id: 'run-1',
          status: 'running',
          batch_size: 10,
          total_activities: 2,
          batches_total: 1,
          batches_done: 1,
          confirmed: 0,
          auto_applied: 0,
          reassign_pending: 1,
          proposed: 0,
          skipped: 0,
          failed: 0,
          cost_usd: 0,
        }),
      });
      return;
    }
    if (url.includes('/reviews/bulk')) {
      const raw = route.request().postData() || '{}';
      const body = JSON.parse(raw) as { dry_run?: boolean };
      if (method === 'POST' && !body.dry_run) {
        categoryReviewStatus = 'applied';
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          decided: body.dry_run ? 0 : 1,
          skipped: 0,
          failed: 0,
          matched: 1,
          applicable: 1,
          failures: [],
          next_cursor: null,
        }),
      });
      return;
    }
    if (url.includes('/reviews')) {
      if (method === 'POST') {
        categoryReviewStatus = 'applied';
      }
      const review = {
        id: 'rev-1',
        scan_run_id: 'run-1',
        activity_id: 'activity-1',
        activity_name: 'Clay club',
        org_id: 'org-1',
        org_name: 'Harbor Arts',
        current_category_name: 'Sport',
        proposed_category_id: 'cat-ceramics',
        proposed_category_name: 'Ceramics',
        verdict: 'reassign',
        confidence: 0.62,
        rationale: 'Indoor craft, not sport',
        status: categoryReviewStatus,
      };
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(
          url.includes('/reviews/')
            ? review
            : { items: [review], next_cursor: 'page-2' }
        ),
      });
      return;
    }
    if (url.includes('/settings/test')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ ok: true, message: 'ok' }),
      });
      return;
    }
    if (url.includes('/settings')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          on_import_enabled: false,
          auto_enrich_enabled: true,
          openrouter_model: null,
          default_openrouter_model: 'qwen/qwen3-30b-a3b',
          fallback_models: ['qwen/qwen-turbo'],
          max_evidence_items: 25,
          deny_data_collection: true,
          auto_assign_threshold: 0.9,
          monthly_cost_limit_usd: 50,
        }),
      });
      return;
    }
    if (url.includes('/summary')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          by_status: { pending: 1 },
          by_enrichment_status: { done: 1 },
          pending_activity_total: 2,
          stranded_activity_total: 0,
          month_cost_usd: 0.01,
          review_pending_total: 1,
          auto_applied_total: 0,
          scan_candidate_total: 2,
          scan_limit: 500,
          active_scan_run: categoryScanStarted
            ? {
                id: 'run-1',
                status: 'running',
                batches_total: 1,
                batches_done: 1,
                failed: 0,
                total_activities: 2,
              }
            : null,
        }),
      });
      return;
    }
    if (url.includes('/decision')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          id: 'sug-1',
          requested_name: 'Pottery',
          status: 'approved',
          enrichment_status: 'done',
          activity_count: 2,
        }),
      });
      return;
    }
    if (method === 'GET' && url.includes('/sug-1')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          id: 'sug-1',
          requested_name: 'Pottery',
          status: 'pending',
          enrichment_status: 'done',
          suggested_name: 'Ceramics',
          name_translations: { zh: '陶藝' },
          rationale: 'Hands-on indoor class',
          activity_count: 2,
          activities: [],
          alternatives: { display_order_hint: 3 },
        }),
      });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        items: [
          {
            id: 'sug-1',
            requested_name: 'Pottery',
            status: 'pending',
            enrichment_status: 'done',
            suggested_name: 'Ceramics',
            activity_count: 2,
          },
        ],
        next_cursor: null,
      }),
    });
  });

  // Mock activity categories list
  await page.route('**/api/mock/**/admin/activity-categories*', async (route) => {
    const method = route.request().method();

    if (method === 'GET') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ items: mockActivityCategories, next_cursor: null }),
      });
    } else if (method === 'POST') {
      const body = route.request().postDataJSON();
      const newCategory = {
        id: 'category-new-' + Date.now(),
        ...body,
        children: [],
      };
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify(newCategory),
      });
    } else {
      await route.continue();
    }
  });

  // Mock feedback labels list
  const handleFeedbackLabels = async (route: Route) => {
    const method = route.request().method();
    if (method === 'GET') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ items: mockFeedbackLabels, next_cursor: null }),
      });
    } else if (method === 'POST') {
      const body = route.request().postDataJSON();
      const newLabel = {
        id: 'label-new-' + Date.now(),
        ...body,
      };
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify(newLabel),
      });
    } else {
      await route.continue();
    }
  };
  await page.route(
    '**/api/mock/**/admin/feedback-labels',
    handleFeedbackLabels
  );
  await page.route(
    '**/api/mock/**/admin/feedback-labels?*',
    handleFeedbackLabels
  );

  // Mock feedback label by ID
  await page.route('**/api/mock/**/admin/feedback-labels/*', async (route) => {
    const method = route.request().method();
    const labelId = route.request().url().split('/').pop()?.split('?')[0];
    if (method === 'DELETE') {
      await route.fulfill({ status: 204 });
    } else if (method === 'PUT') {
      const body = route.request().postDataJSON();
      const updated = {
        id: labelId,
        ...body,
      };
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(updated),
      });
    } else {
      await route.continue();
    }
  });

  // Mock organization feedback list
  const handleOrganizationFeedback = async (route: Route) => {
    const method = route.request().method();
    if (method === 'GET') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          items: mockOrganizationFeedback,
          next_cursor: null,
        }),
      });
    } else if (method === 'POST') {
      const body = route.request().postDataJSON();
      const created = {
        id: 'feedback-new-' + Date.now(),
        ...body,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify(created),
      });
    } else {
      await route.continue();
    }
  };
  await page.route(
    '**/api/mock/**/admin/organization-feedback',
    handleOrganizationFeedback
  );
  await page.route(
    '**/api/mock/**/admin/organization-feedback?*',
    handleOrganizationFeedback
  );

  // Mock organization feedback by ID
  await page.route(
    '**/api/mock/**/admin/organization-feedback/*',
    async (route) => {
      const method = route.request().method();
      const feedbackId = route.request().url().split('/').pop()?.split('?')[0];
      if (method === 'DELETE') {
        await route.fulfill({ status: 204 });
      } else if (method === 'PUT') {
        const body = route.request().postDataJSON();
        const updated = {
          id: feedbackId,
          ...body,
          updated_at: new Date().toISOString(),
        };
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(updated),
        });
      } else {
        await route.continue();
      }
    }
  );

  // Mock activity category by ID
  await page.route(
    '**/api/mock/**/admin/activity-categories/*',
    async (route) => {
      const method = route.request().method();
      const url = route.request().url();
      const categoryId = url.split('/').pop()?.split('?')[0];

      if (method === 'DELETE') {
        await route.fulfill({
          status: 204,
        });
      } else if (method === 'PUT') {
        const body = route.request().postDataJSON();
        const updatedCategory = {
          id: categoryId,
          ...body,
          children: [],
        };
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(updatedCategory),
        });
      } else {
        await route.continue();
      }
    }
  );

  // Mock activity category tree (user endpoint)
  await page.route(
    '**/api/mock/**/user/activity-categories*',
    async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ items: mockActivityCategoryTree }),
      });
    }
  );

  // Mock geographic areas tree (user endpoint)
  await page.route('**/api/mock/**/user/areas*', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ items: mockAreaTree }),
    });
  });

  // Mock feedback labels (user endpoint)
  await page.route('**/api/mock/**/user/feedback-labels*', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ items: mockFeedbackLabels }),
    });
  });

  // Mock organization search (user endpoint)
  await page.route('**/api/mock/**/user/organizations*', async (route) => {
    const query = new URL(route.request().url()).searchParams.get('q') ?? '';
    const needle = query.trim().toLowerCase();
    const items = needle
      ? mockOrganizations.filter((org) =>
          org.name.toLowerCase().includes(needle)
        )
      : mockOrganizations;
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ items }),
    });
  });

  // Mock address search (user endpoint)
  await page.route('**/api/mock/**/user/address-search*', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        items: [
          {
            place_id: 1,
            display_name: '123 Test Street, Wan Chai, Hong Kong',
            lat: '22.278',
            lon: '114.175',
            type: 'building',
            address: {
              road: 'Test Street',
              city_district: 'Wan Chai',
              country: 'Hong Kong',
              country_code: 'hk',
            },
          },
        ],
      }),
    });
  });

  // Mock locations list
  await page.route('**/api/mock/**/admin/locations*', async (route) => {
    const method = route.request().method();

    if (method === 'GET') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ items: mockLocations, next_cursor: null }),
      });
    } else if (method === 'POST') {
      const body = route.request().postDataJSON();
      const created = {
        id: 'loc-new-' + Date.now(),
        ...body,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify(created),
      });
    } else {
      await route.continue();
    }
  });

  // Mock location by ID
  await page.route('**/api/mock/**/admin/locations/*', async (route) => {
    const method = route.request().method();
    const locationId = route.request().url().split('/').pop()?.split('?')[0];

    if (method === 'DELETE') {
      await route.fulfill({ status: 204 });
    } else if (method === 'PUT') {
      const body = route.request().postDataJSON();
      const updated = {
        id: locationId,
        ...body,
        updated_at: new Date().toISOString(),
      };
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(updated),
      });
    } else {
      await route.continue();
    }
  });

  // Mock Cognito users list and manager creation
  await page.route('**/api/mock/**/admin/cognito-users*', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (
      request.method() === 'POST' &&
      path.endsWith('/admin/cognito-users')
    ) {
      const body = request.postDataJSON() as { email?: string };
      const email = body.email ?? '';
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          sub: 'new-manager-id-001',
          username: email,
          email,
          email_verified: true,
          enabled: true,
          status: 'CONFIRMED',
          groups: ['manager'],
          created_at: '2024-01-01T00:00:00Z',
          updated_at: '2024-01-01T00:00:00Z',
          attributes: { email },
        }),
      });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ items: mockCognitoUsers, pagination_token: null }),
    });
  });

  // Mock tickets list and review
  await page.route('**/api/mock/**/admin/tickets*', async (route) => {
    const method = route.request().method();
    if (method === 'GET') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ items: mockTickets, next_cursor: null }),
      });
      return;
    }
    if (method === 'PUT') {
      const body = route.request().postDataJSON();
      const url = route.request().url();
      const ticketId = url.split('/').pop()?.split('?')[0];
      const existing = mockTickets.find((ticket) => ticket.id === ticketId);
      const updated = {
        ...(existing ?? mockTickets[0]),
        id: ticketId ?? mockTickets[0].id,
        status: body.action === 'approve' ? 'approved' : 'rejected',
        admin_notes: body.admin_notes ?? null,
        reviewed_at: new Date().toISOString(),
        reviewed_by: 'admin-user-id-123',
      };
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ message: 'Ticket reviewed', ticket: updated }),
      });
      return;
    }
    await route.continue();
  });

  await page.route('**/api/mock/**/admin/tickets/*/review', async (route) => {
    if (route.request().method() !== 'PUT') {
      await route.continue();
      return;
    }
    const body = route.request().postDataJSON();
    const url = route.request().url();
    const parts = url.split('/');
    const ticketId = parts[parts.length - 2];
    const existing = mockTickets.find((ticket) => ticket.id === ticketId);
    const updated = {
      ...(existing ?? mockTickets[0]),
      id: ticketId ?? mockTickets[0].id,
      status: body.action === 'approve' ? 'approved' : 'rejected',
      admin_notes: body.admin_notes ?? null,
      reviewed_at: new Date().toISOString(),
      reviewed_by: 'admin-user-id-123',
    };
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ message: 'Ticket reviewed', ticket: updated }),
    });
  });

  // Mock user access request status endpoint
  await page.route('**/api/mock/**/user/access-request*', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        organizations_count: mockOrganizations.length,
        has_pending_request: false,
        pending_request: null,
      }),
    });
  });

  // Mock user organization suggestions endpoint
  await page.route('**/api/mock/**/user/organization-suggestion*', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ has_pending_suggestion: false, suggestions: [] }),
    });
  });

  // Mock user organization feedback endpoint
  await page.route(
    '**/api/mock/**/user/organization-feedback*',
    async (route) => {
      const method = route.request().method();
      if (method === 'POST') {
        await route.fulfill({
          status: 202,
          contentType: 'application/json',
          body: JSON.stringify({
            message: 'Feedback submitted',
            ticket_id: 'F00001',
          }),
        });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ has_pending_feedback: false, feedbacks: [] }),
      });
    }
  );

  // Mock manager organizations list
  await page.route('**/api/mock/**/manager/organizations*', async (route) => {
    const method = route.request().method();

    if (method === 'GET') {
      const pathname = new URL(route.request().url()).pathname.replace(/\/+$/, '');
      const idMatch = pathname.match(/\/organizations\/([^/]+)$/);
      if (idMatch) {
        const org = mockOrganizations.find((item) => item.id === idMatch[1]);
        await route.fulfill({
          status: org ? 200 : 404,
          contentType: 'application/json',
          body: JSON.stringify(org ?? { error: 'Not found' }),
        });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          items: mockOrganizations,
          next_cursor: null,
        }),
      });
    } else if (method === 'PUT' || method === 'PATCH') {
      const body = route.request().postDataJSON();
      const orgId = resourceIdFromUrl(route.request().url());
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          id: orgId,
          ...body,
          updated_at: new Date().toISOString(),
        }),
      });
    } else {
      await route.continue();
    }
  });

  // Mock manager activities list
  await page.route('**/api/mock/**/manager/activities*', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ items: mockActivities, next_cursor: null }),
    });
  });

  // Mock manager locations list
  await page.route('**/api/mock/**/manager/locations*', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ items: mockLocations, next_cursor: null }),
    });
  });

  // Mock manager pricing list
  await page.route('**/api/mock/**/manager/pricing*', async (route) => {
    const method = route.request().method();
    if (method === 'GET') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ items: mockPricing, next_cursor: null }),
      });
    } else {
      await route.continue();
    }
  });

  // Mock manager schedules list
  await page.route('**/api/mock/**/manager/schedules*', async (route) => {
    const method = route.request().method();
    if (method === 'GET') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ items: mockSchedules, next_cursor: null }),
      });
    } else {
      await route.continue();
    }
  });

  // Mock pricing list
  await page.route('**/api/mock/**/admin/pricing*', async (route) => {
    const method = route.request().method();
    if (method === 'GET') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ items: mockPricing, next_cursor: null }),
      });
    } else if (method === 'POST') {
      const body = route.request().postDataJSON();
      const created = {
        id: 'pricing-new-' + Date.now(),
        ...body,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify(created),
      });
    } else {
      await route.continue();
    }
  });

  await page.route('**/api/mock/**/admin/pricing/*', async (route) => {
    const method = route.request().method();
    const pricingId = route.request().url().split('/').pop()?.split('?')[0];
    if (method === 'DELETE') {
      await route.fulfill({ status: 204 });
    } else if (method === 'PUT') {
      const body = route.request().postDataJSON();
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          id: pricingId,
          ...body,
          updated_at: new Date().toISOString(),
        }),
      });
    } else {
      await route.continue();
    }
  });

  // Mock schedules list
  const createdSchedules: Record<string, unknown>[] = [];
  await page.route('**/api/mock/**/admin/schedules*', async (route) => {
    const method = route.request().method();
    if (method === 'GET') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          items: [...createdSchedules, ...mockSchedules],
          next_cursor: null,
        }),
      });
    } else if (method === 'POST') {
      const body = route.request().postDataJSON();
      const created = {
        id: `schedule-new-${createdSchedules.length + 1}`,
        ...body,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        version: 1,
      };
      createdSchedules.unshift(created);
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify(created),
      });
    } else {
      await route.continue();
    }
  });

  await page.route('**/api/mock/**/admin/schedules/*', async (route) => {
    const method = route.request().method();
    const scheduleId = route.request().url().split('/').pop()?.split('?')[0];
    if (method === 'DELETE') {
      await route.fulfill({ status: 204 });
    } else if (method === 'PUT') {
      const body = route.request().postDataJSON();
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          id: scheduleId,
          ...body,
          updated_at: new Date().toISOString(),
        }),
      });
    } else {
      await route.continue();
    }
  });

  // Mock partner API keys list and create
  await page.route('**/api/mock/**/admin/api-keys*', async (route) => {
    const method = route.request().method();
    if (method === 'GET') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ items: mockApiKeys, next_cursor: null }),
      });
    } else if (method === 'POST') {
      const body = route.request().postDataJSON();
      const created = {
        id: 'api-key-new-' + Date.now(),
        name: body.name,
        key_prefix: 'stk_newkey12',
        scope: body.scope,
        org_id: body.org_id ?? null,
        status: 'active',
        created_by: 'admin-user-id-123',
        created_at: new Date().toISOString(),
        expires_at: body.expires_at ?? null,
        revoked_at: null,
        last_used_at: null,
        api_key: 'stk_newkey12345-plaintext-shown-once',
      };
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify(created),
      });
    } else {
      await route.continue();
    }
  });

  // Mock partner API key revoke
  await page.route('**/api/mock/**/admin/api-keys/*', async (route) => {
    const method = route.request().method();
    const keyId = route.request().url().split('/').pop()?.split('?')[0];
    if (method === 'DELETE') {
      const existing = mockApiKeys.find((key) => key.id === keyId);
      const revoked = {
        ...(existing ?? mockApiKeys[0]),
        id: keyId ?? mockApiKeys[0].id,
        status: 'revoked',
        revoked_at: new Date().toISOString(),
      };
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(revoked),
      });
    } else {
      await route.continue();
    }
  });

  // Mock audit logs list
  await page.route('**/api/mock/**/admin/audit-logs*', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ items: mockAuditLogs, next_cursor: null }),
    });
  });

  await page.route('**/api/mock/**/admin/users/*/groups*', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ message: 'ok' }),
    });
  });

  await page.route('**/api/mock/**/admin/cognito-users/*', async (route) => {
    const method = route.request().method();
    if (method === 'DELETE') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          message: 'deleted',
          transferred_organizations_count: 0,
        }),
      });
      return;
    }
    await route.continue();
  });

  // Mock media upload/delete presign endpoints
  await page.route(
    '**/api/mock/**/admin/organizations/*/media',
    async (route) => {
      const method = route.request().method();
      if (method === 'POST') {
        const body = route.request().postDataJSON();
        const fileName = body.file_name || 'upload.jpg';
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            upload_url: `http://localhost:3000/mock-upload/${Date.now()}`,
            media_url: `https://example.com/${fileName}`,
            object_key: `uploads/${fileName}`,
            expires_in: 300,
          }),
        });
        return;
      }
      if (method === 'DELETE') {
        await route.fulfill({ status: 204 });
        return;
      }
      await route.continue();
    }
  );

  await page.route('**/mock-upload/*', async (route) => {
    await route.fulfill({ status: 200 });
  });

  // Mock imports endpoints
  await page.route('**/api/mock/**/admin/imports/presign*', async (route) => {
    if (route.request().method() !== 'POST') {
      await route.continue();
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        upload_url: `http://localhost:3000/mock-upload/import-${Date.now()}`,
        object_key: `imports/mock-${Date.now()}.json`,
        expires_in: 300,
      }),
    });
  });

  await page.route('**/api/mock/**/admin/imports/export*', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        download_url: 'https://example.com/export.json',
        object_key: 'exports/export.json',
        file_name: 'export.json',
        expires_in: 300,
        warnings: [],
      }),
    });
  });

  let forgottenRemoved = false;
  await page.route('**/api/mock/**/admin/versions**', async (route) => {
    if (options.versionsUnavailable) {
      await route.fulfill({
        status: 404,
        contentType: 'application/json',
        body: JSON.stringify({ message: 'Not Found' }),
      });
      return;
    }
    const url = new URL(route.request().url());
    if (route.request().method() === 'POST') {
      forgottenRemoved = true;
      await route.fulfill({ status: 204, body: '' });
      return;
    }
    if (url.searchParams.get('blocking') === 'true') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          items: forgottenRemoved
            ? []
            : [
                {
                  id: 'ver-removed',
                  entity_type: 'activity',
                  entity_id: 'activity-removed',
                  org_id: 'org-1',
                  version: 1,
                  action: 'created',
                  snapshot: { name: 'Removed Class' },
                  created_at: '2024-01-02T00:00:00Z',
                },
              ],
          next_cursor: null,
        }),
      });
      return;
    }
    const entityType = url.searchParams.get('entity_type') ?? 'organization';
    const entityId = url.searchParams.get('entity_id') ?? 'org-1';
    const locationHistory = entityType === 'location' && entityId === 'loc-1';
    const twoVersions =
      entityId === 'org-1' &&
      (entityType === 'organization' || entityType === 'media');
    const locationItems = [
      {
        id: 'ver-loc-2',
        entity_type: 'location',
        entity_id: 'loc-1',
        org_id: 'org-1',
        version: 2,
        action: 'updated',
        snapshot: {
          org_id: 'org-1',
          area_id: 'area-hk-wanchai-centre',
          name: 'Harbour Hall',
          status: 'temporarily_closed',
          address: '123 Test Street',
          lat: '22.278',
          lng: '114.175',
        },
        changed_fields: ['name'],
        user_id: 'admin-user-id-123',
        created_at: '2024-02-01T00:00:00Z',
      },
      {
        id: 'ver-loc-1',
        entity_type: 'location',
        entity_id: 'loc-1',
        org_id: 'org-1',
        version: 1,
        action: 'created',
        snapshot: {
          org_id: 'org-1',
          area_id: 'area-hk-wanchai-centre',
          address: '123 Test Street',
          lat: '22.278',
          lng: '114.175',
        },
        changed_fields: ['address'],
        import_job_id: 'job-1',
        created_at: '2024-01-01T00:00:00Z',
      },
    ];
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        items: locationHistory
          ? locationItems
          : twoVersions
          ? [
              {
                id: entityType === 'media' ? 'ver-media-2' : 'ver-2',
                entity_type: entityType,
                entity_id: entityId,
                org_id: 'org-1',
                version: 2,
                action: 'updated',
                snapshot:
                  entityType === 'media'
                    ? { media_urls: ['https://example.com/current.jpg'] }
                    : { name: 'Test Organization 1' },
                changed_fields:
                  entityType === 'media' ? ['media_urls'] : ['website'],
                created_at: '2024-02-01T00:00:00Z',
              },
              {
                id: entityType === 'media' ? 'ver-media-1' : 'ver-1',
                entity_type: entityType,
                entity_id: entityId,
                org_id: 'org-1',
                version: 1,
                action: 'created',
                snapshot:
                  entityType === 'media'
                    ? { media_urls: ['https://example.com/original.jpg'] }
                    : { name: 'Organization One Original' },
                changed_fields:
                  entityType === 'media' ? ['media_urls'] : ['name'],
                import_job_id: 'job-1',
                created_at: '2024-01-01T00:00:00Z',
              },
            ]
          : [
              {
                id: 'ver-1',
                entity_type: entityType,
                entity_id: entityId,
                org_id: 'org-1',
                version: 1,
                action: 'created',
                snapshot: { name: 'Test Organization 1' },
                changed_fields: ['name'],
                import_job_id: 'job-1',
                created_at: '2024-01-01T00:00:00Z',
              },
            ],
        next_cursor: null,
      }),
    });
  });

  await page.route('**/api/mock/**/admin/org-review**', async (route) => {
    const url = route.request().url();
    const method = route.request().method();
    if (url.includes('/summary')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          total: 1,
          by_review_status: { pending_review: 1, approved: 0, rejected: 1 },
          by_review_reason: {
            not_relevant: 1,
            duplicate: 0,
            poor_data: 0,
            other: 0,
            none: 0,
          },
          by_source: { lcsd: 1 },
          by_status_source: { importer: 1 },
          by_issue: { no_locations: 1, activity_added_since_rejected: 1 },
          with_blockers: 1,
          ...(new URL(url).searchParams.get('area_id')
            ? {
                readiness: {
                  area_id: new URL(url).searchParams.get('area_id'),
                  listings_by_kind: { class: 8, camp: 2, place: 5, preschool: 0, eat: 0 },
                  classes_and_camps: 10,
                  complete_classes_and_camps: 7,
                  organisers: 6,
                  verified_organisers: 3,
                  complete_share: 0.7,
                  verified_share: 0.5,
                  thresholds: { complete_share: 0.8, verified_share: 0.5 },
                  ready: false,
                },
              }
            : {}),
        }),
      });
      return;
    }
    if (url.includes('/bulk') && method === 'POST') {
      const body = route.request().postDataJSON() as { org_ids?: string[] };
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          results: (body.org_ids ?? ['org-1']).map((orgId) => ({
            org_id: orgId,
            status: 'ok',
            review_status: 'approved',
          })),
        }),
      });
      return;
    }
    if (method === 'GET' && /org-review\/[^/?]+$/.test(url)) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          id: 'org-1',
          name: 'Test Organization 1',
          status: 'operational',
          review_status: 'pending_review',
          source: 'lcsd',
          location_count: 0,
          activity_count: 0,
          pricing_count: 0,
          schedule_count: 0,
          issues: [
            {
              code: 'missing_coordinates',
              severity: 'blocker',
              entity_type: 'location',
              entity_id: 'loc-1',
              message: 'Location is missing a map pin',
            },
            {
              code: 'no_locations',
              severity: 'blocker',
              entity_type: 'organization',
              entity_id: 'org-1',
              message: 'No locations',
            },
            {
              code: 'category_check_pending',
              severity: 'warning',
              entity_type: 'activity',
              entity_id: 'activity-1',
              message: 'Category check is waiting',
            },
          ],
          completeness: 0.5,
          blocker_count: 1,
          warning_count: 0,
          organization: mockOrganizations[0],
          locations: [],
          activities: [],
        }),
      });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        items: [
          {
            id: 'org-1',
            name: 'Test Organization 1',
            status: 'operational',
            review_status: 'pending_review',
            source: 'lcsd',
            import_job_id: 'job-1',
            last_imported_at: '2024-02-01T00:00:00Z',
            touched_by: ['job-1'],
            manager_id: 'manager-user-id-456',
            email: 'contact@org-one.test',
            phone_number: '12345678',
            location_count: 0,
            activity_count: 0,
            pricing_count: 0,
            schedule_count: 0,
            issues: [
              {
                code: 'no_locations',
                severity: 'blocker',
                entity_type: 'organization',
                entity_id: 'org-1',
                message: 'No locations',
              },
            ],
            completeness: 0.5,
            blocker_count: 1,
            warning_count: 0,
            version: 2,
            area_id: null,
            map_locations: [],
          },
          {
            id: 'org-2',
            name: 'Test Organization 2',
            status: 'operational',
            review_status: 'pending_review',
            source: 'manual',
            import_job_id: 'job-older',
            last_imported_at: '2024-01-15T00:00:00Z',
            touched_by: ['job-1'],
            location_count: 1,
            activity_count: 1,
            pricing_count: 1,
            schedule_count: 1,
            issues: [],
            completeness: 1,
            blocker_count: 0,
            warning_count: 0,
            version: 1,
            area_id: 'area-hk-causeway',
            map_locations: [
              {
                id: 'loc-2',
                address: '18 Example Lane',
                area_name: 'Causeway Bay',
                lat: 22.2803,
                lng: 114.1846,
              },
            ],
          },
          {
            id: 'org-quiet',
            name: 'Quiet Hall',
            status: 'operational',
            review_status: 'pending_review',
            source: 'manual',
            import_job_id: null,
            touched_by: [] as string[],
            location_count: 0,
            activity_count: 0,
            pricing_count: 0,
            schedule_count: 0,
            issues: [],
            completeness: 1,
            blocker_count: 0,
            warning_count: 0,
            version: 1,
            area_id: null,
            map_locations: [],
          },
          {
            id: 'org-yoga',
            name: 'Zebra Yoga Studio',
            status: 'operational',
            review_status: 'rejected',
            review_reason: 'not_relevant',
            review_notes: 'Adults only',
            source: 'places',
            import_job_id: null,
            touched_by: [] as string[],
            location_count: 1,
            activity_count: 1,
            pricing_count: 0,
            schedule_count: 0,
            issues: [
              {
                code: 'activity_added_since_rejected',
                severity: 'warning',
                entity_type: 'organization',
                entity_id: 'org-yoga',
                message: 'New activity added after this organization was rejected',
              },
            ],
            completeness: 0.5,
            blocker_count: 0,
            warning_count: 1,
            version: 3,
            area_id: null,
            map_locations: [],
          },
          {
            id: 'org-stanley',
            name: 'Stanley Beach Club',
            status: 'operational',
            review_status: 'pending_review',
            source: 'manual',
            import_job_id: null,
            last_imported_at: null,
            touched_by: [] as string[],
            location_count: 1,
            activity_count: 0,
            pricing_count: 0,
            schedule_count: 0,
            issues: [],
            completeness: 1,
            blocker_count: 0,
            warning_count: 0,
            version: 1,
            area_id: MOCK_STANLEY_AREA_ID,
            map_locations: [
              {
                id: 'loc-stanley',
                address: '1 Beach Road',
                area_name: 'Stanley',
                lat: 22.2188,
                lng: 114.2114,
              },
            ],
          },
        ]
          .filter((item) => {
            const params = new URL(url).searchParams;
            const query = params.get('q')?.toLowerCase() ?? '';
            const areaId = params.get('area_id') ?? '';
            const jobId = params.get('import_job_id') ?? '';
            const source = params.get('source') ?? '';
            const reviewStatus = params.get('review_status') ?? '';
            const reviewReason = params.get('review_reason') ?? '';
            const issue = params.get('issue') ?? '';
            const touched = 'touched_by' in item ? item.touched_by : undefined;
            const nameMatches =
              query.length === 0 || item.name.toLowerCase().includes(query);
            const areaMatches = areaId.length === 0 || item.area_id === areaId;
            const jobMatches =
              jobId.length === 0 ||
              item.import_job_id === jobId ||
              (Array.isArray(touched) && touched.includes(jobId));
            const sourceMatches =
              source.length === 0 ||
              item.source === source ||
              (source === 'manual' &&
                (item.source == null || item.source === ''));
            const reviewMatches =
              reviewStatus.length === 0 || item.review_status === reviewStatus;
            const itemReason =
              'review_reason' in item ? item.review_reason : undefined;
            const reasonMatches =
              reviewReason.length === 0 ||
              (reviewReason === 'none'
                ? itemReason == null
                : itemReason === reviewReason);
            const issueMatches =
              issue.length === 0 ||
              item.issues.some((entry) => entry.code === issue);
            return (
              nameMatches &&
              areaMatches &&
              jobMatches &&
              sourceMatches &&
              reviewMatches &&
              reasonMatches &&
              issueMatches
            );
          })
          .map((item) => {
            const include = new URL(url).searchParams.get('include') ?? '';
            const {
              map_locations: pins,
              area_id: _area,
              touched_by: _touched,
              ...rest
            } = item;
            if (!include.includes('locations')) {
              return rest;
            }
            return { ...rest, map_locations: pins };
          }),
        next_cursor: null,
      }),
    });
  });

  await page.route('**/api/mock/**/admin/import-settings', async (route) => {
    if (route.request().method() === 'PUT') {
      const body = route.request().postDataJSON() as Record<string, unknown>;
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          ...body,
          updated_at: '2026-10-14T00:01:00+00:00',
        }),
      });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        skip_deleted_organizations: true,
        name_cleanup: 'apply',
        unknown_categories: 'capture',
        duplicates: 'off',
        locations: 'off',
        categories: 'off',
        existing_rows: 'merge',
        approved_organizations: 'propose',
        updated_at: '2026-10-14T00:00:00+00:00',
      }),
    });
  });

  await page.route('**/api/mock/**/admin/imports/*', async (route) => {
    const url = new URL(route.request().url());
    const jobId = url.pathname.split('/').pop() ?? '';
    if (jobId === 'presign' || jobId === 'export') {
      await route.fallback();
      return;
    }
    if (jobId === 'settings') {
      await route.fallback();
      return;
    }
    if (route.request().method() !== 'GET') {
      await route.fallback();
      return;
    }
    const jobs: Record<string, object> = {
      'job-1': {
        id: 'job-1',
        object_key: 'admin/imports/catalog.json',
        download_url: 'https://imports.example/admin/imports/catalog.json',
        dry_run: false,
        status: 'completed',
        summary: {
          organizations: { created: 1, updated: 0, failed: 0, skipped: 0 },
          locations: { created: 1, updated: 0, failed: 0, skipped: 0 },
          activities: { created: 1, updated: 0, failed: 0, skipped: 0 },
          pricing: { created: 1, updated: 0, failed: 0, skipped: 0 },
          schedules: { created: 1, updated: 0, failed: 0, skipped: 0 },
          warnings: 0,
          errors: 0,
          captured_categories: 1,
          captured_category_ids: ['sug-1'],
        },
        results: [
          {
            type: 'organizations',
            key: 'Harbor Arts',
            status: 'created',
            id: 'org-1',
            path: 'organizations[0]',
            warnings: [],
            errors: [],
          },
          {
            type: 'locations',
            key: 'Harbor Arts / Main studio',
            status: 'created',
            id: 'loc-1',
            path: 'organizations[0].locations[0]',
            warnings: [],
            errors: [],
          },
          {
            type: 'activities',
            key: 'Harbor Arts / Clay club',
            status: 'created',
            id: 'activity-1',
            path: 'organizations[0].activities[0]',
            warnings: [],
            errors: [],
          },
          {
            type: 'pricing',
            key: 'Clay club / Main studio / per_class',
            status: 'created',
            id: 'pricing-1',
            path: 'organizations[0].activities[0].pricing[0]',
            warnings: [],
            errors: [],
          },
          {
            type: 'schedules',
            key: 'Clay club / Main studio',
            status: 'created',
            id: 'schedule-1',
            path: 'organizations[0].activities[0].schedules[0]',
            warnings: [],
            errors: [],
          },
        ],
        file_warnings: [],
        created_at: '2024-02-01T00:00:00Z',
        updated_at: '2024-02-01T01:00:00Z',
      },
      'job-skip': {
        id: 'job-skip',
        object_key: 'admin/imports/skip.json',
        dry_run: false,
        allow_updates: false,
        status: 'completed',
        summary: {
          organizations: { created: 0, updated: 0, failed: 1, skipped: 2 },
          locations: { created: 0, updated: 0, failed: 0, skipped: 0 },
          activities: { created: 0, updated: 0, failed: 0, skipped: 0 },
          pricing: { created: 0, updated: 0, failed: 0, skipped: 0 },
          schedules: { created: 0, updated: 0, failed: 0, skipped: 0 },
          warnings: 1,
          errors: 1,
        },
        results: [
          {
            type: 'organizations',
            key: 'Missing Org',
            status: 'failed',
            path: 'organizations[0]',
            warnings: [
              'organizations[0]: ignored flat location fields area_name, address because locations[] is present',
            ],
            errors: [{ message: 'name is required' }],
          },
        ],
        file_warnings: [],
      },
    };
    const fallback = {
      id: jobId,
      object_key: 'admin/imports/dry-run.json',
      dry_run: true,
      status: 'completed',
      summary: {
        organizations: { created: 0, updated: 0, failed: 0, skipped: 0 },
        locations: { created: 0, updated: 0, failed: 0, skipped: 0 },
        activities: { created: 0, updated: 0, failed: 0, skipped: 0 },
        pricing: { created: 0, updated: 0, failed: 0, skipped: 0 },
        schedules: { created: 0, updated: 0, failed: 0, skipped: 0 },
        warnings: 0,
        errors: 0,
      },
      results: [],
      file_warnings: [],
    };
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(jobs[jobId] ?? fallback),
    });
  });

  await page.route(/\/api\/mock\/.*\/admin\/imports(?:\?.*)?$/, async (route) => {
    if (route.request().method() === 'GET') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          items: [
            {
              id: 'job-1',
              object_key: 'admin/imports/catalog.json',
              download_url: 'https://imports.example/admin/imports/catalog.json',
              dry_run: false,
              source: 'ui',
              status: 'completed',
              summary: {
                organizations: { created: 1, updated: 0, failed: 0, skipped: 0 },
                captured_categories: 1,
                captured_category_ids: ['sug-1'],
              },
              file_warnings: [],
              result_count: 5,
              created_at: '2024-02-01T00:00:00Z',
              updated_at: '2024-02-01T01:00:00Z',
            },
            {
              id: 'job-skip',
              object_key: 'admin/imports/skip.json',
              download_url: 'https://imports.example/admin/imports/skip.json',
              dry_run: false,
              allow_updates: false,
              source: 'board',
              status: 'completed',
              summary: {
                organizations: { created: 0, updated: 0, failed: 1, skipped: 2 },
                allow_updates: false,
              },
              file_warnings: [],
              result_count: 1,
              created_at: '2024-01-15T00:00:00Z',
            },
            {
              id: 'job-old',
              object_key: 'admin/imports/expired.json',
              dry_run: true,
              status: 'completed',
              summary: {
                organizations: { created: 0, updated: 0, failed: 0, skipped: 0 },
              },
              file_warnings: [],
              result_count: 0,
              created_at: '2024-01-01T00:00:00Z',
            },
            {
              id: 'job-dry',
              object_key: 'admin/imports/dry-run.json',
              download_url: 'https://imports.example/admin/imports/dry-run.json',
              dry_run: true,
              source: 'ui',
              status: 'completed',
              summary: {
                organizations: { created: 0, updated: 0, failed: 0, skipped: 0 },
              },
              file_warnings: [],
              result_count: 0,
              created_at: '2024-01-01T00:00:00Z',
            },
            {
              id: 'job-failed',
              object_key: 'admin/imports/failed.json',
              download_url: 'https://imports.example/admin/imports/failed.json',
              dry_run: false,
              source: 'ui',
              status: 'failed',
              summary: {
                organizations: { created: 0, updated: 0, failed: 0, skipped: 0 },
              },
              file_warnings: [],
              result_count: 0,
              created_at: '2024-01-20T00:00:00Z',
            },
          ],
          next_cursor: null,
        }),
      });
      return;
    }
    if (route.request().method() !== 'POST') {
      await route.continue();
      return;
    }
    const posted = route.request().postDataJSON() as {
      object_key?: string;
    };
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        summary: {
          organizations: { created: 1, updated: 0, proposed: 1, failed: 0, skipped: 0 },
          locations: { created: 1, updated: 0, failed: 0, skipped: 0 },
          activities: { created: 1, updated: 0, failed: 0, skipped: 0 },
          pricing: { created: 1, updated: 0, failed: 0, skipped: 0 },
          schedules: { created: 1, updated: 0, failed: 0, skipped: 0 },
          warnings: 1,
          errors: 0,
        },
        results: [
          {
            type: 'organizations',
            key: 'Harbor Arts',
            status: 'proposed',
            warnings: ['Proposed: description'],
            errors: [],
          },
        ],
        file_warnings: [],
      }),
    });
  });

  let duplicateGroups = [
    {
      id: 'org-1,org-2',
      score: 0.95,
      signals: ['name'],
      suggested_survivor_id: 'org-1',
      organizations: [
        {
          id: 'org-1',
          name: 'Harbour Club',
          review_status: 'approved',
          status: 'operational',
          location_count: 1,
          activity_count: 0,
        },
        {
          id: 'org-2',
          name: 'Harbour Club Limited',
          review_status: 'pending_review',
          status: 'operational',
          location_count: 0,
          activity_count: 0,
        },
      ],
    },
  ];
  await page.route('**/api/mock/**/admin/org-duplicates**', async (route) => {
    const url = route.request().url();
    const method = route.request().method();
    if (method === 'GET' && url.includes('/org-duplicates/search')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          items: [
            {
              id: 'org-2',
              name: 'Harbour Club Limited',
              review_status: 'pending_review',
              status: 'operational',
            },
          ],
        }),
      });
      return;
    }
    if (method === 'GET') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          items: duplicateGroups,
          next_cursor: null,
          truncated: false,
        }),
      });
      return;
    }
    if (method === 'POST' && url.includes('/org-duplicates/merge')) {
      const contentType = route.request().headers()['content-type'] ?? '';
      if (!contentType.includes('application/json')) {
        await route.fulfill({
          status: 400,
          contentType: 'application/json',
          body: JSON.stringify({
            error: 'Content-Type must be application/json',
          }),
        });
        return;
      }
      const body = route.request().postDataJSON() as { dry_run?: boolean };
      if (!body.dry_run) {
        duplicateGroups = [];
      }
      await route.fulfill({
        status: body.dry_run ? 200 : 201,
        contentType: 'application/json',
        body: JSON.stringify({
          survivor_id: 'org-1',
          source_ids: ['org-2'],
          suggested_survivor_id: 'org-1',
          fields: [
            {
              field: 'email',
              label: 'Email',
              survivor_value: null,
              source_values: [
                {
                  id: 'org-2',
                  name: 'Harbour Club Limited',
                  value: 'desk@example.com',
                },
              ],
              result: 'desk@example.com',
              conflict: false,
            },
          ],
          moved: { locations: 1, activities: 0 },
          warnings: [],
          dry_run: Boolean(body.dry_run),
          merged: !body.dry_run,
        }),
      });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ dismissed_pairs: 1 }),
    });
  });

  let deletedOrganizations = [
    {
      id: 'del-1',
      name: 'Harbour Club',
      names: ['Harbour Club', 'Old Harbour'],
      place_id: 'ChIJdeleted-club',
      source: 'lcsd',
      source_id: 'catalog-harbour',
      deleted_by: 'admin-sub',
      deleted_at: '2026-01-01T00:00:00Z',
    },
  ];
  await page.route('**/api/mock/**/admin/deleted-organizations**', async (route) => {
    const url = route.request().url();
    const method = route.request().method();
    if (method === 'DELETE') {
      const id = url.split('/').pop()?.split('?')[0];
      deletedOrganizations = deletedOrganizations.filter((item) => item.id !== id);
      await route.fulfill({ status: 204, body: '' });
      return;
    }
    const needle = new URL(url).searchParams.get('q')?.toLowerCase() ?? '';
    const items = deletedOrganizations.filter(
      (item) => !needle || item.names.some((name) => name.toLowerCase().includes(needle))
    );
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ items, next_cursor: null }),
    });
  });

  let nameFixes: {
    id: string;
    entity_type: 'organization';
    entity_id: string;
    current_value: string;
    proposed_value: string;
    rules: string[];
    status: string;
  }[] = [];
  let nameFixSettings = {
    enabled_rules: ['title_case'],
    available_rules: ['title_case'],
    exception_words: ['YMCA'],
    bracket_suffixes: ['lcsd'],
  };
  await page.route('**/api/mock/**/admin/name-fixes**', async (route) => {
    const url = route.request().url();
    const method = route.request().method();
    if (url.includes('/name-fixes/summary')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          by_status: { pending: nameFixes.length },
          pending_by_entity: { organization: nameFixes.length },
        }),
      });
      return;
    }
    if (url.includes('/name-fixes/settings')) {
      if (method === 'PUT') {
        const body = route.request().postDataJSON() as {
          enabled_rules?: string[];
          exception_words?: string[];
          bracket_suffixes?: string[];
        };
        nameFixSettings = {
          ...nameFixSettings,
          enabled_rules: body.enabled_rules ?? nameFixSettings.enabled_rules,
          exception_words: body.exception_words ?? nameFixSettings.exception_words,
          bracket_suffixes:
            body.bracket_suffixes ?? nameFixSettings.bracket_suffixes,
        };
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(nameFixSettings),
      });
      return;
    }
    if (method === 'POST' && url.includes('/name-fixes/bulk')) {
      const body = (route.request().postDataJSON() || {}) as {
        dry_run?: boolean;
        ids?: string[];
      };
      if (!body.dry_run) {
        if (body.ids?.length) {
          nameFixes = nameFixes.filter((item) => !body.ids?.includes(item.id));
        } else {
          nameFixes = [];
        }
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          dry_run: Boolean(body.dry_run),
          matched: 1,
          decided: body.dry_run ? 0 : 1,
          failed: 0,
          failures: [],
        }),
      });
      return;
    }
    if (method === 'POST' && url.includes('/name-fixes/scan')) {
      const body = (route.request().postDataJSON() || {}) as {
        review_scope?: 'pending_review' | 'all';
      };
      nameFixes = [
        {
          id: 'fix-1',
          entity_type: 'organization',
          entity_id: 'org-1',
          current_value: 'HARBOUR CLUB',
          proposed_value: 'Harbour Club',
          rules: ['title_case'],
          status: 'pending',
        },
      ];
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          scan_run_id: 'scan-1',
          created: body.review_scope === 'all' ? 0 : 1,
          updated: body.review_scope === 'all' ? 1 : 0,
          skipped: 0,
          cleared: body.review_scope === 'all' ? 1 : 0,
          truncated: false,
        }),
      });
      return;
    }
    if (method === 'POST' && url.includes('/name-fixes/fix-1')) {
      nameFixes = [];
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          id: 'fix-1',
          entity_type: 'organization',
          entity_id: 'org-1',
          current_value: 'HARBOUR CLUB',
          proposed_value: 'Harbour Club',
          rules: ['title_case'],
          status: 'applied',
        }),
      });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        items: nameFixes,
        next_cursor: nameFixes.length ? 'page-2' : null,
      }),
    });
  });

  let locationFixes: {
    id: string;
    entity_type: 'activity';
    entity_id: string;
    entity_name: string;
    org_id: string;
    org_name: string;
    kind: 'link_existing' | 'unresolved';
    target_location_id: string | null;
    proposed_location: {
      candidates: { location_id: string; address: string }[];
    } | null;
    source: string;
    confidence: number;
    rationale: string;
    status: string;
    current_label: string;
    proposed_label: string;
  }[] = [];
  await page.route('**/api/mock/**/admin/location-fixes**', async (route) => {
    const url = route.request().url();
    const method = route.request().method();
    if (url.includes('/location-fixes/summary')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          by_status: { pending: locationFixes.length },
          pending_by_kind: { link_existing: locationFixes.length },
          month_cost_usd: 0,
          monthly_cost_limit_usd: 50,
          active_run: null,
        }),
      });
      return;
    }
    if (url.includes('/location-fixes/settings')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ monthly_cost_limit_usd: 50 }),
      });
      return;
    }
    if (method === 'POST' && url.includes('/location-fixes/bulk')) {
      const body = (route.request().postDataJSON() || {}) as {
        dry_run?: boolean;
        ids?: string[];
      };
      if (!body.dry_run) {
        if (body.ids?.length) {
          locationFixes = locationFixes.filter((item) => !body.ids?.includes(item.id));
        } else {
          locationFixes = [];
        }
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          dry_run: Boolean(body.dry_run),
          matched: 1,
          decided: body.dry_run ? 0 : 1,
          failed: 0,
          failures: [],
        }),
      });
      return;
    }
    if (method === 'POST' && url.includes('/location-fixes/scan')) {
      locationFixes = [
        {
          id: 'loc-fix-1',
          entity_type: 'activity',
          entity_id: 'act-1',
          entity_name: 'Swim Class',
          org_id: 'org-1',
          org_name: 'Harbour Club',
          kind: 'link_existing',
          target_location_id: 'loc-1',
          proposed_location: null,
          source: 'rule:name_area',
          confidence: 0.9,
          rationale: 'Name matches the district',
          status: 'pending',
          current_label: '0 of 2 venues',
          proposed_label: '10 Sham Street',
        },
        {
          id: 'loc-fix-2',
          entity_type: 'activity',
          entity_id: 'act-2',
          entity_name: 'Art Class',
          org_id: 'org-1',
          org_name: 'Harbour Club',
          kind: 'unresolved',
          target_location_id: null,
          proposed_location: {
            candidates: [
              { location_id: 'loc-1', address: '8 Harbour Road' },
              { location_id: 'loc-2', address: '9 Pier Street' },
            ],
          },
          source: 'model',
          confidence: 0.4,
          rationale: 'Model named more than one venue',
          status: 'pending',
          current_label: '0 of 2 venues',
          proposed_label: 'Needs a location',
        },
      ];
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          scan_run_id: 'scan-1',
          created: 1,
          updated: 0,
          skipped: 0,
          cleared: 0,
          auto_applied: 0,
          queued_for_model: 0,
          truncated: false,
          status: 'done',
        }),
      });
      return;
    }
    if (
      method === 'POST' &&
      /\/location-fixes\/[^/]+$/.test(url.split('?')[0])
    ) {
      const id = url.split('?')[0].split('/').pop();
      const body = (route.request().postDataJSON() || {}) as {
        target_location_id?: string;
      };
      if (id === 'loc-fix-2' && body.target_location_id !== 'loc-1') {
        await route.fulfill({
          status: 400,
          contentType: 'application/json',
          body: JSON.stringify({ error: 'Location is not a candidate' }),
        });
        return;
      }
      locationFixes = locationFixes.filter((item) => item.id !== id);
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          id,
          status: 'applied',
        }),
      });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        items: locationFixes,
        next_cursor: locationFixes.length ? 'page-2' : null,
      }),
    });
  });

  let translationFixes: {
    id: string;
    entity_type: 'organization';
    entity_id: string;
    entity_name: string;
    org_id: string;
    field: 'name';
    source_text: Record<string, string>;
    proposed_text: Record<string, string>;
    missing_languages: string[];
    source: string;
    rationale: string;
    status: string;
    current_label: string;
    proposed_label: string;
    missing_label: string;
  }[] = [];
  await page.route('**/api/mock/**/admin/translation-fixes**', async (route) => {
    const url = route.request().url();
    const method = route.request().method();
    if (url.includes('/translation-fixes/summary')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          by_status: { pending: translationFixes.length },
          month_cost_usd: 0,
          monthly_cost_limit_usd: 50,
          active_run: null,
        }),
      });
      return;
    }
    if (url.includes('/translation-fixes/settings')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ monthly_cost_limit_usd: 50 }),
      });
      return;
    }
    if (method === 'POST' && url.includes('/translation-fixes/scan')) {
      translationFixes = [
        {
          id: 'tr-1',
          entity_type: 'organization',
          entity_id: 'org-1',
          entity_name: 'Harbour Club',
          org_id: 'org-1',
          field: 'name',
          source_text: { en: 'Harbour Club' },
          proposed_text: { zh: '海港会', 'zh-HK': '海港會' },
          missing_languages: ['zh', 'zh-HK'],
          source: 'model',
          rationale: 'From the English name',
          status: 'pending',
          current_label: 'English: Harbour Club',
          proposed_label: 'Chinese: 海港会 · Hong Kong: 海港會',
          missing_label: 'Chinese, Hong Kong',
        },
      ];
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          scan_run_id: 'tr-run-1',
          created: 0,
          updated: 0,
          skipped: 0,
          cleared: 0,
          queued_for_model: 1,
          total_entities: 1,
          truncated: false,
          status: 'queued',
        }),
      });
      return;
    }
    if (method === 'POST' && /\/translation-fixes\/[^/]+$/.test(url.split('?')[0])) {
      const id = url.split('?')[0].split('/').pop();
      translationFixes = translationFixes.filter((item) => item.id !== id);
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ id, status: 'applied' }),
      });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        items: translationFixes,
        next_cursor: null,
      }),
    });
  });

  await page.route('**/api/mock/**/admin/data-quality/**', async (route) => {
    const url = new URL(route.request().url());
    const method = route.request().method();
    const path = url.pathname;
    if (method === 'POST' && path.endsWith('/data-quality/runs')) {
      const body = (route.request().postDataJSON() || {}) as {
        checks?: string[];
        scope?: Record<string, unknown>;
      };
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          id: 'run-created',
          trigger: 'manual',
          scope: body.scope ?? {},
          checks: (body.checks ?? []).map((name) => ({
            name,
            status: 'queued',
          })),
          status: 'queued',
          attempt: 1,
          attempts: 1,
          created_at: '2024-02-02T00:00:00Z',
        }),
      });
      return;
    }
    if (method === 'GET' && path.endsWith('/data-quality/runs')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          items: [
            {
              id: 'run-enrich-1',
              trigger: 'enrichment',
              scope: {},
              checks: [{ name: 'duplicates', status: 'queued' }],
              status: 'queued',
              attempt: 1,
              attempts: 0,
              created_at: '2024-02-02T00:00:00Z',
            },
          ],
        }),
      });
      return;
    }
    if (method === 'GET' && /\/data-quality\/runs\/[^/]+$/.test(path)) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          id: path.split('/').pop(),
          trigger: 'manual',
          scope: {},
          checks: [],
          status: 'done',
          attempt: 1,
          attempts: 1,
          created_at: '2024-02-02T00:00:00Z',
        }),
      });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ items: [] }),
    });
  });
}

/**
 * Extended test with auth fixtures
 */
export const test = base.extend<{
  authenticatedPage: Page;
  adminPage: Page;
  managerPage: Page;
  unauthenticatedPage: Page;
  versionsUnavailable: boolean;
}>({
  versionsUnavailable: [false, { option: true }],
  // Authenticated page with admin user
  authenticatedPage: async ({ page }, use) => {
    await setupAuth(page, mockAdminUser);
    await setupApiMocks(page);
    await use(page);
  },

  // Admin page specifically
  adminPage: async ({ page, versionsUnavailable }, use) => {
    await setupAuth(page, mockAdminUser);
    await setupApiMocks(page, { versionsUnavailable });
    await use(page);
  },

  // Manager page (non-admin manager)
  managerPage: async ({ page }, use) => {
    await setupAuth(page, mockManagerUser);
    await setupApiMocks(page);
    await use(page);
  },

  // Unauthenticated page
  unauthenticatedPage: async ({ page }, use) => {
    await setupAuth(page, null);
    await use(page);
  },
});

export { expect } from '@playwright/test';
