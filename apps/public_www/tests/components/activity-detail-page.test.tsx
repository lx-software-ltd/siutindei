import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ActivityDetailPage } from '@/components/pages/activity-detail-page';
import { SearchProvider } from '@/components/shared/search/search-context';
import { getContent } from '@/content';
import { rememberSearchHref } from '@/lib/activities/recent-storage';
import {
  fetchActivityListingById,
  fetchActivitySearch,
} from '@/lib/activities/search-client';
import type { ActivityListing, OrganizationContact } from '@/lib/activities/types';
import { ANALYTICS_CONSENT_STORAGE_KEY } from '@/lib/analytics/consent';
import { formatTemplate } from '@/lib/format-template';
import * as siteConfig from '@/lib/site-config';

import { withChromeCopy } from '../helpers/chrome-copy';
import { buildListing, buildLocation, buildSchedule } from '../helpers/listing-fixture';

vi.mock('@/lib/activities/search-client', () => ({
  fetchActivityListingById: vi.fn(),
  fetchActivitySearch: vi.fn(),
}));

const copy = getContent('en').activityDetail;

const CONTACT: OrganizationContact = {
  website: 'https://studio.example.com',
  email: 'hello@studio.example.com',
  phoneCountryCode: 'HK',
  phoneNumber: '28131872',
  whatsapp: null,
  facebook: null,
  instagram: 'examplestudio',
  tiktok: null,
  twitter: null,
  xiaohongshu: null,
  wechat: 'beach-chat',
};

function fullListing(): ActivityListing {
  return buildListing({
    activity: { ageMin: 3, ageMax: 6, description: 'Paint together.\n\nBring an apron.' },
    organization: {
      parentVerified: true,
      contact: CONTACT,
      rating: { count: 4, averageStars: 4.5 },
      reviews: [],
    },
  });
}

function renderPage(): ReturnType<typeof render> {
  const page: ReactElement = (
    <SearchProvider>
      <ActivityDetailPage locale="en" activityId="act-1" copy={copy} />
    </SearchProvider>
  );
  return render(withChromeCopy(page));
}

describe('ActivityDetailPage', () => {
  const originalWhatsapp = process.env.NEXT_PUBLIC_WHATSAPP_URL;

  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    window.dataLayer = [];
    process.env.NEXT_PUBLIC_WHATSAPP_URL = 'https://wa.me/85200000000';
    vi.mocked(fetchActivityListingById).mockResolvedValue(buildListing());
    vi.mocked(fetchActivitySearch).mockResolvedValue({ items: [], nextCursor: null });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
    window.sessionStorage.clear();
    delete window.dataLayer;
    if (originalWhatsapp === undefined) {
      delete process.env.NEXT_PUBLIC_WHATSAPP_URL;
    } else {
      process.env.NEXT_PUBLIC_WHATSAPP_URL = originalWhatsapp;
    }
  });

  it('pushes view_item when the listing loads after consent', async () => {
    window.localStorage.setItem(ANALYTICS_CONSENT_STORAGE_KEY, 'granted');
    renderPage();

    await screen.findByRole('heading', { level: 1, name: 'Kowloon art' });

    await waitFor(() => {
      expect(window.dataLayer).toContainEqual(
        expect.objectContaining({
          event: 'view_item',
          item_id: 'act-1',
          item_name: 'Kowloon art',
          item_brand: 'Studio',
          price: 180,
          currency: 'HKD',
        }),
      );
    });
  });

  it('pushes generate_lead with item fields on the WhatsApp CTA', async () => {
    window.localStorage.setItem(ANALYTICS_CONSENT_STORAGE_KEY, 'granted');
    renderPage();

    await screen.findByRole('heading', { level: 1, name: 'Kowloon art' });
    const [cta] = screen.getAllByRole('link', { name: copy.whatsappCtaLabel });
    fireEvent.click(cta);

    expect(window.dataLayer).toContainEqual(
      expect.objectContaining({
        event: 'generate_lead',
        lead_type: 'whatsapp_activity',
        item_id: 'act-1',
        item_name: 'Kowloon art',
        item_brand: 'Studio',
        price: 180,
        currency: 'HKD',
      }),
    );
  });

  it('shows a tracked share primary CTA when WhatsApp enquiry is unavailable', async () => {
    const config = siteConfig.getSiteConfig();
    vi.spyOn(siteConfig, 'getSiteConfig').mockReturnValue({
      ...config,
      contact: { ...config.contact, whatsappUrl: '' },
    });
    window.localStorage.setItem(ANALYTICS_CONSENT_STORAGE_KEY, 'granted');
    renderPage();

    await screen.findByRole('heading', { level: 1, name: 'Kowloon art' });
    const share = screen
      .getAllByRole('button', { name: copy.shareLabel })
      .find((button) => button.classList.contains('bg-accent-500'));
    expect(share).toBeDefined();
    fireEvent.click(share as HTMLButtonElement);

    expect(window.dataLayer).toContainEqual(
      expect.objectContaining({
        event: 'generate_lead',
        lead_type: 'share_activity',
        item_id: 'act-1',
        item_name: 'Kowloon art',
      }),
    );
  });

  it('does not push view_item without consent', async () => {
    renderPage();

    await screen.findByRole('heading', { level: 1, name: 'Kowloon art' });
    expect(window.dataLayer).toEqual([]);
  });

  it('shows key facts, sections, contact, rating, and the Parent-Verified badge', async () => {
    vi.mocked(fetchActivityListingById).mockResolvedValue(fullListing());
    renderPage();

    await screen.findByRole('heading', { level: 1, name: 'Kowloon art' });
    const [facts] = screen.getAllByLabelText(copy.keyFactsLabel);
    expect(within(facts).getByText('Ages 3–6')).toBeInTheDocument();
    expect(within(facts).getByText('HK$180 / class')).toBeInTheDocument();

    for (const heading of [
      copy.aboutHeading,
      copy.scheduleHeading,
      copy.priceHeading,
      copy.locationHeading,
      copy.organiserHeading,
    ]) {
      expect(screen.getByRole('heading', { level: 2, name: heading })).toBeInTheDocument();
    }
    expect(screen.getByText('Bring an apron.')).toBeInTheDocument();
    expect(screen.queryByText('Times are Hong Kong time.')).not.toBeInTheDocument();
    expect(screen.queryByText('以上為香港時間。')).not.toBeInTheDocument();
    const website = screen.getByRole('link', { name: /^Website/ });
    expect(website).toHaveAttribute(
      'href',
      'https://studio.example.com/?utm_source=siutindei&utm_medium=referral',
    );
    expect(website).toHaveAttribute('rel', 'noopener nofollow');
    expect(website).toHaveAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
    expect(website).toHaveClass('min-w-0', 'overflow-hidden');
    expect(website.closest('li')).toHaveClass('min-w-0');
    expect(within(website).getByText('studio.example.com')).toHaveClass(
      'underline',
      'underline-offset-2',
    );
    const email = screen.getByRole('link', { name: /^Email/ });
    expect(new URL(email.getAttribute('href') ?? '').searchParams.get('subject')).toBe(
      copy.emailReferralSubject,
    );
    expect(email).not.toHaveAttribute('target');
    const phone = screen.getByRole('link', { name: /^Phone/ });
    expect(phone).toHaveAttribute('href', 'tel:+85228131872');
    expect(phone).not.toHaveAttribute('target');
    expect(within(phone).getByText('+852 2813 1872')).toHaveClass(
      'underline',
      'underline-offset-2',
    );
    const instagram = screen.getByRole('link', { name: /examplestudio/ });
    expect(instagram).toHaveAttribute('href', 'https://www.instagram.com/examplestudio');
    expect(instagram).toHaveAttribute('rel', 'noopener nofollow');
    expect(instagram).toHaveAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
    expect(within(instagram).getByText('@examplestudio')).toHaveClass('underline');
    const wechat = screen.getByText('beach-chat');
    expect(wechat.closest('a')).toBeNull();
    expect(wechat).not.toHaveClass('underline');
    expect(screen.getByText(copy.parentVerifiedLabel)).toBeInTheDocument();
    expect(screen.getByText(copy.parentVerifiedExplainer)).toBeInTheDocument();
    expect(screen.getAllByText(/4\.5/).length).toBeGreaterThan(0);
  });

  it('asks the organiser for missing facts and hides the badge without the flag', async () => {
    vi.mocked(fetchActivityListingById).mockResolvedValue(
      buildListing({ pricing: null, schedule: null }),
    );
    renderPage();

    await screen.findByRole('heading', { level: 1, name: 'Kowloon art' });
    const [facts] = screen.getAllByLabelText(copy.keyFactsLabel);
    expect(within(facts).getByRole('link', { name: copy.askForPriceLabel })).toHaveAttribute(
      'href',
      expect.stringContaining('https://wa.me/85200000000'),
    );
    expect(within(facts).getByRole('link', { name: copy.askForTimesLabel })).toBeInTheDocument();
    expect(screen.queryByText(copy.parentVerifiedLabel)).not.toBeInTheDocument();
    expect(screen.queryByText(copy.parentVerifiedExplainer)).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: copy.reviewsHeading })).not.toBeInTheDocument();
  });

  it('shows a place with opening hours, what a parent saw, and when they checked', async () => {
    vi.mocked(fetchActivityListingById).mockResolvedValue(
      buildListing({
        activity: {
          kind: 'place',
          categoryName: 'Playground',
          facts: { toilets: true, shade: false },
        },
        organization: { parentVerified: true, parentVerifiedAt: '2026-10-15T00:00:00Z' },
      }),
    );
    renderPage();

    await screen.findByRole('heading', { level: 1, name: 'Kowloon art' });
    const [facts] = screen.getAllByLabelText(copy.keyFactsLabel);
    expect(within(facts).getByText(copy.openingHoursLabel)).toBeInTheDocument();
    expect(within(facts).queryByText(copy.agesLabel)).not.toBeInTheDocument();
    expect(within(facts).queryByText(copy.languageLabel)).not.toBeInTheDocument();
    expect(screen.queryByText(/Taught in/)).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: copy.openingHoursHeading })).toBeInTheDocument();

    const goodToKnow = screen.getByRole('heading', { level: 2, name: copy.goodToKnowHeading });
    const section = goodToKnow.closest('section') as HTMLElement;
    expect(within(section).getByText(copy.factLabels.toilets.present)).toBeInTheDocument();
    expect(within(section).getByText(copy.factLabels.shade.absent)).toBeInTheDocument();
    expect(screen.getByText(/Checked October 2026/)).toBeInTheDocument();
  });

  it('lists a camp\'s upcoming sessions and shows the next one as a key fact', async () => {
    const weekdays = [1, 2, 3, 4, 5].map((day) => ({
      dayOfWeekUtc: day,
      startMinutesUtc: 60,
      endMinutesUtc: 420,
    }));
    const session = (startsOn: string, endsOn: string) => ({
      location: buildLocation(),
      pricing: null,
      schedule: buildSchedule({ weeklyEntries: weekdays, startsOn, endsOn }),
    });
    vi.mocked(fetchActivityListingById).mockResolvedValue({
      ...buildListing({ activity: { kind: 'camp' } }),
      variants: [
        session('2099-07-27', '2099-07-31'),
        session('2020-07-20', '2020-07-24'),
        session('2099-07-20', '2099-07-24'),
      ],
    });
    renderPage();

    await screen.findByRole('heading', { level: 1, name: 'Kowloon art' });
    const [facts] = screen.getAllByLabelText(copy.keyFactsLabel);
    expect(within(facts).getByText('20–24 Jul · 09:00–15:00')).toBeInTheDocument();
    const heading = screen.getByRole('heading', { level: 2, name: copy.datesHeading });
    const section = heading.closest('section') as HTMLElement;
    expect(within(section).getAllByRole('listitem').map((row) => row.firstChild?.textContent)).toEqual([
      '20–24 Jul',
      '27–31 Jul',
    ]);
    expect(
      screen.queryByRole('heading', { level: 2, name: copy.scheduleHeading }),
    ).not.toBeInTheDocument();
  });

  it('leaves out the good-to-know section when nothing was checked', async () => {
    renderPage();

    await screen.findByRole('heading', { level: 1, name: 'Kowloon art' });
    expect(screen.queryByRole('heading', { name: copy.goodToKnowHeading })).not.toBeInTheDocument();
    expect(screen.queryByText(/Checked /)).not.toBeInTheDocument();
  });

  it('lets visitors switch between venues', async () => {
    const first = buildListing({ location: { id: 'loc-1', address: '1 Example Road' } });
    vi.mocked(fetchActivityListingById).mockResolvedValue({
      ...first,
      variants: [
        { location: first.location, pricing: first.pricing, schedule: first.schedule },
        {
          location: buildLocation({ id: 'loc-2', address: '2 Sample Street' }),
          pricing: first.pricing,
          schedule: first.schedule,
        },
      ],
    });
    renderPage();

    await screen.findByRole('heading', { level: 1, name: 'Kowloon art' });
    expect(screen.getAllByText(formatCount(copy.locationsCountLabel, 2)).length).toBeGreaterThan(0);
    const second = screen.getByRole('button', { name: /2 Sample Street/ });
    expect(second).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(second);
    expect(second).toHaveAttribute('aria-pressed', 'true');
  });

  it('links back to the last search results', async () => {
    rememberSearchHref('/en/search?age=3-6');
    renderPage();

    await screen.findByRole('heading', { level: 1, name: 'Kowloon art' });
    expect(screen.getByRole('link', { name: copy.backToResultsLabel })).toHaveAttribute(
      'href',
      '/en/search?age=3-6',
    );
  });

  it('shows a way back when the activity is missing', async () => {
    vi.mocked(fetchActivityListingById).mockResolvedValue(null);
    renderPage();

    expect(
      await screen.findByRole('heading', { level: 1, name: copy.notFoundLabel }),
    ).toBeInTheDocument();
    expect(screen.getByText(copy.notFoundHint)).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: copy.browseActivitiesLabel })).toHaveAttribute(
      'href',
      '/en/search?view=list',
    );
    expect(screen.getByRole('link', { name: copy.goHomeLabel })).toHaveAttribute('href', '/en');
  });

  it('draws the hide-and-seek steamer without announcing it', async () => {
    vi.mocked(fetchActivityListingById).mockResolvedValue(null);
    const { container } = renderPage();

    await screen.findByRole('heading', { level: 1, name: copy.notFoundLabel });
    const scene = container.querySelector('.hide-and-seek');
    expect(scene).toHaveAttribute('aria-hidden', 'true');
    expect(
      [...(scene?.querySelectorAll('img') ?? [])].map((image) => image.getAttribute('src')),
    ).toEqual([
      '/images/small-world/hide-and-seek-steamer.svg',
      '/images/small-world/hide-and-seek-lid.svg',
    ]);
    expect(scene?.querySelector('.hide-and-seek__lid')).not.toBeNull();
  });

  it('says the activity failed to load, as an alert, when the request fails', async () => {
    vi.mocked(fetchActivityListingById).mockRejectedValue(new Error('network down'));
    renderPage();

    const alert = await screen.findByRole('alert');
    expect(
      within(alert).getByRole('heading', { level: 1, name: copy.errorLabel }),
    ).toBeInTheDocument();
    expect(within(alert).getByText(copy.errorHint)).toBeInTheDocument();
    expect(screen.queryByText(copy.notFoundHint)).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: copy.browseActivitiesLabel })).toBeInTheDocument();
  });

  it('shows more from the organiser', async () => {
    vi.mocked(fetchActivitySearch).mockImplementation(async (params) => ({
      items: params.organizationIds
        ? [buildListing({ activity: { id: 'act-2', name: 'Clay club' } })]
        : [],
      nextCursor: null,
    }));
    renderPage();

    expect(
      await screen.findByRole('heading', {
        level: 2,
        name: formatTemplate(copy.moreFromOrganiserHeading, { name: 'Studio' }),
      }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Clay club' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: copy.similarHeading })).not.toBeInTheDocument();
  });

  it('keeps the organisation logo off the photo carousel', async () => {
    const logo = 'https://images.example.com/logo.png';
    const photo = 'https://images.example.com/wide.jpg';
    vi.mocked(fetchActivityListingById).mockResolvedValue(
      buildListing({
        organization: { mediaUrls: [logo, photo], logoMediaUrl: logo },
      }),
    );
    const { container } = renderPage();

    await screen.findByRole('heading', { level: 1, name: 'Kowloon art' });
    const gallery = container.querySelector(`[aria-label="${copy.photosLabel}"]`);
    expect(gallery?.querySelector(`img[src="${logo}"]`)).toBeNull();
    expect(gallery?.querySelector(`img[src="${photo}"]`)).not.toBeNull();
    expect(container.querySelectorAll(`img[src="${logo}"]`).length).toBeGreaterThan(0);
  });
});

function formatCount(template: string, count: number): string {
  return template.replace('{count}', String(count));
}
