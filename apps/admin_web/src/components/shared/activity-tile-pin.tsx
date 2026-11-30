'use client';

import { useEffect } from 'react';

import { useQuery } from '@tanstack/react-query';

import { getAdminQueryClient } from '../../lib/admin-query-client';
import { getResourceApi, type ApiMode } from '../../lib/api-client-admin';
import type { Organization } from '../../types/admin';

interface ActivityTilePinProps {
  mode: ApiMode;
  orgId: string;
  value: string;
  onChange: (url: string) => void;
  disabled?: boolean;
}

function fileName(url: string): string {
  const name = url.split('/').pop() || url;
  return name.split('?')[0] || url;
}

/** Choose the activity tile photo from media the organisation already has. */
export function ActivityTilePin({
  mode,
  orgId,
  value,
  onChange,
  disabled = false,
}: ActivityTilePinProps) {
  const query = useQuery(
    {
      queryKey: ['admin', 'organization', 'tile-pin', mode, orgId],
      enabled: Boolean(orgId),
      queryFn: () => {
        if (!orgId) {
          throw new Error('Organization id is required');
        }
        return getResourceApi<Organization>('organizations', mode).get(orgId);
      },
    },
    getAdminQueryClient()
  );
  const logo = query.data?.logo_media_url ?? null;
  const photos = (query.data?.media_urls ?? []).filter((url) => url && url !== logo);
  const selected = photos.includes(value) ? value : '';
  const photoKey = photos.join('\n');

  useEffect(() => {
    if (disabled || !query.isSuccess || !value || photos.includes(value)) {
      return;
    }
    onChange('');
  }, [disabled, onChange, photoKey, photos, query.isSuccess, value]);

  return (
    <div className='space-y-2'>
      {query.isLoading ? <p className='text-sm text-ink-700'>Loading media…</p> : null}
      {!query.isLoading && photos.length === 0 ? (
        <p className='text-sm text-ink-500'>No photo in media yet.</p>
      ) : null}
      <label className='flex items-center gap-2 text-sm text-ink-700'>
        <input
          type='radio'
          name={`tile-media-${orgId}`}
          value=''
          checked={selected === ''}
          onChange={() => onChange('')}
          disabled={disabled}
        />
        Automatic
      </label>
      {photos.map((url) => (
        <label key={url} className='flex items-center gap-2 text-sm text-ink-700'>
          <input
            type='radio'
            name={`tile-media-${orgId}`}
            value={url}
            checked={selected === url}
            onChange={() => onChange(url)}
            disabled={disabled}
          />
          <img src={url} alt='' className='h-10 w-10 rounded object-cover' />
          <span>{fileName(url)}</span>
        </label>
      ))}
    </div>
  );
}
