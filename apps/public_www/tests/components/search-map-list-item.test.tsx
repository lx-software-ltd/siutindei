import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { SearchMapListItem } from '@/components/sections/search/search-map-list-item';

import { buildListing } from '../helpers/listing-fixture';

const labels = {
  imageFallback: 'Photo coming soon',
  locationsCount: '{count} locations',
  detailsOnRequest: 'Details on request',
};

describe('SearchMapListItem', () => {
  it('covers the thumbnail and contains a logo', () => {
    const photo = render(
      <SearchMapListItem
        locale="en"
        listing={buildListing({
          organization: { mediaUrls: ['https://images.example.com/wide.jpg'] },
        })}
        labels={labels}
      />,
    );
    expect(photo.container.querySelector('img[src="https://images.example.com/wide.jpg"]')).toHaveClass(
      'absolute',
      'inset-0',
      'h-full',
      'w-full',
      'object-cover',
    );
    photo.unmount();

    const logo = render(
      <SearchMapListItem
        locale="en"
        listing={buildListing({
          organization: { mediaUrls: [], logoMediaUrl: 'https://images.example.com/logo.png' },
        })}
        labels={labels}
      />,
    );
    expect(logo.container.querySelector('img[src="https://images.example.com/logo.png"]')).toHaveClass(
      'absolute',
      'inset-0',
      'object-contain',
    );
    logo.unmount();

    const both = render(
      <SearchMapListItem
        locale="en"
        listing={buildListing({
          organization: {
            mediaUrls: ['https://images.example.com/wide.jpg'],
            logoMediaUrl: 'https://images.example.com/logo.png',
            logoTransparent: true,
          },
        })}
        labels={labels}
      />,
    );
    const overlay = both.container.querySelector('img[src="https://images.example.com/logo.png"]');
    expect(overlay).toHaveClass('bottom-0', 'right-0', 'h-1/2', 'w-1/2', 'object-contain', 'object-right');
    expect(overlay).not.toHaveClass('bg-white');
  });

  it('selects the pin from the row and keeps the chevron as the page link', () => {
    const onSelect = vi.fn();
    render(
      <SearchMapListItem
        locale="en"
        listing={buildListing({ activity: { id: 'act-9', name: 'Harbour music' } })}
        labels={labels}
        onSelect={onSelect}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /Harbour music/ }));
    expect(onSelect).toHaveBeenCalledTimes(1);
    const open = screen.getByRole('link', { name: 'Harbour music' });
    expect(open).toHaveAttribute('href', '/en/activity?id=act-9');
    fireEvent.click(open);
    expect(onSelect).toHaveBeenCalledTimes(1);
  });
});
