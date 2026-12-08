import { expect, test, type Page, type Route } from '@playwright/test';

import en from '../src/content/en.json';
import zh from '../src/content/zh-HK.json';

const ACTIVITY_NAME = 'Example painting class';
const ORGANISATION = 'Example Studio';

const CONTACT = {
  website: 'https://studio.example/book?class=1',
  email: 'hello@studio.example',
  phone_country_code: 'HK',
  phone_number: '91234567',
  whatsapp: '91234567',
  facebook: null,
  instagram: 'studio_example',
  tiktok: null,
  twitter: null,
  xiaohongshu: null,
  wechat: 'studio-wechat',
};

interface FixtureItem {
  activity: {
    id: string;
    name: string;
    kind?: string | null;
    name_translations?: Record<string, string>;
    description?: string | null;
    description_translations?: Record<string, string>;
  };
  organization: {
    name: string;
    status?: string | null;
    name_translations?: Record<string, string>;
    description?: string | null;
    description_translations?: Record<string, string>;
    logo_media_url?: string | null;
    media_urls?: string[];
    contact?: typeof CONTACT;
  };
  location?: { status?: string | null };
  schedule?: { ends_on?: string | null } | null;
}

interface Fixture {
  items: FixtureItem[];
}

function fictionalise(fixture: Fixture, activityId: string): Fixture {
  for (const item of fixture.items) {
    if (item.activity.id !== activityId) {
      continue;
    }
    item.activity.name = ACTIVITY_NAME;
    item.activity.name_translations = {};
    item.activity.description = 'A fictional class for checking outbound links.';
    item.activity.description_translations = {};
    item.organization.name = ORGANISATION;
    item.organization.name_translations = {};
    item.organization.description = '';
    item.organization.description_translations = {};
    item.organization.logo_media_url = null;
    item.organization.media_urls = [];
    item.organization.contact = CONTACT;
  }
  return fixture;
}

function openActivityId(fixture: Fixture): string {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Hong_Kong' }).format(new Date());
  const item = fixture.items.find((entry) => {
    const status = entry.organization.status;
    if (status === 'closed_permanently' || status === 'hidden') {
      return false;
    }
    if (entry.location?.status === 'permanently_closed' || entry.activity.kind === 'eat') {
      return false;
    }
    const ends = entry.schedule?.ends_on;
    return !ends || ends >= today;
  });
  if (!item) {
    throw new Error('fixture has no open activity');
  }
  return item.activity.id;
}

async function loadFixture(page: Page): Promise<Fixture> {
  const response = await page.request.get('/fixtures/activity_search_staging.json');
  return (await response.json()) as Fixture;
}

async function serveFictionalOrganiser(page: Page, activityId: string): Promise<void> {
  await page.route('**/fixtures/activity_search_staging.json', async (route: Route) => {
    const fixture = (await (await route.fetch()).json()) as Fixture;
    await route.fulfill({ json: fictionalise(fixture, activityId) });
  });
}

test('organiser channels carry a referral and the site channels do not', async ({ page }) => {
  const activityId = openActivityId(await loadFixture(page));
  await serveFictionalOrganiser(page, activityId);

  await page.goto(`/en/activity/?id=${encodeURIComponent(activityId)}`);
  const organiser = page.locator('#organiser');
  await expect(organiser.getByRole('heading', { level: 2, name: 'Organiser' })).toBeVisible({
    timeout: 30_000,
  });
  await expect(organiser.getByText(ORGANISATION)).toBeVisible();

  const website = organiser.getByRole('link', { name: /Website/ });
  await expect(website).toHaveAttribute(
    'href',
    'https://studio.example/book?class=1&utm_source=siutindei&utm_medium=referral',
  );
  await expect(website).toHaveAttribute('rel', 'noopener nofollow');
  await expect(website).toHaveAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
  await expect(website).toHaveAttribute('target', '_blank');

  const instagram = organiser.getByRole('link', { name: /studio_example/ });
  await expect(instagram).toHaveAttribute('href', 'https://www.instagram.com/studio_example');
  await expect(instagram).toHaveAttribute('rel', 'noopener nofollow');
  await expect(instagram).toHaveAttribute('referrerpolicy', 'strict-origin-when-cross-origin');

  const whatsapp = organiser.getByRole('link', { name: /^WhatsApp/ });
  const whatsappHref = await whatsapp.getAttribute('href');
  expect(new URL(whatsappHref ?? '').searchParams.get('text')).toBe(
    en.activityDetail.whatsappReferral,
  );
  expect(whatsappHref).not.toContain('utm_source');

  const email = organiser.getByRole('link', { name: /^Email/ });
  expect(new URL((await email.getAttribute('href')) ?? '').searchParams.get('subject')).toBe(
    en.activityDetail.emailReferralSubject,
  );
  await expect(email).not.toHaveAttribute('target');

  const phone = organiser.getByRole('link', { name: /^Phone/ });
  await expect(phone).toHaveAttribute('href', 'tel:+85291234567');
  await expect(phone).not.toHaveAttribute('target');

  await expect(organiser.locator('a', { hasText: 'studio-wechat' })).toHaveCount(0);

  const footerWhatsapp = page.locator('footer').getByRole('link', { name: /^WhatsApp/ });
  const footerHref = await footerWhatsapp.getAttribute('href');
  const footerUrl = new URL(footerHref ?? '');
  expect(footerUrl.searchParams.has('text')).toBe(false);
  await expect(footerWhatsapp).toHaveAttribute('rel', 'noreferrer noopener');

  const enquiry = page.getByRole('link', { name: 'Ask on WhatsApp' }).first();
  const enquiryUrl = new URL((await enquiry.getAttribute('href')) ?? '');
  expect(enquiryUrl.hostname).toBe(footerUrl.hostname);
  expect(enquiryUrl.pathname).toBe(footerUrl.pathname);
  expect(enquiryUrl.searchParams.get('text') ?? '').not.toContain('siutindei.com');
});

test('a Hong Kong page names the site in the organiser WhatsApp and email', async ({ page }) => {
  const activityId = openActivityId(await loadFixture(page));
  await serveFictionalOrganiser(page, activityId);

  await page.goto(`/zh-HK/activity/?id=${encodeURIComponent(activityId)}`);
  const organiser = page.locator('#organiser');
  await expect(organiser.getByRole('heading', { level: 2, name: '主辦機構' })).toBeVisible({
    timeout: 30_000,
  });

  const whatsapp = organiser.getByRole('link', { name: /^WhatsApp/ });
  expect(new URL((await whatsapp.getAttribute('href')) ?? '').searchParams.get('text')).toBe(
    zh.activityDetail.whatsappReferral,
  );
  const email = organiser.getByRole('link', { name: /^電郵/ });
  expect(new URL((await email.getAttribute('href')) ?? '').searchParams.get('subject')).toBe(
    zh.activityDetail.emailReferralSubject,
  );
  await expect(organiser.getByRole('link', { name: /網站/ })).toHaveAttribute(
    'href',
    'https://studio.example/book?class=1&utm_source=siutindei&utm_medium=referral',
  );
});
