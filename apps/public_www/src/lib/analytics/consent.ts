export const ANALYTICS_CONSENT_STORAGE_KEY =
  'siutindei-analytics-consent';
export const ANALYTICS_CONSENT_GRANTED_EVENT =
  'siutindei-analytics-consent-granted';
export const ANALYTICS_CONSENT_DENIED_EVENT =
  'siutindei-analytics-consent-denied';
export const ANALYTICS_TRACK_EVENT = 'siutindei-analytics-event';

export function hasAnalyticsConsent(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }

  try {
    return (
      window.localStorage.getItem(ANALYTICS_CONSENT_STORAGE_KEY) ===
      'granted'
    );
  } catch {
    return false;
  }
}
