/** Product mailbox for organisers. Corrections use the site contact address. */
export const CLAIM_EMAIL = 'partnerships@siutindei.com';

/** The address a parent forwards, tagged so a share can be counted. */
export function taggedShareUrl(pageUrl: string): string {
  const url = new URL(pageUrl);
  url.searchParams.set('utm_source', 'whatsapp');
  url.searchParams.set('utm_medium', 'share');
  return url.toString();
}

/** `wa.me` with the page title and the tagged address. No phone number: the parent picks the chat. */
export function whatsappShareHref(title: string, pageUrl: string): string {
  const text = `${title.trim()}\n${taggedShareUrl(pageUrl)}`;
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

function mailto(address: string, subject: string, body: string): string {
  return `mailto:${address}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

/** "Something wrong?" Opens the founder's mailbox with the listing named. */
export function correctionMailto(
  email: string,
  listingName: string,
  listingId: string,
): string {
  return mailto(
    email,
    `Correction: ${listingName}`,
    `Listing: ${listingName}\nId: ${listingId}\n\nWhat should change:\n`,
  );
}

/** "Run this place?" Opens the partnerships mailbox. */
export function claimMailto(
  listingName: string,
  organiserName: string,
  listingId: string,
): string {
  return mailto(
    CLAIM_EMAIL,
    `I run ${organiserName}`,
    `Listing: ${listingName}\nOrganiser: ${organiserName}\nId: ${listingId}\n\n`,
  );
}
