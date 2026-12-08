import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { Footer } from '@/components/sections/footer';
import { getContent } from '@/content';
import { LX_SOFTWARE_URL, WHATSAPP_CHANNEL_URL } from '@/lib/site-config';

const INSTAGRAM_URL = 'https://www.instagram.com/studio_example';
const FACEBOOK_URL = 'https://www.facebook.com/studio_example';

describe('Footer', () => {
  const originalWhatsapp = process.env.NEXT_PUBLIC_WHATSAPP_URL;
  const originalEmail = process.env.NEXT_PUBLIC_EMAIL;
  const originalInstagram = process.env.NEXT_PUBLIC_INSTAGRAM_URL;
  const originalFacebook = process.env.NEXT_PUBLIC_FACEBOOK_URL;

  beforeEach(() => {
    process.env.NEXT_PUBLIC_WHATSAPP_URL = 'https://wa.me/85200000000';
    process.env.NEXT_PUBLIC_EMAIL = 'hello@example.com';
    process.env.NEXT_PUBLIC_INSTAGRAM_URL = INSTAGRAM_URL;
    process.env.NEXT_PUBLIC_FACEBOOK_URL = FACEBOOK_URL;
  });

  afterEach(() => {
    if (originalWhatsapp === undefined) {
      delete process.env.NEXT_PUBLIC_WHATSAPP_URL;
    } else {
      process.env.NEXT_PUBLIC_WHATSAPP_URL = originalWhatsapp;
    }
    if (originalEmail === undefined) {
      delete process.env.NEXT_PUBLIC_EMAIL;
    } else {
      process.env.NEXT_PUBLIC_EMAIL = originalEmail;
    }
    if (originalInstagram === undefined) {
      delete process.env.NEXT_PUBLIC_INSTAGRAM_URL;
    } else {
      process.env.NEXT_PUBLIC_INSTAGRAM_URL = originalInstagram;
    }
    if (originalFacebook === undefined) {
      delete process.env.NEXT_PUBLIC_FACEBOOK_URL;
    } else {
      process.env.NEXT_PUBLIC_FACEBOOK_URL = originalFacebook;
    }
  });

  function renderFooter(locale: 'en' | 'zh-HK' = 'en') {
    const content = getContent(locale).footer;
    render(<Footer locale={locale} content={content} newsletter={getContent(locale).newsletter} />);
    return content;
  }

  it('shows the logo without the LX Software tagline', () => {
    renderFooter();

    const logo = screen.getByRole('contentinfo').querySelector('img');
    expect(logo).toHaveAttribute('src', '/images/brand/siutindei-logo-stacked.svg');
    expect(logo).toHaveClass('w-20', 'justify-self-start', 'md:w-40', 'col-start-1', 'row-start-1');
    expect(logo?.parentElement).toHaveClass('grid', 'items-center');
    expect(screen.queryByText(/LX Software product/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Hong Kong, SAR/)).not.toBeInTheDocument();
    expect(
      screen.queryByText(/a sole proprietorship registered in Hong Kong/),
    ).not.toBeInTheDocument();
    expect(screen.getByText(/All rights reserved/)).toBeInTheDocument();
  });

  it('links LX Software to the company site', () => {
    renderFooter();

    const link = screen.getByRole('link', { name: 'LX Software' });
    expect(link).toHaveAttribute('href', LX_SOFTWARE_URL);
    expect(link).toHaveAttribute('href', 'https://www.lx-software.com');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noreferrer noopener');
    expect(link).toHaveClass('link-underlined');
    expect(screen.getByText(/All rights reserved/)).toHaveTextContent(
      /© \d{4} LX Software\. All rights reserved\./,
    );
  });

  it('links LX Software in the Chinese copyright line', () => {
    renderFooter('zh-HK');

    const link = screen.getByRole('link', { name: 'LX Software' });
    expect(link).toHaveAttribute('href', 'https://www.lx-software.com');
    expect(link).toHaveClass('link-underlined');
    expect(screen.getByText(/版權所有/)).toHaveTextContent(
      /© \d{4} LX Software。版權所有。/,
    );
  });

  it('drops the Chinese tagline as well', () => {
    renderFooter('zh-HK');

    expect(screen.queryByText(/香港特別行政區/)).not.toBeInTheDocument();
    expect(screen.queryByText(/於香港註冊的獨資企業/)).not.toBeInTheDocument();
    expect(screen.getByText(/版權所有/)).toBeInTheDocument();
  });

  it('turns email, WhatsApp, Instagram, and Facebook into icons', () => {
    renderFooter();

    const email = screen.getByRole('link', { name: 'Email hello@example.com' });
    const whatsapp = screen.getByRole('link', { name: /^WhatsApp/ });
    const instagram = screen.getByRole('link', { name: 'Instagram' });
    const facebook = screen.getByRole('link', { name: 'Facebook' });

    expect(email).toHaveAttribute('href', 'mailto:hello@example.com');
    expect(whatsapp).toHaveAttribute('href', 'https://wa.me/85200000000');
    expect(instagram).toHaveAttribute('href', INSTAGRAM_URL);
    expect(instagram).toHaveAttribute('target', '_blank');
    expect(facebook).toHaveAttribute('href', FACEBOOK_URL);
    expect(facebook).toHaveAttribute('target', '_blank');

    expect(email.querySelector('img')).toHaveAttribute('src', '/images/contact/email.svg');
    expect(whatsapp.querySelector('img')).toHaveAttribute('src', '/images/contact/whatsapp.svg');
    expect(instagram.querySelector('img')).toHaveAttribute('src', '/images/contact/instagram.svg');
    expect(facebook.querySelector('img')).toHaveAttribute('src', '/images/contact/facebook.svg');
    for (const link of [email, whatsapp, instagram, facebook]) {
      expect(link.querySelector('img')).toHaveClass('h-9', 'w-9');
    }

    expect(screen.queryByText('hello@example.com')).not.toBeInTheDocument();
    expect(screen.queryByText(/\+852/)).not.toBeInTheDocument();

    const icons = email.parentElement;
    expect(icons).toHaveClass(
      'flex',
      'flex-wrap',
      'justify-end',
      'col-start-2',
      'row-start-1',
      'md:justify-center',
    );
    expect(email.closest('div')).toBe(whatsapp.closest('div'));
    expect(icons).toContainElement(instagram);
    expect(icons).toContainElement(facebook);
    for (const link of [email, whatsapp, instagram, facebook]) {
      expect(link).toHaveClass('inline-flex', 'h-11', 'w-11');
    }

    const logo = screen.getByRole('contentinfo').querySelector('img');
    expect(icons?.parentElement).toBe(logo?.parentElement);
    expect(screen.queryByText('Contact', { selector: 'p' })).not.toBeInTheDocument();
  });

  it('uses the Chinese email label on the icon', () => {
    renderFooter('zh-HK');

    expect(screen.getByRole('link', { name: '電郵 hello@example.com' })).toBeInTheDocument();
    expect(screen.queryByText('聯絡我們', { selector: 'p' })).not.toBeInTheDocument();
  });

  it('omits Instagram when no profile is configured', () => {
    delete process.env.NEXT_PUBLIC_INSTAGRAM_URL;
    renderFooter();

    expect(screen.queryByRole('link', { name: 'Instagram' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Facebook' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Email hello@example.com' })).toBeInTheDocument();
  });

  it('omits Facebook when no profile is configured', () => {
    delete process.env.NEXT_PUBLIC_FACEBOOK_URL;
    renderFooter();

    expect(screen.queryByRole('link', { name: 'Facebook' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Instagram' })).toBeInTheDocument();
  });

  it('puts the link columns side by side and centers the copyright', () => {
    const content = renderFooter();

    const logo = screen.getByRole('contentinfo').querySelector('img');
    const columns = screen.getByText(content.columns[0].title, { selector: 'p' }).parentElement
      ?.parentElement;
    expect(columns).toHaveClass(
      'grid',
      'grid-cols-2',
      'col-span-2',
      'row-start-2',
      'md:col-start-3',
      'md:justify-self-end',
    );
    expect(columns?.parentElement).toBe(logo?.parentElement);
    expect(screen.queryByText('Contact', { selector: 'p' })).not.toBeInTheDocument();

    for (const column of content.columns) {
      const heading = screen.getByText(column.title, { selector: 'p' });
      expect(heading.parentElement).not.toHaveClass('col-span-2');
      expect(heading.parentElement?.parentElement).toBe(columns);
    }

    expect(screen.getByText(/All rights reserved/)).toHaveClass('text-center');
  });

  it('gives each link its own tap area on phones', () => {
    const content = renderFooter();

    const iconLinks = [
      screen.getByRole('link', { name: 'Email hello@example.com' }),
      screen.getByRole('link', { name: /^WhatsApp/ }),
      screen.getByRole('link', { name: 'Instagram' }),
      screen.getByRole('link', { name: 'Facebook' }),
    ];
    for (const link of iconLinks) {
      expect(link).toHaveClass('h-11', 'w-11');
    }

    const textLinks = content.columns.flatMap((column) =>
      column.links.map((link) => screen.getByRole('link', { name: link.label })),
    );
    for (const link of textLinks) {
      expect(link).toHaveClass('inline-block', 'py-1.5', 'md:py-0');
    }
  });

  it('links the Thursday List to the WhatsApp channel and keeps the chat', () => {
    const content = renderFooter();

    const channel = screen.getByRole('link', {
      name: content.whatsappChannel.accessibleName,
    });
    expect(channel).toHaveAttribute('href', WHATSAPP_CHANNEL_URL);
    expect(channel).toHaveAttribute(
      'href',
      'https://whatsapp.com/channel/0029Vb9SOZPI1rcqDrHawb0k?utm_source=website&utm_medium=footer&utm_campaign=channel',
    );
    expect(channel).toHaveAttribute('target', '_blank');
    expect(channel).toHaveAttribute('rel', 'noreferrer noopener');
    expect(channel).toHaveTextContent('Thursday List');
    expect(channel).toHaveClass('inline-block', 'py-1.5', 'md:py-0', 'hover:underline');

    const support = screen.getByText(content.columns[1].title, { selector: 'p' }).parentElement;
    expect(support).toContainElement(channel);

    const chat = screen.getByRole('link', { name: /^WhatsApp/ });
    expect(chat).toHaveAttribute('href', 'https://wa.me/85200000000');
    expect(chat).not.toBe(channel);
  });

  it('uses the Chinese label on the WhatsApp channel', () => {
    const content = renderFooter('zh-HK');

    const channel = screen.getByRole('link', {
      name: 'Siu Tin Dei 小天地 on WhatsApp',
    });
    expect(channel).toHaveTextContent('星期四清單');
    expect(channel).toHaveAttribute('href', WHATSAPP_CHANNEL_URL);
    expect(channel).toHaveAttribute('target', '_blank');
    expect(channel).toHaveAttribute('rel', 'noreferrer noopener');

    const support = screen.getByText(content.columns[1].title, { selector: 'p' }).parentElement;
    expect(support).toContainElement(channel);
    expect(screen.getByRole('link', { name: /^WhatsApp/ })).toHaveAttribute(
      'href',
      'https://wa.me/85200000000',
    );
  });

  it('uses compact vertical padding on phones', () => {
    renderFooter();

    const copyright = screen.getByText(/All rights reserved/);
    expect(copyright.parentElement).toHaveClass('py-6', 'sm:py-12');
  });
});
