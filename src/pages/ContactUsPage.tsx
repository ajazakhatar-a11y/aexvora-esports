import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Copy,
  ExternalLink,
  HelpCircle,
  Instagram,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  Send,
  Target,
  Youtube,
} from 'lucide-react';
import { useToast } from '../context/ToastContext';
import {
  buildDefaultContactSettings,
  getContactSettings,
} from '../services/contactService';
import { ContactSettings } from '../types';

export const ContactUsPage: React.FC = () => {
  const { showToast } = useToast();
  const [settings, setSettings] = useState<ContactSettings>(buildDefaultContactSettings());
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const data = await getContactSettings();
        if (active) setSettings(data);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const handleCopy = async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      showToast(`${label} copied.`, 'success');
    } catch {
      showToast(`Could not copy ${label.toLowerCase()}.`, 'error');
    }
  };

  const socialChannels = [
    {
      key: 'telegram',
      label: 'Telegram',
      url: settings.telegramUrl,
      icon: Send,
      iconBg: 'bg-sky-50 text-sky-600',
    },
    {
      key: 'whatsapp',
      label: 'WhatsApp',
      url: settings.whatsappUrl,
      icon: MessageCircle,
      iconBg: 'bg-emerald-50 text-emerald-600',
    },
    {
      key: 'instagram',
      label: 'Instagram',
      url: settings.instagramUrl,
      icon: Instagram,
      iconBg: 'bg-pink-50 text-pink-600',
    },
    {
      key: 'youtube',
      label: 'YouTube',
      url: settings.youtubeUrl,
      icon: Youtube,
      iconBg: 'bg-rose-50 text-rose-600',
    },
  ] as const;

  return (
    <div className="max-w-4xl mx-auto space-y-5">
      {/* Header */}
      <div className="cz-hero-navy relative overflow-hidden rounded-2xl p-6 text-white">
        <div className="absolute inset-x-0 top-0 h-[3px] cz-rainbow-bar" />
        <p className="text-[11px] font-mono font-bold uppercase tracking-widest text-[#7DD3FC]">
          CLUTCHZONE · Community &amp; Support
        </p>
        <h2 className="font-display text-3xl font-extrabold text-white mt-1">
          Contact Us
        </h2>
        <p className="text-sm text-sky-100/85 mt-1">
          Reach our official team for tournament assistance, payout queries, or community updates.
        </p>
      </div>

      {/* Section A: Our Mission */}
      <section className="cz-glass relative overflow-hidden rounded-2xl p-6 shadow-sm space-y-3">
        <div className="absolute inset-x-0 top-0 h-1 cz-rainbow-bar" />
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#2563EB] to-[#4F46E5] text-white flex items-center justify-center shrink-0 shadow-sm">
            <Target className="w-5 h-5" />
          </div>
          <h3 className="font-display text-xl font-bold text-[#0F1D35]">Our Mission</h3>
        </div>
        {loading ? (
          <div className="h-12 rounded-xl bg-[#E0E7FF]/60 animate-pulse" />
        ) : (
          <p className="text-sm text-[#334155] leading-relaxed">{settings.missionText}</p>
        )}
      </section>

      {/* Section B: Contact Us */}
      <section className="cz-glass relative overflow-hidden rounded-2xl p-6 shadow-sm space-y-5">
        <div className="absolute inset-x-0 top-0 h-1 cz-rainbow-bar" />
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#2563EB] to-[#7C3AED] text-white flex items-center justify-center shrink-0 shadow-sm">
            <Mail className="w-5 h-5" />
          </div>
          <h3 className="font-display text-xl font-bold text-[#0F1D35]">Contact Us</h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Email ID */}
          <div className="bg-[#F4F7FF] border border-[#4F46E5]/18 rounded-xl p-4 space-y-2">
            <div className="flex items-center gap-2 text-xs font-bold text-[#2563EB] uppercase tracking-wider">
              <Mail className="w-3.5 h-3.5" />
              Email ID
            </div>
            <p className="text-sm font-mono font-bold text-[#0F1D35] break-all">
              {settings.email}
            </p>
            <div className="flex items-center gap-2 pt-1">
              <a
                href={`mailto:${settings.email}`}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg cz-grad-brand text-white text-xs font-bold hover:opacity-95 transition-all shadow-sm"
              >
                <Mail className="w-3.5 h-3.5" />
                Send Email
              </a>
              <button
                type="button"
                onClick={() => handleCopy(settings.email, 'Email address')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-[#4F46E5]/20 text-[#0F1D35] text-xs font-semibold hover:bg-[#EEF2FF] transition-colors cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5 text-[#4F46E5]" />
                Copy
              </button>
            </div>
          </div>

          {/* Phone / Support ID */}
          <div className="bg-[#F4F7FF] border border-[#4F46E5]/18 rounded-xl p-4 space-y-2">
            <div className="flex items-center gap-2 text-xs font-bold text-[#4F46E5] uppercase tracking-wider">
              <Phone className="w-3.5 h-3.5" />
              Phone / Support ID
            </div>
            {settings.phone ? (
              <>
                <p className="text-sm font-mono font-bold text-[#0F1D35]">
                  {settings.phone}
                </p>
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => handleCopy(settings.phone, 'Support phone / ID')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-[#4F46E5]/20 text-[#0F1D35] text-xs font-semibold hover:bg-[#EEF2FF] transition-colors cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5 text-[#4F46E5]" />
                    Copy
                  </button>
                  <Link
                    to="/support"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg cz-grad-brand text-white text-xs font-bold hover:opacity-95 transition-all shadow-sm"
                  >
                    <HelpCircle className="w-3.5 h-3.5" />
                    Support Center
                  </Link>
                </div>
              </>
            ) : (
              <>
                <p className="text-sm text-[#475569]">
                  No phone number listed yet. Open a ticket for fast in-app assistance.
                </p>
                <div className="pt-1">
                  <Link
                    to="/support"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg cz-grad-brand text-white text-xs font-bold hover:opacity-95 transition-all shadow-sm"
                  >
                    <HelpCircle className="w-3.5 h-3.5" />
                    Open Support Ticket
                  </Link>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Social Links — Telegram, WhatsApp, Instagram, YouTube */}
        <div className="space-y-3 pt-1">
          <p className="text-xs font-bold text-[#475569] uppercase tracking-wider">
            Official Social Channels
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
            {socialChannels.map(({ key, label, url, icon: Icon, iconBg }) => {
              const configured = Boolean(url && url.startsWith('https://'));
              if (configured) {
                return (
                  <a
                    key={key}
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="cz-glass rounded-xl px-2.5 sm:px-3.5 py-2.5 sm:py-3 min-h-[48px] flex items-center justify-between gap-1.5 sm:gap-2 text-xs font-extrabold text-[#0F1D35] hover:border-[#4F46E5]/35 hover:-translate-y-0.5 transition-all"
                  >
                    <span className="inline-flex items-center gap-2 min-w-0">
                      <span className={`w-6 h-6 sm:w-7 sm:h-7 rounded-lg flex items-center justify-center shrink-0 ${iconBg}`}>
                        <Icon className="w-3.5 h-3.5" />
                      </span>
                      <span className="whitespace-nowrap">{label}</span>
                    </span>
                    <ExternalLink className="hidden sm:block w-3.5 h-3.5 shrink-0 text-[#64748B]" />
                  </a>
                );
              }
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() =>
                    showToast(`${label} link has not been configured yet.`, 'info')
                  }
                  className="cz-glass rounded-xl px-2.5 sm:px-3.5 py-2.5 sm:py-3 min-h-[48px] flex items-center gap-2 text-xs font-extrabold text-[#0F1D35] opacity-85 hover:opacity-100 hover:border-[#4F46E5]/30 transition-all cursor-pointer"
                >
                  <span className={`w-6 h-6 sm:w-7 sm:h-7 rounded-lg flex items-center justify-center shrink-0 ${iconBg}`}>
                    <Icon className="w-3.5 h-3.5" />
                  </span>
                  <span className="whitespace-nowrap">{label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Section C: Our Address */}
      <section className="cz-glass relative overflow-hidden rounded-2xl p-6 shadow-sm space-y-2.5">
        <div className="absolute inset-x-0 top-0 h-1 cz-rainbow-bar" />
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#4F46E5] to-[#7C3AED] text-white flex items-center justify-center shrink-0 shadow-sm">
            <MapPin className="w-5 h-5" />
          </div>
          <h3 className="font-display text-xl font-bold text-[#0F1D35]">Our Address</h3>
        </div>
        <p className="text-sm font-extrabold text-[#0F1D35] tracking-wider pl-12">
          {settings.address || 'INDIA'}
        </p>
      </section>
    </div>
  );
};
