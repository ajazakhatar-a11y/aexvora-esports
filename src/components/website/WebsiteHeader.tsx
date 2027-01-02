import React, { useEffect, useState } from 'react';
import { Menu, X } from 'lucide-react';
import { APP_ICON_URL, SITE_CONFIG, WEBSITE_MEDIA } from '../../config/siteConfig';
import { ApkDownloadButton } from './ApkDownloadButton';

const NAV_ITEMS = [
  { label: 'Home', href: '#home' },
  { label: 'About App', href: '#about' },
  { label: 'Features', href: '#features' },
  { label: 'Contact', href: '#contact' },
] as const;

export const WebsiteHeader: React.FC = () => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [iconFailed, setIconFailed] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [menuOpen]);

  return (
    <header
      className={`sticky top-0 z-40 w-full transition-colors duration-200 ${
        scrolled
          ? 'bg-[#080D19]/92 backdrop-blur-xl border-b border-[#00D5FF]/15 shadow-[0_10px_30px_-18px_rgba(0,0,0,0.9)]'
          : 'bg-[#080D19]/75 backdrop-blur-md border-b border-white/8'
      }`}
    >
      <div className="max-w-6xl mx-auto h-16 px-4 sm:px-6 flex items-center justify-between gap-4 md:gap-8">
        {/* Zone 1: Single-line brand mark */}
        <a
          href="#home"
          onClick={() => setMenuOpen(false)}
          className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00D5FF] rounded-lg"
        >
          {!iconFailed ? (
            <img
              src={APP_ICON_URL || WEBSITE_MEDIA.appIconFallback}
              alt={`${SITE_CONFIG.APP_NAME} emblem`}
              referrerPolicy="no-referrer"
              onError={() => setIconFailed(true)}
              className="w-8 h-8 rounded-lg object-cover border border-[#00D5FF]/25 shrink-0"
            />
          ) : (
            <span
              aria-hidden="true"
              className="w-8 h-8 rounded-lg bg-[#14213A] border border-[#00D5FF]/30 inline-flex items-center justify-center text-xs font-extrabold text-[#00D5FF] shrink-0"
            >
              CZ
            </span>
          )}
          <span className="font-display text-lg font-bold tracking-tight text-white">
            CLUTCH<span className="text-[#00D5FF]">ZONE</span>
          </span>
        </a>

        {/* Zone 2: Clean single-line text nav links */}
        <nav
          aria-label="Primary Navigation"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-[#A7B5CC]"
        >
          {NAV_ITEMS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="relative py-1 hover:text-white transition-colors whitespace-nowrap shrink-0 after:absolute after:left-0 after:right-0 after:bottom-0 after:h-[2px] after:scale-x-0 hover:after:scale-x-100 after:bg-[#00D5FF] after:origin-left after:transition-transform after:duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00D5FF] rounded-sm"
            >
              {item.label}
            </a>
          ))}
        </nav>

        {/* Zone 3: Single primary action (desktop) + mobile menu toggle */}
        <div className="flex items-center gap-2.5 shrink-0">
          <div className="hidden md:block">
            <ApkDownloadButton label="Download APK" size="sm" variant="compact" />
          </div>

          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-expanded={menuOpen}
            aria-controls="website-mobile-menu"
            aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="md:hidden inline-flex items-center justify-center w-11 h-11 rounded-xl bg-[#101A2C] border border-white/10 text-white hover:border-[#00D5FF]/40 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00D5FF]"
          >
            {menuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {menuOpen && (
        <div
          id="website-mobile-menu"
          className="md:hidden border-t border-white/10 bg-[#080D19]/98 backdrop-blur-xl px-4 py-4 space-y-3"
        >
          <nav aria-label="Mobile Navigation" className="flex flex-col space-y-1">
            {NAV_ITEMS.map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={() => setMenuOpen(false)}
                className="px-3 py-3 min-h-[44px] rounded-xl text-sm font-medium text-[#A7B5CC] hover:text-white hover:bg-[#101A2C] transition-colors flex items-center"
              >
                {item.label}
              </a>
            ))}
          </nav>
          <div className="pt-2 border-t border-white/10">
            <ApkDownloadButton
              label="Download APK"
              size="md"
              className="w-full"
              onClick={() => setMenuOpen(false)}
            />
          </div>
        </div>
      )}
    </header>
  );
};
