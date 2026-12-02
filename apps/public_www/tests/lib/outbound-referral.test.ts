import { describe, expect, it } from 'vitest';

import { externalAnchorProps, referOutboundHref } from '@/lib/activities/outbound-referral';

const ENGLISH_INTRO = 'Hi, I found you on Siu Tin Dei (siutindei.com).';
const CHINESE_INTRO = '你好，我在小天地 Siu Tin Dei（siutindei.com）看到你們。';

describe('referOutboundHref', () => {
  it('adds a website referral and keeps the path, query, and hash', () => {
    expect(referOutboundHref('https://studio.example/book?class=1#fees', 'en')).toBe(
      'https://studio.example/book?class=1&utm_source=siutindei&utm_medium=referral#fees',
    );
  });

  it('leaves a website that already names a source', () => {
    const href = 'https://studio.example/class?UTM_SOURCE=poster&id=1';
    expect(referOutboundHref(href, 'en')).toBe(href);
  });

  it('leaves a signed website url so the signature still matches', () => {
    const href = 'https://files.example/brochure.pdf?sig=abc&expires=1';
    expect(referOutboundHref(href, 'en')).toBe(href);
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
      expect(referOutboundHref(href, 'en')).toBe(href);
    }
  });

  it('adds a referral to a booking page stored in place of a social handle', () => {
    expect(referOutboundHref('https://linktr.ee/studio', 'en')).toBe(
      'https://linktr.ee/studio?utm_source=siutindei&utm_medium=referral',
    );
  });

  it('prefills an English WhatsApp line and does not add campaign parameters', () => {
    const href = referOutboundHref('https://wa.me/85291234567', 'en');
    const url = new URL(href);
    expect(url.searchParams.get('text')).toBe(ENGLISH_INTRO);
    expect(url.searchParams.has('utm_source')).toBe(false);
    expect(href).not.toContain('+');
  });

  it('puts the referral ahead of a message the organiser already wrote', () => {
    const href = referOutboundHref('https://wa.me/85291234567?text=Book%20now', 'en');
    expect(new URL(href).searchParams.get('text')).toBe(`${ENGLISH_INTRO}\nBook now`);
  });

  it('does not write the referral twice', () => {
    const once = referOutboundHref('https://wa.me/85291234567', 'en');
    expect(referOutboundHref(once, 'en')).toBe(once);
    const site = referOutboundHref('https://studio.example/', 'en');
    expect(referOutboundHref(site, 'en')).toBe(site);
  });

  it('treats a lookalike host as a message that still needs the referral', () => {
    const href = referOutboundHref(
      'https://wa.me/85291234567?text=See%20notsiutindei.com.evil',
      'en',
    );
    expect(new URL(href).searchParams.get('text')).toBe(
      `${ENGLISH_INTRO}\nSee notsiutindei.com.evil`,
    );
    const named = referOutboundHref(
      'https://wa.me/85291234567?text=See%20www.siutindei.com',
      'en',
    );
    expect(named).toBe('https://wa.me/85291234567?text=See%20www.siutindei.com');
  });

  it('names the site in Chinese for a Hong Kong WhatsApp and email', () => {
    const whatsapp = referOutboundHref('https://api.whatsapp.com/send?phone=85291234567', 'zh-HK');
    expect(new URL(whatsapp).searchParams.get('text')).toBe(CHINESE_INTRO);
    const email = referOutboundHref('mailto:hello@studio.example', 'zh-HK');
    expect(new URL(email).searchParams.get('subject')).toBe(
      '來自小天地 Siu Tin Dei（siutindei.com）',
    );
  });

  it('sets an email subject and keeps a body the organiser already set', () => {
    const href = referOutboundHref('mailto:hello@studio.example?body=Hello%20there', 'en');
    const url = new URL(href);
    expect(url.searchParams.get('subject')).toBe('From Siu Tin Dei (siutindei.com)');
    expect(url.searchParams.get('body')).toBe('Hello there');
    expect(referOutboundHref(href, 'en')).toBe(href);
  });

  it('leaves a phone number and an unsafe href unchanged', () => {
    expect(referOutboundHref('tel:+85291234567', 'en')).toBe('tel:+85291234567');
    expect(referOutboundHref('javascript:alert(1)', 'en')).toBe('javascript:alert(1)');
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
