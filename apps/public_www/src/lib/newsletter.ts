/**
 * The board's public subscribe route. The HTTP API CORS list already
 * includes https://siutindei.com (PublicSiteOrigins default). A confirmation
 * email is sent before anyone is added.
 */
export const NEWSLETTER_SUBSCRIBE_URL =
  'https://api.lx-software.com/v1/public/newsletter/subscribe';

export const NEWSLETTER_API_ORIGIN = 'https://api.lx-software.com';

export type NewsletterList = 'parents' | 'providers';

export interface NewsletterSubscribeBody {
  readonly list: NewsletterList;
  readonly email: string;
  readonly lang: 'en' | 'zh-HK';
  readonly neighbourhood?: string;
}

export function newsletterSubscribeBody(input: NewsletterSubscribeBody): string {
  const body: Record<string, string> = {
    list: input.list,
    email: input.email.trim(),
    lang: input.lang,
  };
  const neighbourhood = input.neighbourhood?.trim() ?? '';
  if (neighbourhood !== '') {
    body.neighbourhood = neighbourhood;
  }
  return JSON.stringify(body);
}
