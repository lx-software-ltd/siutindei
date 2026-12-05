import { whatsappShareHref } from '@/lib/share-links';

interface WhatsAppShareLinkProps {
  readonly title: string;
  readonly pageUrl: string;
  readonly label: string;
  readonly className?: string;
}

/** A link that opens WhatsApp with the page title and a tagged address. */
export function WhatsAppShareLink({
  title,
  pageUrl,
  label,
  className = '',
}: WhatsAppShareLinkProps) {
  return (
    <a
      href={whatsappShareHref(title, pageUrl)}
      target="_blank"
      rel="noreferrer noopener"
      className={
        'link-unadorned inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border ' +
        'border-ink-900/15 bg-white px-4 text-sm font-semibold text-ink-900 ' +
        `transition hover:bg-brand-50 ${className}`
      }
    >
      {label}
    </a>
  );
}
