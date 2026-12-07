import { StaticLocaleRedirect } from '@/components/shared/static-locale-redirect';
import { DEFAULT_LOCALE } from '@/content/locales';
import { localizePath } from '@/lib/locale-routing';

interface UnprefixedRedirectProps {
  readonly path: string;
  readonly label: string;
}

/** Root page that sends `/classes` to `/en/classes` before the edge redirect runs. */
export function UnprefixedRedirect({ path, label }: UnprefixedRedirectProps) {
  return (
    <StaticLocaleRedirect
      href={localizePath(path, DEFAULT_LOCALE)}
      message={`Redirecting to the English ${label} page…`}
      linkLabel={`Continue to ${label}`}
    />
  );
}
