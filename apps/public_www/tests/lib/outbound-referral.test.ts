import { describe, expect, it } from 'vitest';

import { externalAnchorProps, referOutboundHref, type ReferralCopy } from '@/lib/activities/outbound-referral';

const ENGLISH: ReferralCopy = {
  whatsappIntro: 'Hi, I found you on Siu Tin Dei (siutindei.com).',
  emailSubject: 'From Siu Tin Dei (siutindei.com)',
};
const CHINESE: ReferralCopy = {
  whatsappIntro: '你好，我在小天地 Siu Tin Dei（siutindei.com）看到你們。',
  emailSubject: '來自小天地 Siu Tin Dei（siutindei.com）',
};

describe('referOutboundHref', () => {
  it('adds a website referral and keeps the path, query, and hash', () => {
    expect(referOutboundHref('https://studio.example/book?class=1#fees', ENGLISH)).toBe(
      'https://studio.example/book?class=1&utm_source=siutindei&utm_medium=referral#fees',
    );
  });

  it('appends the campaign without rewriting the organiser query', () => {
    expect(referOutboundHref('https://studio.example/?a=b,c&flag', ENGLISH)).toBe(
      'https://studio.example/?a=b,c&flag&utm_source=siutindei&utm_medium=referral',
    );
    expect(referOutboundHref('https://studio.example/?q=a+b', ENGLISH)).toBe(
      'https://studio.example/?q=a+b&utm_source=siutindei&utm_medium=referral',
    );
  });

  it('leaves a website that already names a source', () => {
    const href = 'https://studio.example/class?UTM_SOURCE=poster&id=1';
    expect(referOutboundHref(href, ENGLISH)).toBe(href);
  });

  it('leaves a signed website url so the signature still matches', () => {
    const aws = 'https://files.example/brochure.pdf?sig=abc&expires=1';
    const gcs =
      'https://files.example/brochure.pdf?X-Goog-Algorithm=GOOG4-RSA-SHA256&X-Goog-Signature=abc';
    expect(referOutboundHref(aws, ENGLISH)).toBe(aws);
    expect(referOutboundHref(gcs, ENGLISH)).toBe(gcs);
  });

  it('leaves social, video, and our own hosts free of query parameters', () => {
    const hrefs = [
      'https://www.instagram.com/studio_example',
      'https://facebook.com/studio.example',
      'https://www.tiktok.com/@studio',
      'https://x.com/studio',
      'https://www.xiaohongshu.com/user/profile/abc',
      'https://www.youtube.com/@studio',
      'https://siutindei.com/en/',
      'https://chat.whatsapp.com/invite-code',
    ];
    for (const href of hrefs) {
      expect(referOutboundHref(href, ENGLISH)).toBe(href);
    }
  });

  it('adds a referral to a booking page stored in place of a social handle', () => {
    expect(referOutboundHref('https://linktr.ee/studio', ENGLISH)).toBe(
      'https://linktr.ee/studio?utm_source=siutindei&utm_medium=referral',
    );
  });

  it('prefills an English WhatsApp line and does not add campaign parameters', () => {
    const href = referOutboundHref('https://wa.me/85291234567', ENGLISH);
    const url = new URL(href);
    expect(url.searchParams.get('text')).toBe(ENGLISH.whatsappIntro);
    expect(url.searchParams.has('utm_source')).toBe(false);
    expect(href).not.toContain('+');
  });

  it('leaves a WhatsApp business short link as the business wrote it', () => {
    const href = 'https://wa.me/message/ABCDEF';
    expect(referOutboundHref(href, ENGLISH)).toBe(href);
  });

  it('puts the referral ahead of a message the organiser already wrote', () => {
    const href = referOutboundHref('https://wa.me/85291234567?text=Book%20now', ENGLISH);
    expect(new URL(href).searchParams.get('text')).toBe(`${ENGLISH.whatsappIntro}\nBook now`);
  });

  it('does not write the referral twice', () => {
    const once = referOutboundHref('https://wa.me/85291234567', ENGLISH);
    expect(referOutboundHref(once, ENGLISH)).toBe(once);
    const site = referOutboundHref('https://studio.example/', ENGLISH);
    expect(referOutboundHref(site, ENGLISH)).toBe(site);
  });

  it('treats a lookalike host as a message that still needs the referral', () => {
    const href = referOutboundHref(
      'https://wa.me/85291234567?text=See%20notsiutindei.com.evil',
      ENGLISH,
    );
    expect(new URL(href).searchParams.get('text')).toBe(
      `${ENGLISH.whatsappIntro}\nSee notsiutindei.com.evil`,
    );
    const named = referOutboundHref(
      'https://wa.me/85291234567?text=See%20www.siutindei.com',
      ENGLISH,
    );
    expect(named).toBe('https://wa.me/85291234567?text=See%20www.siutindei.com');
  });

  it('uses the supplied wording for a WhatsApp chat and an email', () => {
    const whatsapp = referOutboundHref('https://api.whatsapp.com/send?phone=85291234567', CHINESE);
    expect(new URL(whatsapp).searchParams.get('text')).toBe(CHINESE.whatsappIntro);
    expect(whatsapp).toContain('phone=85291234567');
    const email = referOutboundHref('mailto:hello@studio.example', CHINESE);
    expect(new URL(email).searchParams.get('subject')).toBe(CHINESE.emailSubject);
  });

  it('sets an email subject and keeps a body the organiser already set', () => {
    const href = referOutboundHref('mailto:hello@studio.example?body=Hello%20there', ENGLISH);
    const url = new URL(href);
    expect(url.searchParams.get('subject')).toBe(ENGLISH.emailSubject);
    expect(url.searchParams.get('body')).toBe('Hello there');
    expect(href).toContain('body=Hello%20there');
    expect(referOutboundHref(href, ENGLISH)).toBe(href);
  });

  it('leaves a phone number and an unsafe href unchanged', () => {
    expect(referOutboundHref('tel:+85291234567', ENGLISH)).toBe('tel:+85291234567');
    expect(referOutboundHref('javascript:alert(1)', ENGLISH)).toBe('javascript:alert(1)');
  });
});

describe('externalAnchorProps', () => {
  it('sends only the site origin on a web link', () => {
    expect(externalAnchorProps('https://studio.example/')).toEqual({
      target: '_blank',
      rel: 'noopener nofollow',
      referrerPolicy: 'strict-origin-when-cross-origin',
    });
  });

  it('leaves a phone and an email link in the same tab', () => {
    expect(externalAnchorProps('tel:+85291234567')).toEqual({});
    expect(externalAnchorProps('mailto:hello@studio.example')).toEqual({});
  });
});
