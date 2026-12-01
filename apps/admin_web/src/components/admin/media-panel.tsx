'use client';

import { useEffect, useReducer, useRef, useState } from 'react';
import type { ChangeEvent, DragEvent, SetStateAction } from 'react';

import { ApiError } from '../../lib/api-client';
import { adminQueryKeys } from '../../lib/admin-query-keys';
import { getAdminQueryClient, refreshCatalogHistory } from '../../lib/admin-query-client';
import {
  deleteOrganizationMedia,
} from '../../lib/api-client-media';
import { useConfirmDialog } from '../../hooks/use-confirm-dialog';
import { useOrganizationScope } from '../../hooks/use-organization-scope';
import { getResourceApi } from '../../lib/api-client-admin';
import type { Organization } from '../../types/admin';
import { PlusIcon } from '../icons/action-icons';
import { mediaFromSnapshot } from './catalog-version-snapshot';
import { OrganizationWorkspaceTitle } from './organization-workspace-title';
import {
  useCatalogVersion,
  VersionFields,
  VersionSwitcher,
} from './version-history';
import { WorkspaceScopeGate } from './workspace-empty';
import { AdminInputCard } from '../ui/admin-input-card';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { StatusBanner } from '../status-banner';
import { MediaGrid, mediaTileImageClassName } from './media/media-grid';
import {
  initialMediaPanelState,
  isManagedMediaUrl,
  mediaPanelReducer,
  discardUnsavedMediaUploads,
  normalizeMediaUrls,
  reorderMediaUrls,
  resolveLogoMediaUrl,
  type MediaPanelProps,
  type MediaPanelState,
  uploadMediaFile,
} from './media/media-panel-utils';

export function MediaPanel({ mode = 'admin' }: MediaPanelProps) {
  const isAdmin = mode === 'admin';
  const scope = useOrganizationScope();
  const scopedOrgId = scope.orgId;
  const [organization, setOrganization] = useState<Organization | null>(null);
  const orgRequestKey = `${mode}:${scopedOrgId ?? ''}`;
  const [seenOrgRequest, setSeenOrgRequest] = useState(orgRequestKey);
  const [isLoadingOrg, setIsLoadingOrg] = useState(Boolean(scopedOrgId));
  if (seenOrgRequest !== orgRequestKey) {
    setSeenOrgRequest(orgRequestKey);
    if (!scopedOrgId) {
      setOrganization(null);
      setIsLoadingOrg(false);
    } else {
      setIsLoadingOrg(true);
    }
  }
  const [mediaState, dispatchMedia] = useReducer(
    mediaPanelReducer,
    initialMediaPanelState
  );
  const {
    selectedOrgId,
    isSaving,
    isProcessingMedia,
    error,
    successMessage,
    mediaUrls,
    logoMediaUrl,
    newMediaUrl,
    pendingMediaDeletes,
    uploadedMediaUrls,
    hasUnsavedChanges,
    dragIndex,
    dragOverIndex,
  } = mediaState;

  const setMediaField = <K extends keyof MediaPanelState>(
    field: K,
    value: SetStateAction<MediaPanelState[K]>
  ) => {
    if (typeof value === 'function') {
      dispatchMedia({
        type: 'set-field-updater',
        field,
        updater: value as (previous: unknown) => unknown,
      });
      return;
    }
    dispatchMedia({ type: 'set-field', field, value });
  };

  const setOrgActionAttempted = (value: SetStateAction<boolean>) =>
    setMediaField('orgActionAttempted', value);
  const setIsSaving = (value: SetStateAction<boolean>) =>
    setMediaField('isSaving', value);
  const setIsProcessingMedia = (value: SetStateAction<boolean>) =>
    setMediaField('isProcessingMedia', value);
  const setError = (value: SetStateAction<string>) =>
    setMediaField('error', value);
  const setSuccessMessage = (value: SetStateAction<string>) =>
    setMediaField('successMessage', value);
  const setMediaUrls = (value: SetStateAction<string[]>) =>
    setMediaField('mediaUrls', value);
  const setLogoMediaUrl = (value: SetStateAction<string | null>) =>
    setMediaField('logoMediaUrl', value);
  const setNewMediaUrl = (value: SetStateAction<string>) =>
    setMediaField('newMediaUrl', value);
  const setPendingMediaDeletes = (value: SetStateAction<string[]>) =>
    setMediaField('pendingMediaDeletes', value);
  const setUploadedMediaUrls = (value: SetStateAction<string[]>) =>
    setMediaField('uploadedMediaUrls', value);
  const setHasUnsavedChanges = (value: SetStateAction<boolean>) =>
    setMediaField('hasUnsavedChanges', value);
  const setDragIndex = (value: SetStateAction<number | null>) =>
    setMediaField('dragIndex', value);
  const setDragOverIndex = (value: SetStateAction<number | null>) =>
    setMediaField('dragOverIndex', value);
  const { confirmDialog } = useConfirmDialog();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const pendingUploadsRef = useRef({ orgId: '', urls: [] as string[] });
  const previousOrgIdRef = useRef(scopedOrgId ?? '');
  const panelAliveRef = useRef(false);

  useEffect(() => {
    pendingUploadsRef.current = {
      orgId: selectedOrgId,
      urls: uploadedMediaUrls,
    };
  }, [selectedOrgId, uploadedMediaUrls]);

  useEffect(() => {
    const previousOrgId = previousOrgIdRef.current;
    previousOrgIdRef.current = scopedOrgId ?? '';
    if (!previousOrgId || previousOrgId === (scopedOrgId ?? '')) {
      return;
    }
    const pending = pendingUploadsRef.current;
    if (pending.orgId === previousOrgId && pending.urls.length > 0) {
      discardUnsavedMediaUploads(pending.orgId, pending.urls);
      pendingUploadsRef.current = { orgId: '', urls: [] };
    }
  }, [scopedOrgId]);

  useEffect(() => {
    panelAliveRef.current = true;
    return () => {
      panelAliveRef.current = false;
      const pending = pendingUploadsRef.current;
      if (!pending.orgId || pending.urls.length === 0) {
        return;
      }
      const snapshot = {
        orgId: pending.orgId,
        urls: [...pending.urls],
      };
      window.setTimeout(() => {
        if (panelAliveRef.current) {
          return;
        }
        discardUnsavedMediaUploads(snapshot.orgId, snapshot.urls);
      }, 0);
    };
  }, []);

  const isMediaBusy = isSaving || isProcessingMedia;
  const selectedOrganization = organization;
  const versionView = useCatalogVersion({
    mode,
    entityType: 'media',
    entityId: selectedOrgId || null,
    version: organization?.media_version,
  });
  const locked = versionView.locked;
  const historicalMedia = locked ? mediaFromSnapshot(versionView.snapshot) : null;
  const mediaChanged =
    versionView.changed('media_urls') || versionView.changed('logo_media_url');

  useEffect(() => {
    if (!scopedOrgId) {
      return;
    }
    let cancelled = false;
    const api = getResourceApi<Organization>('organizations', mode);
    void api
      .get(scopedOrgId)
      .then((org) => {
        if (cancelled) {
          return;
        }
        setOrganization(org);
        const nextMediaUrls = org.media_urls ?? [];
        dispatchMedia({
          type: 'patch',
          payload: {
            selectedOrgId: org.id,
            orgTouched: false,
            orgActionAttempted: false,
            mediaUrls: nextMediaUrls,
            logoMediaUrl: resolveLogoMediaUrl(
              nextMediaUrls,
              org.logo_media_url
            ),
            hasUnsavedChanges: false,
            pendingMediaDeletes: [],
            uploadedMediaUrls: [],
            error: '',
          },
        });
      })
      .catch((err: unknown) => {
        if (cancelled) {
          return;
        }
        const message =
          err instanceof ApiError
            ? err.message
            : 'Failed to load the organization.';
        dispatchMedia({ type: 'set-field', field: 'error', value: message });
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoadingOrg(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [mode, scopedOrgId]);

  const handleAddMediaUrl = () => {
    const trimmed = newMediaUrl.trim();
    if (!trimmed) {
      return;
    }
    setMediaUrls((prev) => normalizeMediaUrls([...prev, trimmed]));
    setPendingMediaDeletes((prev) =>
      prev.filter((url) => url !== trimmed)
    );
    setNewMediaUrl('');
    setHasUnsavedChanges(true);
  };

  const handleMediaFiles = async (
    event: ChangeEvent<HTMLInputElement>
  ) => {
    const target = event.target;
    const files = target.files;
    if (!files || files.length === 0) {
      return;
    }
    if (!selectedOrgId) {
      setOrgActionAttempted(true);
      setError('Please select an organization first.');
      target.value = '';
      return;
    }
    setIsProcessingMedia(true);
    setError('');
    setSuccessMessage('');
    try {
      const selectedFiles = Array.from(files);
      const validFiles = selectedFiles.filter((file) =>
        file.type.startsWith('image/')
      );
      if (validFiles.length === 0) {
        setError('Only image files can be uploaded.');
        return;
      }

      const results = await Promise.allSettled(
        validFiles.map((file) => uploadMediaFile(selectedOrgId, file))
      );
      const uploadedUrls = results
        .filter(
          (result): result is PromiseFulfilledResult<string> =>
            result.status === 'fulfilled'
        )
        .map((result) => result.value);

      if (uploadedUrls.length > 0) {
        setMediaUrls((prev) =>
          normalizeMediaUrls([...prev, ...uploadedUrls])
        );
        setUploadedMediaUrls((prev) =>
          normalizeMediaUrls([...prev, ...uploadedUrls])
        );
        setHasUnsavedChanges(true);
      }

      if (results.some((result) => result.status === 'rejected')) {
        setError('Some uploads failed. Please retry.');
      }
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.message
          : 'Unable to upload selected media files.';
      setError(message);
    } finally {
      setIsProcessingMedia(false);
      target.value = '';
    }
  };

  const removeMediaAt = (index: number) => {
    const removedUrl = mediaUrls[index];
    setMediaUrls((prev) => {
      const nextMedia = [...prev];
      nextMedia.splice(index, 1);
      return nextMedia;
    });
    if (removedUrl && removedUrl === logoMediaUrl) {
      setLogoMediaUrl(null);
    }
    if (removedUrl && selectedOrgId && isManagedMediaUrl(removedUrl)) {
      setPendingMediaDeletes((prev) =>
        normalizeMediaUrls([...prev, removedUrl])
      );
    }
    setHasUnsavedChanges(true);
  };

  const handleSelectLogo = (url: string) => {
    setLogoMediaUrl(url);
    setHasUnsavedChanges(true);
  };

  const moveMediaTo = (fromIndex: number, toIndex: number) => {
    setMediaUrls((prev) => reorderMediaUrls(prev, fromIndex, toIndex));
    setHasUnsavedChanges(true);
  };

  const handleDragStart = (
    event: DragEvent<HTMLButtonElement>,
    index: number
  ) => {
    if (isMediaBusy) {
      return;
    }
    setDragIndex(index);
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', String(index));
  };

  const handleDragOver = (
    event: DragEvent<HTMLDivElement>,
    index: number
  ) => {
    if (isMediaBusy) {
      return;
    }
    event.preventDefault();
    setDragOverIndex(index);
  };

  const handleDrop = (
    event: DragEvent<HTMLDivElement>,
    index: number
  ) => {
    if (isMediaBusy) {
      return;
    }
    event.preventDefault();
    const raw = event.dataTransfer.getData('text/plain');
    const fromIndex = dragIndex !== null ? dragIndex : Number(raw);
    if (Number.isNaN(fromIndex) || fromIndex === index) {
      setDragIndex(null);
      setDragOverIndex(null);
      return;
    }
    setMediaUrls((prev) => reorderMediaUrls(prev, fromIndex, index));
    setHasUnsavedChanges(true);
    setDragIndex(null);
    setDragOverIndex(null);
  };

  const handleDragEnd = () => {
    setDragIndex(null);
    setDragOverIndex(null);
  };

  const flushMediaDeletes = async (
    organizationId: string,
    currentMediaUrls: string[]
  ) => {
    if (pendingMediaDeletes.length === 0) {
      return;
    }

    const remaining = new Set(currentMediaUrls);
    const deletions = pendingMediaDeletes.filter(
      (url) => !remaining.has(url)
    );
    const managedDeletes = deletions.filter(isManagedMediaUrl);
    if (managedDeletes.length === 0) {
      setPendingMediaDeletes([]);
      return;
    }

    try {
      await Promise.all(
        managedDeletes.map((url) =>
          deleteOrganizationMedia(organizationId, { media_url: url })
        )
      );
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.message
          : 'Saved media, but failed to delete some old files.';
      setError(message);
    } finally {
      setPendingMediaDeletes([]);
    }
  };

  const handleSave = async () => {
    if (!selectedOrgId || !selectedOrganization) {
      setOrgActionAttempted(true);
      setError('Please select an organization first.');
      return;
    }
    if (isProcessingMedia) {
      setError('Please wait for media processing to finish.');
      return;
    }
    setIsSaving(true);
    setError('');
    setSuccessMessage('');
    try {
      const normalizedUrls = normalizeMediaUrls(mediaUrls);
      const normalizedLogo =
        logoMediaUrl && normalizedUrls.includes(logoMediaUrl)
          ? logoMediaUrl
          : null;
      const payload = {
        name: selectedOrganization.name,
        description: selectedOrganization.description ?? null,
        manager_id: selectedOrganization.manager_id,
        media_urls: normalizedUrls,
        logo_media_url: normalizedLogo,
      };

      const updated = await getResourceApi<Organization>(
        'organizations',
        mode
      ).update(selectedOrgId, payload);

      setOrganization(updated);
      setLogoMediaUrl(updated.logo_media_url ?? null);

      await flushMediaDeletes(selectedOrgId, normalizedUrls);

      setUploadedMediaUrls([]);
      setHasUnsavedChanges(false);
      setSuccessMessage('Media saved successfully.');
      refreshCatalogHistory();
      await getAdminQueryClient().invalidateQueries({
        queryKey: adminQueryKeys.orgEnrichment(selectedOrgId),
      });
    } catch (err) {
      const message =
        err instanceof ApiError ? err.message : 'Unable to save media.';
      setError(message);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <WorkspaceScopeGate orgId={scopedOrgId} isAdmin={isAdmin} noun='media'>
    <div className='space-y-4'>
      <OrganizationWorkspaceTitle
        mode={mode}
        orgId={scopedOrgId}
        organization={organization}
      />
      {isLoadingOrg ? (
        <p className='text-sm text-ink-700'>Loading media…</p>
      ) : null}
      {!selectedOrgId && error ? (
        <StatusBanner kind='error'>{error}</StatusBanner>
      ) : null}

      {selectedOrgId && (
        <AdminInputCard
          title='Media'
          titleLevel='h3'
          titleAccessory={<VersionSwitcher view={versionView} />}
          status={
            <>
              {error ? (
                <StatusBanner kind='error'>
                  {error}
                </StatusBanner>
              ) : null}
              {successMessage ? (
                <StatusBanner kind='saved'>
                  {successMessage}
                </StatusBanner>
              ) : null}
            </>
          }
          actions={
            versionView.isHistorical ? (
              <Button type='button' variant='secondary' onClick={versionView.backToLatest}>
                Back to latest
              </Button>
            ) : (
              <Button
                type='button'
                onClick={() => {
                  void handleSave();
                }}
                disabled={isProcessingMedia || !hasUnsavedChanges}
                loading={isSaving}
                loadingLabel='Saving…'
                className='w-full sm:w-auto'
              >
                Save media
              </Button>
            )
          }
        >
          <VersionFields view={versionView}>
            <div className='space-y-4'>
              {locked ? (
                <div
                  className={
                    mediaChanged
                      ? 'space-y-3 rounded-md bg-amber-50 p-3 ring-1 ring-amber-200'
                      : 'space-y-3'
                  }
                >
                  {historicalMedia && historicalMedia.urls.length > 0 ? (
                    <div className='grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3'>
                      {historicalMedia.urls.map((url, index) => (
                        <div
                          key={`${url}-${index}`}
                          className='overflow-hidden rounded-lg border border-brand-100'
                        >
                          <img
                            src={url}
                            alt={`Organization media ${index + 1}`}
                            className={mediaTileImageClassName}
                            loading='lazy'
                          />
                          {historicalMedia.logo === url ? (
                            <p className='px-3 py-2 text-xs font-medium text-ink-700'>Logo</p>
                          ) : null}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className='text-sm text-ink-500'>No media in this version.</p>
                  )}
                  {mediaChanged ? (
                    <p className='text-sm text-amber-800'>
                      Latest: {versionView.latestLabel('media_urls')}
                    </p>
                  ) : null}
                </div>
              ) : (
                <>
                  <p className='text-sm text-ink-700'>
                    Add or remove media for{' '}
                    {selectedOrganization?.name ?? 'this organization'}.
                  </p>
                  <div className='flex flex-col gap-2 sm:flex-row'>
                    <Input
                      id='media-url'
                      type='url'
                      placeholder='https://example.com/photo.jpg'
                      value={newMediaUrl}
                      onChange={(event) => setNewMediaUrl(event.target.value)}
                      disabled={isMediaBusy}
                    />
                    <Button
                      type='button'
                      variant='secondary'
                      onClick={handleAddMediaUrl}
                      disabled={isMediaBusy || !newMediaUrl.trim()}
                      title='Add URL'
                    >
                      <PlusIcon className='h-4 w-4' />
                    </Button>
                  </div>
                  <div className='flex flex-col gap-2 sm:flex-row sm:items-center'>
                    <input
                      id='media-upload'
                      ref={fileInputRef}
                      type='file'
                      accept='image/*'
                      multiple
                      onChange={handleMediaFiles}
                      disabled={isMediaBusy}
                      aria-label='Upload media files'
                      className='sr-only'
                    />
                    <Button
                      type='button'
                      variant='secondary'
                      className='shrink-0 whitespace-nowrap'
                      onClick={() => fileInputRef.current?.click()}
                      disabled={isSaving}
                      loading={isProcessingMedia}
                      loadingLabel='Uploading…'
                    >
                      Choose files
                    </Button>
                    <p className='text-xs text-ink-500 sm:self-center'>
                      A logo must be a PNG or WebP with a transparent pixel.
                    </p>
                  </div>
                  {mediaUrls.length > 0 ? (
                    // Exception: image ordering stays a grid, not a record table.
                    <MediaGrid
                      mediaUrls={mediaUrls}
                      logoMediaUrl={logoMediaUrl}
                      isMediaBusy={isMediaBusy}
                      dragIndex={dragIndex}
                      dragOverIndex={dragOverIndex}
                      onDragOver={handleDragOver}
                      onDrop={handleDrop}
                      onDragStart={handleDragStart}
                      onDragEnd={handleDragEnd}
                      onSelectLogo={handleSelectLogo}
                      onMoveMedia={moveMediaTo}
                      onRemoveMedia={removeMediaAt}
                    />
                  ) : (
                    <p className='text-sm text-ink-500'>
                      No media added yet. Upload files or add URLs above.
                    </p>
                  )}
                </>
              )}
            </div>
          </VersionFields>
        </AdminInputCard>
      )}

      {confirmDialog}
    </div>
    </WorkspaceScopeGate>
  );
}
