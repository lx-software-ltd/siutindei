import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { SearchVenueResults } from '@/components/sections/search/search-venue-results';
import { SearchProvider } from '@/components/shared/search/search-context';
import { getContent } from '@/content';

import { withChromeCopy } from '../helpers/chrome-copy';
import { buildListing, buildLocation } from '../helpers/listing-fixture';

const labels = {
  parentVerified: 'Parent-Verified',
  freeTrial: 'Free trial',
  imageFallback: 'Photo coming soon',
  locationsCount: '{count} locations',
  detailsOnRequest: 'Details on request',
};

function renderResults(
  listings: Parameters<typeof SearchVenueResults>[0]['listings'],
  resetKey = 'search',
) {
  const copy = getContent('en').searchPage;
  return render(
    withChromeCopy(
      <SearchProvider>
        <SearchVenueResults
          locale="en"
          listings={listings}
          labels={labels}
          countLabel={copy.venueActivitiesLabel}
          singleCountLabel={copy.venueActivityLabel}
          resetKey={resetKey}
        />
      </SearchProvider>,
    ),
  );
}

describe('SearchVenueResults', () => {
  it('opens and closes the activities at one venue, and keeps the panel mounted', () => {
    const location = buildLocation({ id: 'studio' });
    renderResults([
      buildListing({
        activity: { id: 'art', name: 'Art class' },
        organization: { id: 'org', name: 'Shared Studio' },
        location,
      }),
      buildListing({
        activity: { id: 'music', name: 'Music class' },
        organization: { id: 'org', name: 'Shared Studio' },
        location,
      }),
    ]);

    const header = screen.getByRole('button', { name: /Shared Studio/ });
    expect(header.closest('.col-span-full')).not.toBeNull();
    expect(header).toHaveAttribute('aria-expanded', 'false');
    const panel = document.querySelector('.search-venue-group__panel');
    expect(panel).toHaveAttribute('data-open', 'false');
    expect(document.querySelector('.search-venue-group__panel-inner')).toHaveAttribute('inert');
    expect(screen.queryByRole('link', { name: /Art class/ })).not.toBeInTheDocument();

    fireEvent.click(header);
    expect(header).toHaveAttribute('aria-expanded', 'true');
    expect(panel).toHaveAttribute('data-open', 'true');
    expect(screen.getByRole('link', { name: /Art class/ })).toHaveAttribute(
      'href',
      '/en/activity?id=art',
    );
    expect(screen.getByRole('link', { name: /Music class/ })).toBeInTheDocument();
    expect(header.querySelector('.search-venue-group__chevron')).toHaveAttribute(
      'data-open',
      'true',
    );

    fireEvent.click(header);
    expect(header).toHaveAttribute('aria-expanded', 'false');
    expect(panel).toHaveAttribute('data-open', 'false');
    expect(panel).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Music class/ })).not.toBeInTheDocument();
  });

  it('keeps a one-activity organisation collapsed, the same as several', () => {
    renderResults([
      buildListing({
        activity: { id: 'solo', name: 'Solo class' },
        organization: { id: 'org', name: 'Solo Studio' },
      }),
    ]);

    const header = screen.getByRole('button', { name: /Solo Studio/ });
    expect(header).toHaveTextContent('1 activity');
    expect(header).toHaveAttribute('aria-expanded', 'false');
    expect(header.closest('.col-span-full')).not.toBeNull();
    expect(header.querySelector('.search-venue-group__chevron')).toHaveAttribute(
      'data-open',
      'false',
    );
    expect(screen.queryByRole('link', { name: /Solo class/ })).not.toBeInTheDocument();

    fireEvent.click(header);
    expect(header).toHaveAttribute('aria-expanded', 'true');
    const link = screen.getByRole('link', { name: /Solo class/ });
    expect(link).toHaveAttribute('href', '/en/activity?id=solo');
    expect(link.closest('article')?.querySelector('[class*="aspect-square"]')).not.toBeNull();
  });

  it('closes the open venue when the search changes', () => {
    const location = buildLocation({ id: 'studio' });
    const listings = [
      buildListing({
        activity: { id: 'art', name: 'Art class' },
        organization: { id: 'org', name: 'Shared Studio' },
        location,
      }),
      buildListing({
        activity: { id: 'music', name: 'Music class' },
        organization: { id: 'org', name: 'Shared Studio' },
        location,
      }),
    ];
    const copy = getContent('en').searchPage;
    const { rerender } = renderResults(listings, 'first');
    fireEvent.click(screen.getByRole('button', { name: /Shared Studio/ }));
    expect(screen.getByRole('link', { name: /Art class/ })).toBeInTheDocument();

    rerender(
      withChromeCopy(
        <SearchProvider>
          <SearchVenueResults
            locale="en"
            listings={listings}
            labels={labels}
            countLabel={copy.venueActivitiesLabel}
            singleCountLabel={copy.venueActivityLabel}
            resetKey="second"
          />
        </SearchProvider>,
      ),
    );

    expect(screen.queryByRole('link', { name: /Art class/ })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Shared Studio/ })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
  });

  it('animates opening and closing, and skips that motion when reduced', () => {
    const css = readFileSync(resolve(__dirname, '../../src/app/globals.css'), 'utf8');
    expect(css).toContain('.search-venue-group__panel {\n  display: grid;\n  grid-template-rows: 0fr;');
    expect(css).toContain("grid-template-rows: 1fr;");
    expect(css).toContain('transition: grid-template-rows 200ms ease');
    expect(css).toContain('transition: transform 200ms ease');
    expect(css).toContain('@media (prefers-reduced-motion: no-preference)');
    expect(css).toContain(
      '.search-venue-group--up {\n  display: flex;\n  flex-direction: column-reverse;',
    );
    expect(css).toContain(
      ".search-venue-group--up .search-venue-group__chevron[data-open='true'] {\n  transform: rotate(0deg);",
    );
  });
});
