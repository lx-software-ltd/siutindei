import { SubscribeForm } from '@/components/shared/subscribe-form';
import type { Locale } from '@/content/locales';
import type { SiteContent } from '@/content/types';
import { isOpenNeighbourhood, neighbourhoodsForOpenPage } from '@/lib/activities/open-areas';
import { labelForLocale } from '@/lib/home-wizard/choices';

interface AreaWaitlistProps {
  readonly locale: Locale;
  readonly content: SiteContent;
  /** The open-area links already use this id when they are on the page. */
  readonly anchor?: boolean;
}

/** Closed neighbourhoods can still be requested. Open areas are linked above. */
export function AreaWaitlist({ locale, content, anchor = false }: AreaWaitlistProps) {
  const closed = neighbourhoodsForOpenPage().filter((item) => !isOpenNeighbourhood(item.id));
  if (closed.length === 0) {
    return null;
  }
  return (
    <section id={anchor ? 'areas' : undefined} className="mx-auto max-w-6xl px-4 pb-14 sm:px-6 lg:px-8">
      <h2 className="text-xl font-semibold text-ink-900">{content.directory.waitlistHeading}</h2>
      <div className="mt-3 max-w-xl">
        <SubscribeForm
          list="parents"
          lang={locale}
          hideLabel
          copy={{
            ...content.newsletter,
            hint: content.directory.waitlistHint,
          }}
          neighbourhoods={closed.map((item) => ({
            id: item.id,
            label: labelForLocale(item.labels, locale),
          }))}
        />
      </div>
    </section>
  );
}
