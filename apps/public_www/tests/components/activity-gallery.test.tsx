import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { ActivityGallery } from '@/components/sections/activity-detail/activity-gallery';
import { getContent } from '@/content';

const copy = getContent('en').activityDetail;
const PHOTOS = [
  'https://images.example.com/tall.jpg',
  'https://images.example.com/wide.jpg',
  'https://images.example.com/square.jpg',
];

describe('ActivityGallery', () => {
  it('covers each tile and contains the opened photo', () => {
    const { container } = render(
      <ActivityGallery
        title="Kowloon art"
        imageUrls={PHOTOS}
        fallbackIconSrc="/images/icons/arts.svg"
        copy={copy}
      />,
    );

    const covered = container.querySelectorAll('img.object-cover');
    expect(covered.length).toBeGreaterThanOrEqual(PHOTOS.length);
    for (const img of covered) {
      expect(img).toHaveClass('absolute', 'inset-0', 'h-full', 'w-full', 'object-cover');
    }
    expect(container.querySelector('button.min-h-0')).not.toBeNull();
    expect(container.querySelector('.md\\:grid-rows-2')).not.toBeNull();
    expect(container.querySelector('button.md\\:row-span-2')).not.toBeNull();

    fireEvent.click(screen.getAllByRole('button', { name: 'Kowloon art' })[0]);
    const frames = document.querySelectorAll('li.aspect-\\[4\\/3\\]');
    expect(frames.length).toBe(PHOTOS.length);
    const opened = document.querySelector(
      'img[src="https://images.example.com/tall.jpg"].object-contain',
    );
    expect(opened).toHaveClass('absolute', 'inset-0', 'h-full', 'w-full', 'object-contain');
    expect(opened).not.toHaveClass('max-h-[70vh]');
  });

  it('leaves the logo out of the carousel and covers the photos', () => {
    const logo = 'https://images.example.com/logo.png';
    const { container } = render(
      <ActivityGallery
        title="Dragons"
        imageUrls={[logo, ...PHOTOS]}
        logoUrl={logo}
        fallbackIconSrc="/images/icons/arts.svg"
        copy={copy}
      />,
    );

    expect(container.querySelector(`img[src="${logo}"]`)).toBeNull();
    for (const url of PHOTOS) {
      const photos = container.querySelectorAll(`img[src="${url}"]`);
      expect(photos.length).toBeGreaterThan(0);
      for (const img of photos) {
        expect(img).toHaveClass('absolute', 'inset-0', 'h-full', 'w-full', 'object-cover');
      }
    }

    fireEvent.click(screen.getAllByRole('button', { name: 'Dragons' })[0]);
    const opened = document.querySelectorAll('li.aspect-\\[4\\/3\\] img');
    expect(opened.length).toBe(PHOTOS.length);
    expect(document.querySelector(`img[src="${logo}"]`)).toBeNull();
  });

  it('shows the photo fallback when the only image is the logo', () => {
    const logo = 'https://images.example.com/logo.png';
    const { container } = render(
      <ActivityGallery
        title="Dragons"
        imageUrls={[logo]}
        logoUrl={logo}
        fallbackIconSrc="/images/icons/arts.svg"
        copy={copy}
      />,
    );

    expect(container.querySelector(`img[src="${logo}"]`)).toBeNull();
    expect(screen.getByText(copy.imageFallbackLabel)).toBeInTheDocument();
  });
});
