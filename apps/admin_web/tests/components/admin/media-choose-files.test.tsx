import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { NuqsTestingAdapter } from 'nuqs/adapters/testing';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { MediaPanel } from '@/components/admin/media-panel';
import { resetAdminQueryClientForTests } from '@/lib/admin-query-client';
import { getResourceApi } from '@/lib/api-client-admin';
import { listEntireCatalogHistory } from '@/lib/api-client-versions';

vi.mock('@/lib/api-client-admin', () => ({
  getResourceApi: vi.fn(),
}));

vi.mock('@/lib/api-client-versions', () => ({
  listEntireCatalogHistory: vi.fn(),
  listCatalogVersions: vi.fn(),
  forgetCatalogVersion: vi.fn(),
}));

function wrapper({ children }: { children: ReactNode }) {
  const client = resetAdminQueryClientForTests();
  return (
    <QueryClientProvider client={client}>
      <NuqsTestingAdapter hasMemory searchParams='?section=media&org=org-1'>
        {children}
      </NuqsTestingAdapter>
    </QueryClientProvider>
  );
}

describe('Media choose files', () => {
  beforeEach(() => {
    vi.mocked(listEntireCatalogHistory).mockResolvedValue({ items: [] });
    vi.mocked(getResourceApi).mockReturnValue({
      get: vi.fn().mockResolvedValue({
        id: 'org-1',
        name: 'Harbour Studio',
        media_urls: [],
        logo_media_url: null,
        media_version: 1,
      }),
    } as never);
  });

  it('keeps Choose files on one line and shows only the logo rule', async () => {
    render(<MediaPanel />, { wrapper });

    const chooseFiles = await screen.findByRole('button', { name: 'Choose files' });
    expect(chooseFiles).toHaveClass('whitespace-nowrap', 'shrink-0');
    expect(
      screen.getByText('A logo must be a PNG or WebP with a transparent pixel.')
    ).toBeVisible();
    expect(screen.queryByText(/Drag or use arrows to reorder/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Saving sorts the list alphabetically/)).not.toBeInTheDocument();
  });
});
