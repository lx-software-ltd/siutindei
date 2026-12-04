'use client';

import { useId, useState, type FormEvent } from 'react';

import type { SiteContent } from '@/content/types';
import { NEWSLETTER_SUBSCRIBE_URL, newsletterSubscribeBody, type NewsletterList } from '@/lib/newsletter';

type FormStatus = 'idle' | 'sending' | 'sent' | 'error';

interface SubscribeFormProps {
  readonly list: NewsletterList;
  readonly lang: 'en' | 'zh-HK';
  readonly copy: SiteContent['newsletter'];
  readonly neighbourhood?: string;
  readonly neighbourhoods?: readonly { readonly id: string; readonly label: string }[];
  /** One row, for the footer. The hint stays on the full form. */
  readonly compact?: boolean;
  /** The page already shows the label as a heading. */
  readonly hideLabel?: boolean;
}

export function SubscribeForm({
  list,
  lang,
  copy,
  neighbourhood,
  neighbourhoods,
  compact = false,
  hideLabel = false,
}: SubscribeFormProps) {
  const [status, setStatus] = useState<FormStatus>('idle');
  const emailId = useId();

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const email = String(data.get('email') ?? '');
    const picked = String(data.get('neighbourhood') ?? neighbourhood ?? '');
    setStatus('sending');
    try {
      const response = await fetch(NEWSLETTER_SUBSCRIBE_URL, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: newsletterSubscribeBody({
          list,
          email,
          lang,
          neighbourhood: picked,
        }),
      });
      setStatus(response.ok ? 'sent' : 'error');
    } catch {
      setStatus('error');
    }
  }

  if (status === 'sent') {
    return <p role="status" className="text-sm text-ink-700">{copy.sent}</p>;
  }

  if (compact) {
    return (
      <form method="post" onSubmit={(event) => void onSubmit(event)} className="mt-4">
        <div className="flex items-center gap-2">
          <label htmlFor={emailId} className="shrink-0 text-sm font-semibold text-ink-900">
            {copy.label}
          </label>
          <input
            id={emailId}
            name="email"
            type="email"
            required
            autoComplete="email"
            placeholder={copy.placeholder}
            className="min-h-11 min-w-0 flex-1 rounded-lg border border-ink-900/15 bg-white px-3 text-ink-900"
          />
          <button
            type="submit"
            disabled={status === 'sending'}
            className="min-h-11 shrink-0 rounded-lg bg-brand-500 px-4 text-sm font-semibold text-ink-900 hover:bg-brand-600 disabled:opacity-60"
          >
            {copy.submit}
          </button>
        </div>
        {status === 'error' ? (
          <p role="alert" className="mt-2 text-sm text-red-700">{copy.error}</p>
        ) : null}
      </form>
    );
  }

  return (
    <form method="post" onSubmit={(event) => void onSubmit(event)} className="max-w-md">
      {hideLabel ? null : <p className="text-sm font-semibold text-ink-900">{copy.label}</p>}
      <p className={hideLabel ? 'text-sm leading-6 text-ink-700' : 'mt-1 text-sm leading-6 text-ink-700'}>{copy.hint}</p>
      {neighbourhoods && neighbourhoods.length > 0 ? (
        <label className="mt-3 block text-sm text-ink-700">
          {copy.areaLabel}
          <select
            name="neighbourhood"
            defaultValue={neighbourhood ?? ''}
            className="mt-1 block min-h-11 w-full rounded-lg border border-ink-900/15 bg-white px-3 text-ink-900"
          >
            <option value="">{copy.areaUnset}</option>
            {neighbourhoods.map((item) => (
              <option key={item.id} value={item.id}>{item.label}</option>
            ))}
          </select>
        </label>
      ) : null}
      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
        <label className="sr-only" htmlFor={emailId}>
          {copy.placeholder}
        </label>
        <input
          id={emailId}
          name="email"
          type="email"
          required
          autoComplete="email"
          placeholder={copy.placeholder}
          className="min-h-11 w-full rounded-lg border border-ink-900/15 bg-white px-3 text-ink-900"
        />
        <button
          type="submit"
          disabled={status === 'sending'}
          className="min-h-11 rounded-lg bg-brand-500 px-4 text-sm font-semibold text-ink-900 hover:bg-brand-600 disabled:opacity-60"
        >
          {copy.submit}
        </button>
      </div>
      {status === 'error' ? (
        <p role="alert" className="mt-2 text-sm text-red-700">{copy.error}</p>
      ) : null}
    </form>
  );
}
