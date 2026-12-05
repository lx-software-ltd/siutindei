import enContent from '@/content/en.json';
import type { Locale } from '@/content/locales';
import zhHKContent from '@/content/zh-HK.json';

import { listingVariants } from './group-listings';
import type { ActivityListing, ListingKind, SearchPricing } from './types';

const FREE_LABEL = {
  en: enContent.activitiesPage.freePriceLabel,
  'zh-HK': zhHKContent.activitiesPage.freePriceLabel,
} as const;

const SUFFIXES: Record<string, { readonly en: string; readonly zh: string }> = {
  per_class: { en: ' / class', zh: ' / 堂' },
  per_sessions: { en: ' / term', zh: ' / 期' },
  per_hour: { en: ' / hr', zh: ' / 小時' },
  per_day: { en: ' / day', zh: ' / 天' },
  per_month: { en: ' / month', zh: ' / 月' },
  per_year: { en: ' / year', zh: ' / 年' },
};

function freeLabel(locale: Locale): string {
  return FREE_LABEL[locale];
}

export function formatMoney(
  locale: Locale,
  amount: number,
  currency: string,
  digits = 0,
): string {
  return new Intl.NumberFormat(locale === 'zh-HK' ? 'zh-HK' : 'en-HK', {
    style: 'currency',
    currency: currency.toUpperCase(),
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(amount);
}

/**
 * Currency, or "Free" when the amount is exactly 0.
 * A positive amount that would round to HK$0 keeps two decimal places.
 */
export function formatDisplayedAmount(
  locale: Locale,
  amount: number,
  currency: string,
  digits = 0,
): string {
  if (amount === 0) {
    return freeLabel(locale);
  }
  const fractionDigits = digits === 0 && Math.abs(amount) < 0.5 ? 2 : digits;
  return formatMoney(locale, amount, currency, fractionDigits);
}

function formatPlain(locale: Locale, amount: number, digits: number): string {
  return new Intl.NumberFormat(locale === 'zh-HK' ? 'zh-HK' : 'en-HK', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(amount);
}

/** A free type, or an amount of exactly 0. Same rule as the free collection page. */
function priceIsFree(pricing: SearchPricing): boolean {
  if (pricing.pricingType === 'free') {
    return true;
  }
  const high = pricing.amountMax;
  const top = high != null && high > pricing.amount ? high : pricing.amount;
  return pricing.amount === 0 && top === 0;
}

function formatAmountSpan(locale: Locale, pricing: SearchPricing): string {
  const high = pricing.amountMax;
  if (high == null || high <= pricing.amount) {
    return formatDisplayedAmount(locale, pricing.amount, pricing.currency);
  }
  const digits = formatPlain(locale, pricing.amount, 0) === formatPlain(locale, high, 0) ? 2 : 0;
  if (pricing.amount === 0) {
    return `${freeLabel(locale)}–${formatMoney(locale, high, pricing.currency, digits)}`;
  }
  const lowText = formatDisplayedAmount(locale, pricing.amount, pricing.currency, digits);
  return `${lowText}–${formatPlain(locale, high, digits)}`;
}

/**
 * Price of one class, the same rule the search API sorts and filters by.
 * Only a class has one: a day camp or a kindergarten fee is not a class price.
 */
export function classPriceEquivalent(
  pricing: SearchPricing | null,
  kind: ListingKind = 'class',
): number | null {
  if (!pricing || kind !== 'class') {
    return null;
  }
  switch (pricing.pricingType) {
    case 'free':
      return 0;
    case 'per_class':
    case 'per_hour':
      return pricing.amount;
    case 'per_sessions':
      return pricing.sessionsCount && pricing.sessionsCount > 0
        ? pricing.amount / pricing.sessionsCount
        : null;
    default:
      return null;
  }
}

export function formatPricing(locale: Locale, pricing: SearchPricing): string {
  if (priceIsFree(pricing)) {
    return freeLabel(locale);
  }
  const amount = formatAmountSpan(locale, pricing);
  if (
    pricing.pricingType === 'per_sessions' &&
    pricing.sessionsCount &&
    pricing.sessionsCount > 0
  ) {
    return locale === 'zh-HK'
      ? `${amount} / ${pricing.sessionsCount}堂`
      : `${amount} / ${pricing.sessionsCount} classes`;
  }
  const suffix = SUFFIXES[pricing.pricingType];
  if (!suffix) {
    return amount;
  }
  return `${amount}${locale === 'zh-HK' ? suffix.zh : suffix.en}`;
}

/** "HK$200 per class" for a term price, or null when it adds nothing. */
export function formatClassEquivalent(
  locale: Locale,
  pricing: SearchPricing,
  kind: ListingKind = 'class',
): string | null {
  if (pricing.pricingType !== 'per_sessions') {
    return null;
  }
  const perClass = classPriceEquivalent(pricing, kind);
  if (perClass === null || perClass === 0) {
    return null;
  }
  const digits = Math.abs(perClass) < 0.5 ? 2 : 0;
  const amount = formatMoney(
    locale,
    digits === 0 ? Math.round(perClass) : perClass,
    pricing.currency,
    digits,
  );
  return locale === 'zh-HK' ? `約每堂 ${amount}` : `About ${amount} per class`;
}

function pricingKey(pricing: SearchPricing): string {
  return `${pricing.pricingType}:${pricing.amount}:${pricing.amountMax ?? ''}:${pricing.currency}:${pricing.sessionsCount ?? ''}`;
}

function comparablePrice(pricing: SearchPricing, kind: ListingKind): number {
  if (kind !== 'class') {
    return pricing.pricingType === 'free' ? 0 : pricing.amount;
  }
  return classPriceEquivalent(pricing, kind) ?? Number.POSITIVE_INFINITY;
}

/** Distinct prices across the rows of a listing, cheapest per class first. */
export function listingPrices(listing: ActivityListing): readonly SearchPricing[] {
  const byKey = new Map<string, SearchPricing>();
  for (const variant of listingVariants(listing)) {
    if (variant.pricing && !byKey.has(pricingKey(variant.pricing))) {
      byKey.set(pricingKey(variant.pricing), variant.pricing);
    }
  }
  return [...byKey.values()].sort((left, right) => {
    const leftValue = comparablePrice(left, listing.activity.kind);
    const rightValue = comparablePrice(right, listing.activity.kind);
    return leftValue - rightValue;
  });
}

/** One price line for a card: the price, or "From ..." when rows differ. */
export function formatListingPriceSummary(
  locale: Locale,
  listing: ActivityListing,
): string | null {
  const prices = listingPrices(listing);
  const cheapest = prices[0];
  if (!cheapest) {
    return null;
  }
  const text = formatPricing(locale, cheapest);
  if (prices.length === 1) {
    return text;
  }
  const free = freeLabel(locale);
  if (text === free) {
    const dearest = formatPricing(locale, prices[prices.length - 1]);
    if (dearest === free || dearest.startsWith(`${free}–`)) {
      return dearest;
    }
    return locale === 'zh-HK' ? `${free} 至 ${dearest}` : `${free} to ${dearest}`;
  }
  if (text.startsWith(`${free}–`)) {
    return text;
  }
  return locale === 'zh-HK' ? `${text} 起` : `From ${text}`;
}
