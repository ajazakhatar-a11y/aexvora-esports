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
      iconBg: 'bg-[#0369A1]/30 border border-[#38BDF8]/30 text-[#7DD3FC]',
    },
    {
      key: 'whatsapp',
      label: 'WhatsApp',
      url: settings.whatsappUrl,
      icon: MessageCircle,
      iconBg: 'bg-[#0284C7]/25 border border-[#38BDF8]/30 text-[#BAE6FD]',
    },
    {
      key: 'instagram',
      label: 'Instagram',
      url: settings.instagramUrl,
      icon: Instagram,
      iconBg: 'bg-[#7F1D1D]/35 border border-[#F87171]/30 text-[#FCA5A5]',
    },
    {
      key: 'youtube',
      label: 'YouTube',
      url: settings.youtubeUrl,
      icon: Youtube,
      iconBg: 'bg-[#991B1B]/40 border border-[#F87171]/35 text-[#FECACA]',
    },
  ] as const;

  return (
    <div className="max-w-4xl mx-auto space-y-5">
      {/* Header */}
      <div>
        <h2 className="font-display text-2xl font-bold text-white">Contact Us</h2>
        <p className="text-xs text-slate-400 mt-0.5">
          Reach our official team for tournament help, payout queries, or community updates.
        </p>
      </div>

      {/* Mission */}
      <section className="relative overflow-hidden cz-glow-card rounded-2xl p-5 space-y-2.5">
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[2px] cz-glow-line" />
        <div className="flex items-center gap-2.5">
          <Target className="w-4 h-4 text-[#38BDF8] shrink-0" />
          <h3 className="font-display text-lg font-bold text-white">Our Mission</h3>
        </div>
        {loading ? (
          <div className="h-10 rounded-lg bg-[#0B1730] animate-pulse" />
        ) : (
          <p className="text-sm text-slate-300 leading-relaxed">{settings.missionText}</p>
        )}
      </section>

      {/* Contact Details & Social Channels */}
      <section className="relative overflow-hidden cz-glow-card rounded-2xl p-5 space-y-5">
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[2px] cz-glow-line" />
        <h3 className="font-display text-lg font-bold text-white">Get in Touch</h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Email ID */}
          <div className="cz-glow-inset rounded-xl p-4 space-y-2.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-400">
              <Mail className="w-3.5 h-3.5 text-[#38BDF8]" />
              Email ID
            </div>
            <p className="text-sm font-mono font-semibold text-white break-all">
              {settings.email}
            </p>
            <div className="flex items-center gap-2 pt-0.5">
              <a
                href={`mailto:${settings.email}`}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-lg cz-glow-btn text-white text-xs font-semibold transition-all"
              >
                <Mail className="w-3.5 h-3.5" />
                Send Email
              </a>
              <button
                type="button"
                onClick={() => handleCopy(settings.email, 'Email address')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-lg bg-[#0B1730] border border-[#38BDF8]/25 text-slate-200 text-xs font-medium hover:text-white hover:border-[#38BDF8]/55 transition-colors cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5 text-[#38BDF8]" />
                Copy
              </button>
            </div>
          </div>

          {/* Phone / Support ID */}
          <div className="cz-glow-inset rounded-xl p-4 space-y-2.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-400">
              <Phone className="w-3.5 h-3.5 text-[#F87171]" />
              Phone / Support ID
            </div>
            {settings.phone ? (
              <>
                <p className="text-sm font-mono font-semibold text-white">
                  {settings.phone}
                </p>
                <div className="flex items-center gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={() => handleCopy(settings.phone, 'Support phone / ID')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-lg bg-[#0B1730] border border-[#38BDF8]/25 text-slate-200 text-xs font-medium hover:text-white hover:border-[#38BDF8]/55 transition-colors cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5 text-[#38BDF8]" />
                    Copy
                  </button>
                  <Link
                    to="/support"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-lg cz-glow-btn-red text-white text-xs font-semibold transition-all"
                  >
                    <HelpCircle className="w-3.5 h-3.5" />
                    Support Center
                  </Link>
                </div>
              </>
            ) : (
              <>
                <p className="text-sm text-slate-300">
                  Open a ticket for fast in-app assistance.
                </p>
                <div className="pt-0.5">
                  <Link
                    to="/support"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-lg cz-glow-btn-red text-white text-xs font-semibold transition-all"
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
        <div className="space-y-2.5 pt-1">
          <p className="text-xs font-semibold text-slate-400">Official Channels</p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {socialChannels.map(({ key, label, url, icon: Icon, iconBg }) => {
              const configured = Boolean(url && url.startsWith('https://'));
              if (configured) {
                return (
                  <a
                    key={key}
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="cz-glow-inset hover:border-[#38BDF8]/45 rounded-xl px-3 py-2.5 min-h-[48px] flex items-center justify-between gap-2 text-xs font-semibold text-white transition-colors"
                  >
                    <span className="inline-flex items-center gap-2 min-w-0">
                      <span className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${iconBg}`}>
                        <Icon className="w-4 h-4" />
                      </span>
                      <span className="whitespace-nowrap">{label}</span>
                    </span>
                    <ExternalLink className="hidden sm:block w-3.5 h-3.5 shrink-0 text-[#7DD3FC]" />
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
                  className="cz-glow-inset hover:border-[#38BDF8]/45 rounded-xl px-3 py-2.5 min-h-[48px] flex items-center gap-2 text-xs font-semibold text-slate-200 hover:text-white transition-colors cursor-pointer"
                >
                  <span className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${iconBg}`}>
                    <Icon className="w-4 h-4" />
                  </span>
                  <span className="whitespace-nowrap">{label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Address */}
      <section className="relative overflow-hidden cz-glow-card rounded-2xl p-5 flex items-center justify-between gap-3">
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[2px] cz-glow-line-red" />
        <div className="flex items-center gap-2.5">
          <MapPin className="w-4 h-4 text-[#F87171] shrink-0" />
          <h3 className="font-display text-base font-bold text-white">Our Address</h3>
        </div>
        <p className="text-sm font-semibold text-[#7DD3FC] tracking-wide">
          {settings.address || 'INDIA'}
        </p>
      </section>
    </div>
  );
};
