import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { MediaGrid } from '@/components/admin/media/media-grid';

function renderGrid() {
  render(
    <MediaGrid
      mediaUrls={['https://cdn.example/logo.png']}
      logoMediaUrl={null}
      isMediaBusy={false}
      dragIndex={null}
      dragOverIndex={null}
      onDragOver={vi.fn()}
      onDrop={vi.fn()}
      onDragStart={vi.fn()}
      onDragEnd={vi.fn()}
      onSelectLogo={vi.fn()}
      onMoveMedia={vi.fn()}
      onRemoveMedia={vi.fn()}
    />
  );
}

describe('MediaGrid', () => {
  it('fits the whole picture inside the tile', () => {
    renderGrid();
    const image = screen.getByRole('img', { name: 'Organization media 1' });
    expect(image).toHaveClass('h-32', 'w-full', 'bg-brand-50', 'object-contain', 'sm:h-28');
    expect(image).not.toHaveClass('object-cover');
  });
});
