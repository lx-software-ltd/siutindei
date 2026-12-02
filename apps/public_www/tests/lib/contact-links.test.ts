import { describe, expect, it } from 'vitest';

import { contactLinks, formatPhone, safeWebUrl } from '@/lib/activities/contact-links';
import type { ReferralCopy } from '@/lib/activities/outbound-referral';
import type { OrganizationContact } from '@/lib/activities/types';

const REFERRAL: ReferralCopy = {
  whatsappIntro: 'Hi, I found you on Siu Tin Dei (siutindei.com).',
  emailSubject: 'From Siu Tin Dei (siutindei.com)',
};
const CHINESE: ReferralCopy = {
  whatsappIntro: '你好，我在小天地 Siu Tin Dei（siutindei.com）看到你們。',
  emailSubject: '來自小天地 Siu Tin Dei（siutindei.com）',
};

const EMPTY: OrganizationContact = {
  website: null,
  email: null,
  phoneCountryCode: null,
  phoneNumber: null,
  whatsapp: null,
  facebook: null,
  instagram: null,
  tiktok: null,
  twitter: null,
  xiaohongshu: null,
  wechat: null,
};

describe('contactLinks', () => {
  it('turns handles into profile links and keeps URLs', () => {
    const links = contactLinks(
      {
        ...EMPTY,
        website: 'studio.example',
        instagram: '@studio_example',
        facebook: 'https://facebook.com/studio.example',
        wechat: 'studio-wechat',
      },
      REFERRAL,
    );
    expect(links.map((link) => [link.kind, link.href, link.text])).toEqual([
      [
        'website',
        'https://studio.example/?utm_source=siutindei&utm_medium=referral',
        'studio.example',
      ],
      ['instagram', 'https://www.instagram.com/studio_example', '@studio_example'],
      ['facebook', 'https://facebook.com/studio.example', 'facebook.com/studio.example'],
      ['wechat', null, 'studio-wechat'],
    ]);
  });

  it('formats a Hong Kong phone and WhatsApp number', () => {
    const links = contactLinks(
      {
        ...EMPTY,
        phoneCountryCode: 'HK',
        phoneNumber: '91234567',
        whatsapp: '91234567',
      },
      REFERRAL,
    );
    expect(links.map((link) => [link.kind, link.text])).toEqual([
      ['phone', '+852 9123 4567'],
      ['whatsapp', 'WhatsApp'],
    ]);
    expect(links[0]?.href).toBe('tel:+85291234567');
    const whatsapp = new URL(links[1]?.href ?? '');
    expect(whatsapp.searchParams.get('text')).toBe(REFERRAL.whatsappIntro);
    expect(whatsapp.searchParams.has('utm_source')).toBe(false);
  });

  it('uses the supplied email subject and WhatsApp line', () => {
    const links = contactLinks(
      {
        ...EMPTY,
        email: 'hello@studio.example',
        phoneCountryCode: 'HK',
        whatsapp: '91234567',
      },
      CHINESE,
    );
    const email = links.find((link) => link.kind === 'email');
    const whatsapp = links.find((link) => link.kind === 'whatsapp');
    expect(new URL(email?.href ?? '').searchParams.get('subject')).toBe(CHINESE.emailSubject);
    expect(new URL(whatsapp?.href ?? '').searchParams.get('text')).toBe(CHINESE.whatsappIntro);
    expect(email?.text).toBe('hello@studio.example');
  });

  it('drops unsafe or malformed values', () => {
    expect(safeWebUrl('javascript:alert(1)')).toBeNull();
    expect(
      contactLinks({ ...EMPTY, website: 'javascript:alert(1)', email: 'not-an-email' }, REFERRAL),
    ).toEqual([]);
    expect(
      contactLinks(
        { ...EMPTY, email: 'hello@x.com?cc=other@y.com' },
        REFERRAL,
      ),
    ).toEqual([]);
    expect(contactLinks({ ...EMPTY, email: 'a#b@x.com' }, REFERRAL)).toEqual([]);
    expect(contactLinks(null, REFERRAL)).toEqual([]);
  });

  it('keeps national digits when the country is unknown', () => {
    expect(formatPhone(null, '2345 6789')).toEqual({ display: '2345 6789', e164: null });
  });
});
