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
      <div>
        <h2 className="font-display text-2xl font-bold text-slate-900">Contact Us</h2>
        <p className="text-xs text-slate-500 mt-0.5">
          Reach our official team for tournament help, payout queries, or community updates.
        </p>
      </div>

      {/* Mission */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-2.5">
        <div className="flex items-center gap-2.5">
          <Target className="w-4 h-4 text-[#2563EB] shrink-0" />
          <h3 className="font-display text-lg font-bold text-slate-900">Our Mission</h3>
        </div>
        {loading ? (
          <div className="h-10 rounded-lg bg-slate-100 animate-pulse" />
        ) : (
          <p className="text-sm text-slate-600 leading-relaxed">{settings.missionText}</p>
        )}
      </section>

      {/* Contact Details & Social Channels */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-5">
        <h3 className="font-display text-lg font-bold text-slate-900">Get in Touch</h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Email ID */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
              <Mail className="w-3.5 h-3.5 text-[#2563EB]" />
              Email ID
            </div>
            <p className="text-sm font-mono font-semibold text-slate-900 break-all">
              {settings.email}
            </p>
            <div className="flex items-center gap-2 pt-0.5">
              <a
                href={`mailto:${settings.email}`}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold transition-colors"
              >
                <Mail className="w-3.5 h-3.5" />
                Send Email
              </a>
              <button
                type="button"
                onClick={() => handleCopy(settings.email, 'Email address')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-lg bg-white border border-slate-300 text-slate-800 text-xs font-medium hover:bg-slate-50 transition-colors cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5 text-slate-500" />
                Copy
              </button>
            </div>
          </div>

          {/* Phone / Support ID */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
              <Phone className="w-3.5 h-3.5 text-[#2563EB]" />
              Phone / Support ID
            </div>
            {settings.phone ? (
              <>
                <p className="text-sm font-mono font-semibold text-slate-900">
                  {settings.phone}
                </p>
                <div className="flex items-center gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={() => handleCopy(settings.phone, 'Support phone / ID')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-lg bg-white border border-slate-300 text-slate-800 text-xs font-medium hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5 text-slate-500" />
                    Copy
                  </button>
                  <Link
                    to="/support"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold transition-colors"
                  >
                    <HelpCircle className="w-3.5 h-3.5" />
                    Support Center
                  </Link>
                </div>
              </>
            ) : (
              <>
                <p className="text-sm text-slate-600">
                  Open a ticket for fast in-app assistance.
                </p>
                <div className="pt-0.5">
                  <Link
                    to="/support"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold transition-colors"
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
          <p className="text-xs font-semibold text-slate-500">Official Channels</p>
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
                    className="bg-white border border-slate-200 hover:border-slate-300 rounded-xl px-3 py-2.5 min-h-[48px] flex items-center justify-between gap-2 text-xs font-semibold text-slate-900 transition-colors"
                  >
                    <span className="inline-flex items-center gap-2 min-w-0">
                      <span className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${iconBg}`}>
                        <Icon className="w-4 h-4" />
                      </span>
                      <span className="whitespace-nowrap">{label}</span>
                    </span>
                    <ExternalLink className="hidden sm:block w-3.5 h-3.5 shrink-0 text-slate-400" />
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
                  className="bg-white border border-slate-200 hover:border-slate-300 rounded-xl px-3 py-2.5 min-h-[48px] flex items-center gap-2 text-xs font-semibold text-slate-700 transition-colors cursor-pointer"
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
      <section className="bg-white border border-slate-200 rounded-xl p-5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <MapPin className="w-4 h-4 text-[#2563EB] shrink-0" />
          <h3 className="font-display text-base font-bold text-slate-900">Our Address</h3>
        </div>
        <p className="text-sm font-semibold text-slate-900 tracking-wide">
          {settings.address || 'INDIA'}
        </p>
      </section>
    </div>
  );
};
