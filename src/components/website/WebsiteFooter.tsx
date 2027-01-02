import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ExternalLink, Mail } from 'lucide-react';
import {
  APP_ICON_URL,
  SITE_CONFIG,
  SUPPORT_EMAIL,
  WEBSITE_MEDIA,
  getConfiguredSocialLinks,
  isValidEmail,
} from '../../config/siteConfig';

export const WebsiteFooter: React.FC = () => {
  const [iconFailed, setIconFailed] = useState(false);
  const currentYear = new Date().getFullYear();
  const socialLinks = getConfiguredSocialLinks();
  const hasValidSupportEmail = isValidEmail(SUPPORT_EMAIL);

  return (
    <footer className="bg-[#080D19] border-t border-white/10 text-[#A7B5CC]">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12 space-y-10">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-8">
          {/* Brand Column */}
          <div className="md:col-span-5 space-y-3">
            <a href="#home" className="inline-flex items-center gap-2.5 whitespace-nowrap">
              {!iconFailed ? (
                <img
                  src={APP_ICON_URL || WEBSITE_MEDIA.appIconFallback}
                  alt={`${SITE_CONFIG.APP_NAME} icon`}
                  loading="lazy"
                  referrerPolicy="no-referrer"
                  onError={() => setIconFailed(true)}
                  className="w-8 h-8 rounded-lg object-cover border border-[#00D5FF]/25"
                />
              ) : (
                <span className="w-8 h-8 rounded-lg bg-[#14213A] border border-[#00D5FF]/30 inline-flex items-center justify-center text-xs font-extrabold text-[#00D5FF]">
                  CZ
                </span>
              )}
              <span className="font-display text-lg font-bold tracking-tight text-white">
                CLUTCH<span className="text-[#00D5FF]">ZONE</span>
              </span>
            </a>
            <p className="text-sm leading-relaxed max-w-sm">
              Dedicated download page for the CLUTCHZONE Free Fire esports tournament Android application.
            </p>
          </div>

          {/* Quick Links */}
          <div className="md:col-span-3 space-y-3">
            <h3 className="text-xs font-semibold text-white tracking-wide">Navigation</h3>
            <ul className="space-y-2 text-sm">
              <li>
                <a href="#home" className="hover:text-[#00D5FF] transition-colors">
                  Home
                </a>
              </li>
              <li>
                <a href="#about" className="hover:text-[#00D5FF] transition-colors">
                  About
                </a>
              </li>
              <li>
                <a href="#features" className="hover:text-[#00D5FF] transition-colors">
                  Features
                </a>
              </li>
              <li>
                <a href="#contact" className="hover:text-[#00D5FF] transition-colors">
                  Contact
                </a>
              </li>
            </ul>
          </div>

          {/* Legal & Support */}
          <div className="md:col-span-4 space-y-3">
            <h3 className="text-xs font-semibold text-white tracking-wide">Legal &amp; Support</h3>
            <ul className="space-y-2 text-sm">
              <li>
                <Link to="/privacy" className="hover:text-[#00D5FF] transition-colors">
                  Privacy Policy
                </Link>
              </li>
              <li>
                <Link to="/terms" className="hover:text-[#00D5FF] transition-colors">
                  Terms &amp; Conditions
                </Link>
              </li>
              <li className="pt-1">
                {hasValidSupportEmail ? (
                  <a
                    href={`mailto:${SUPPORT_EMAIL.trim()}`}
                    className="inline-flex items-center gap-2 text-sm text-white hover:text-[#00D5FF] transition-colors break-all"
                  >
                    <Mail className="w-4 h-4 text-[#00D5FF] shrink-0" aria-hidden="true" />
                    <span>{SUPPORT_EMAIL.trim()}</span>
                  </a>
                ) : (
                  <span className="inline-flex items-center gap-2 text-xs text-[#A7B5CC]">
                    <Mail className="w-3.5 h-3.5 text-[#00D5FF]/70 shrink-0" aria-hidden="true" />
                    <span>Support email pending configuration</span>
                  </span>
                )}
              </li>
            </ul>

            {socialLinks.length > 0 && (
              <div className="pt-3 flex flex-wrap gap-3">
                {socialLinks.map((social) => (
                  <a
                    key={social.key}
                    href={social.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#A7B5CC] hover:text-[#00D5FF] transition-colors"
                  >
                    <span>{social.label}</span>
                    <ExternalLink className="w-3 h-3" aria-hidden="true" />
                  </a>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Bottom Legal Line */}
        <div className="pt-6 border-t border-white/8 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <p>&copy; {currentYear} {SITE_CONFIG.APP_NAME}. All rights reserved.</p>
          <p className="text-[#A7B5CC]/80 max-w-xl sm:text-right">
            Official APK distribution site. Not affiliated with Google Play Store or third-party app stores. Free Fire is a trademark of its respective owner.
          </p>
        </div>
      </div>
    </footer>
  );
};
