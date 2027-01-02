import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDown,
  Calendar,
  Crosshair,
  ExternalLink,
  HardDrive,
  Info,
  Mail,
  ShieldCheck,
  Smartphone,
  Tag,
  Trophy,
  UserCheck,
  Users,
} from 'lucide-react';
import {
  APK_DOWNLOAD_URL,
  APK_FILE_SIZE,
  APP_ICON_URL,
  APP_VERSION,
  LAST_UPDATED,
  SITE_CONFIG,
  SUPPORT_EMAIL,
  WEBSITE_MEDIA,
  getConfiguredSocialLinks,
  isValidEmail,
  validateApkUrl,
} from '../config/siteConfig';
import { ApkDownloadButton } from '../components/website/ApkDownloadButton';
import { AppPreviewGallery } from '../components/website/AppPreviewGallery';
import { HeroPhoneMockup } from '../components/website/HeroPhoneMockup';
import { WebsiteFooter } from '../components/website/WebsiteFooter';
import { WebsiteHeader } from '../components/website/WebsiteHeader';

const FEATURES = [
  {
    icon: Crosshair,
    title: 'Competitive Free Fire Scrims',
    description:
      'Structured custom-room scrims designed for disciplined play, consistent match schedules, and clear lobby rules.',
  },
  {
    icon: Users,
    title: 'Solo, Duo and Squad Battles',
    description:
      'Choose the format that fits your roster — test individual skill in solo rooms or coordinate with your duo and squad.',
  },
  {
    icon: Trophy,
    title: 'Tournament Rankings and Results',
    description:
      'Follow organized standings, match placements, and verified post-match results inside the Android application.',
  },
  {
    icon: UserCheck,
    title: 'Player Profiles and Team Experience',
    description:
      'Build your in-game identity, manage teammates, and stay ready for upcoming tournament schedules from one app.',
  },
] as const;

const INSTALL_STEPS = [
  {
    step: '01',
    title: 'Download the APK',
    detail: 'Tap Download APK above to fetch the official CLUTCHZONE installer directly from the configured release link.',
  },
  {
    step: '02',
    title: 'Allow Installation',
    detail: 'If Android prompts you, permit your browser to install apps from this source in device settings.',
  },
  {
    step: '03',
    title: 'Install and Launch',
    detail: 'Open the downloaded CLUTCHZONE.apk file from your notifications or Files app, complete installation, and launch.',
  },
] as const;

function displayOrPlaceholder(value: string, fallback: string): { text: string; isPlaceholder: boolean } {
  const trimmed = value.trim();
  return trimmed
    ? { text: trimmed, isPlaceholder: false }
    : { text: fallback, isPlaceholder: true };
}

export const LandingPage: React.FC = () => {
  const [heroBgFailed, setHeroBgFailed] = useState(false);
  const [ctaBgFailed, setCtaBgFailed] = useState(false);
  const [iconFailed, setIconFailed] = useState(false);

  const versionMeta = displayOrPlaceholder(APP_VERSION, 'To be updated');
  const sizeMeta = displayOrPlaceholder(APK_FILE_SIZE, 'To be updated');
  const updatedMeta = displayOrPlaceholder(LAST_UPDATED, 'To be updated');
  const compatMeta = displayOrPlaceholder(SITE_CONFIG.ANDROID_COMPATIBILITY, 'Android device (verify min OS)');

  const apkValidation = validateApkUrl(APK_DOWNLOAD_URL);
  const socialLinks = getConfiguredSocialLinks();
  const hasValidSupportEmail = isValidEmail(SUPPORT_EMAIL);

  const appSpecs = [
    { label: 'Compatibility', value: compatMeta.text, placeholder: compatMeta.isPlaceholder, icon: Smartphone },
    { label: 'Current Version', value: versionMeta.text, placeholder: versionMeta.isPlaceholder, icon: Tag },
    { label: 'APK File Size', value: sizeMeta.text, placeholder: sizeMeta.isPlaceholder, icon: HardDrive },
    { label: 'Latest Update', value: updatedMeta.text, placeholder: updatedMeta.isPlaceholder, icon: Calendar },
  ];

  return (
    <div className="cz-site min-h-screen bg-[#080D19] text-white flex flex-col overflow-x-hidden">
      <WebsiteHeader />

      <main className="flex-1 w-full">
        {/* 1. HERO SECTION */}
        <section id="home" className="relative overflow-hidden border-b border-white/8">
          {/* Background artwork with measured contrast scrim */}
          {!heroBgFailed && (
            <img
              src={WEBSITE_MEDIA.heroBanner}
              alt=""
              aria-hidden="true"
              referrerPolicy="no-referrer"
              onError={() => setHeroBgFailed(true)}
              className="pointer-events-none select-none absolute inset-0 w-full h-full object-cover object-center opacity-50"
            />
          )}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#080D19] via-[#080D19]/88 to-[#080D19]/55"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#080D19] via-transparent to-[#080D19]/40"
          />

          <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 py-14 sm:py-20 lg:py-24">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-8 items-center">
              {/* Left Copy Column */}
              <div className="lg:col-span-7 space-y-7 cz-site-fade-up">
                <div className="space-y-4">
                  <p className="text-xs sm:text-sm font-semibold text-[#00D5FF] tracking-wide">
                    CLUTCHZONE · Official Android App
                  </p>
                  <h1 className="font-display text-[clamp(2.35rem,5vw,4rem)] font-bold leading-[1.04] tracking-tight text-white text-balance">
                    YOUR ARENA.{' '}
                    <span className="text-[#00D5FF]">YOUR CLUTCH.</span>
                  </h1>
                  <p className="text-base sm:text-lg text-[#A7B5CC] leading-relaxed max-w-xl">
                    Enter the battlefield. Compete with your squad. Experience competitive Free Fire tournaments with CLUTCHZONE.
                  </p>
                </div>

                {/* Primary & Secondary CTAs */}
                <div className="flex flex-col sm:flex-row sm:items-start gap-3.5">
                  <ApkDownloadButton
                    label="DOWNLOAD APK"
                    size="lg"
                    showStatusNote
                    className="w-full sm:w-auto uppercase tracking-wide"
                  />
                  <a
                    href="#about"
                    className="inline-flex items-center justify-center gap-2 px-7 py-3.5 min-h-[52px] rounded-xl bg-[#101A2C]/90 hover:bg-[#14213A] border border-white/15 hover:border-[#00D5FF]/45 text-white text-sm sm:text-base font-semibold uppercase tracking-wide transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00D5FF]"
                  >
                    <span>EXPLORE APP</span>
                    <ArrowDown className="w-4 h-4 text-[#00D5FF]" aria-hidden="true" />
                  </a>
                </div>

                {/* Quiet Unboxed Trust Metadata */}
                <div className="pt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs sm:text-sm text-[#A7B5CC]">
                  <span>Android App</span>
                  <span aria-hidden="true" className="text-white/25">·</span>
                  <span>Direct APK Download</span>
                  <span aria-hidden="true" className="text-white/25">·</span>
                  <span>
                    {versionMeta.isPlaceholder ? 'Latest Release' : `Version ${versionMeta.text}`}
                  </span>
                </div>
              </div>

              {/* Right Phone Mockup Column */}
              <div className="lg:col-span-5 cz-site-fade-up cz-site-delay-1">
                <HeroPhoneMockup />
              </div>
            </div>
          </div>
        </section>

        {/* 2. APP INFORMATION */}
        <section id="about" className="bg-[#101A2C] border-b border-white/8">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-16 sm:py-20 space-y-10">
            <div className="flex flex-col md:flex-row md:items-center gap-6 md:gap-8">
              <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl overflow-hidden bg-[#14213A] border border-[#00D5FF]/25 shadow-[0_14px_34px_-12px_rgba(0,0,0,0.7)] shrink-0">
                {!iconFailed ? (
                  <img
                    src={APP_ICON_URL || WEBSITE_MEDIA.appIconFallback}
                    alt={`${SITE_CONFIG.APP_NAME} app icon`}
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    onError={() => setIconFailed(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center font-display text-2xl font-bold text-[#00D5FF]">
                    CZ
                  </div>
                )}
              </div>

              <div className="space-y-2 max-w-2xl">
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-white">
                  About {SITE_CONFIG.APP_NAME}
                </h2>
                <p className="text-sm sm:text-base text-[#A7B5CC] leading-relaxed">
                  Built for Android players looking for a focused Free Fire esports tournament experience. This website serves solely as the official app overview and direct APK download page.
                </p>
              </div>
            </div>

            {/* Centralized Release Metadata Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {appSpecs.map(({ label, value, placeholder, icon: Icon }) => (
                <div
                  key={label}
                  className="cz-site-card rounded-2xl p-5 flex flex-col justify-between gap-3"
                >
                  <div className="flex items-center gap-2 text-xs font-medium text-[#A7B5CC]">
                    <Icon className="w-4 h-4 text-[#00D5FF] shrink-0" aria-hidden="true" />
                    <span>{label}</span>
                  </div>
                  <p
                    className={`font-display text-base font-bold tabular-nums ${
                      placeholder ? 'text-[#A7B5CC]' : 'text-white'
                    }`}
                  >
                    {value}
                  </p>
                </div>
              ))}
            </div>

            {(versionMeta.isPlaceholder || sizeMeta.isPlaceholder || updatedMeta.isPlaceholder) && (
              <p className="inline-flex items-start gap-2 text-xs text-[#A7B5CC] leading-relaxed">
                <Info className="w-4 h-4 text-[#00D5FF] shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  Release version, file size, compatibility, and update date are intentionally shown as editable placeholders until you enter your verified release details in{' '}
                  <span className="font-mono text-white">src/config/siteConfig.ts</span>.
                </span>
              </p>
            )}
          </div>
        </section>

        {/* 3. FEATURES */}
        <section id="features" className="bg-[#080D19] border-b border-white/8">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-16 sm:py-20 space-y-10">
            <div className="space-y-2 max-w-2xl">
              <p className="text-xs font-semibold text-[#00D5FF]">App Highlights</p>
              <h2 className="font-display text-2xl sm:text-4xl font-bold text-white text-balance">
                Built for competitive mobile esports
              </h2>
              <p className="text-sm sm:text-base text-[#A7B5CC] leading-relaxed">
                Everything focused on organized matches, squad play, and clear tournament outcomes inside the Android app.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {FEATURES.map(({ icon: Icon, title, description }) => (
                <article
                  key={title}
                  className="cz-site-card cz-site-card-hover rounded-2xl p-6 sm:p-7 space-y-3"
                >
                  <div className="w-11 h-11 rounded-xl bg-[#176BFF]/15 border border-[#00D5FF]/25 flex items-center justify-center">
                    <Icon className="w-5 h-5 text-[#00D5FF]" aria-hidden="true" />
                  </div>
                  <h3 className="font-display text-lg sm:text-xl font-bold text-white">{title}</h3>
                  <p className="text-sm text-[#A7B5CC] leading-relaxed">{description}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* 4. APP PREVIEW GALLERY */}
        <section id="preview" className="bg-[#101A2C] border-b border-white/8">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-16 sm:py-20 space-y-10">
            <div className="space-y-2 max-w-2xl">
              <p className="text-xs font-semibold text-[#00D5FF]">App Preview</p>
              <h2 className="font-display text-2xl sm:text-4xl font-bold text-white text-balance">
                Inside the Android experience
              </h2>
              <p className="text-sm sm:text-base text-[#A7B5CC] leading-relaxed">
                A dedicated gallery ready for your verified CLUTCHZONE Android screenshots.
              </p>
            </div>

            <AppPreviewGallery />
          </div>
        </section>

        {/* 5. FINAL DOWNLOAD SECTION */}
        <section id="download" className="relative overflow-hidden bg-[#080D19] border-b border-white/8">
          {!ctaBgFailed && (
            <img
              src={WEBSITE_MEDIA.ctaArena}
              alt=""
              aria-hidden="true"
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              onError={() => setCtaBgFailed(true)}
              className="pointer-events-none select-none absolute inset-0 w-full h-full object-cover object-center opacity-40"
            />
          )}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#080D19] via-[#080D19]/75 to-[#080D19]"
          />

          <div className="relative z-10 max-w-5xl mx-auto px-4 sm:px-6 py-16 sm:py-24 space-y-12">
            <div className="text-center space-y-5 max-w-2xl mx-auto">
              <h2 className="font-display text-[clamp(2rem,4vw,3.25rem)] font-bold text-white leading-[1.08] text-balance">
                READY TO ENTER THE ARENA?
              </h2>
              <p className="text-base sm:text-lg text-[#A7B5CC] leading-relaxed">
                Download CLUTCHZONE and take your competitive gaming experience to the next level.
              </p>

              <div className="pt-2 flex flex-col items-center gap-3">
                <ApkDownloadButton
                  label="DOWNLOAD APK"
                  size="lg"
                  showStatusNote
                  className="w-full sm:w-auto min-w-[240px] uppercase tracking-wide"
                />
                <p className="text-xs text-[#A7B5CC] flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1">
                  <span>{SITE_CONFIG.APK_FILENAME}</span>
                  <span aria-hidden="true" className="text-white/25">·</span>
                  <span>
                    {versionMeta.isPlaceholder ? 'Version pending' : `v${versionMeta.text}`}
                  </span>
                  <span aria-hidden="true" className="text-white/25">·</span>
                  <span>
                    {sizeMeta.isPlaceholder ? 'Size pending' : sizeMeta.text}
                  </span>
                </p>
              </div>
            </div>

            {/* Short Android Installation Note */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {INSTALL_STEPS.map(({ step, title, detail }) => (
                <div
                  key={step}
                  className="cz-site-card rounded-2xl p-5 space-y-2"
                >
                  <p className="font-mono text-xs font-bold text-[#00D5FF]">{step}</p>
                  <h3 className="font-display text-base font-bold text-white">{title}</h3>
                  <p className="text-xs sm:text-sm text-[#A7B5CC] leading-relaxed">{detail}</p>
                </div>
              ))}
            </div>

            {/* APK Download Disclaimer */}
            <div className="flex items-start gap-3 max-w-3xl mx-auto rounded-2xl bg-[#101A2C]/90 border border-white/10 p-4 sm:p-5 text-xs text-[#A7B5CC] leading-relaxed">
              <ShieldCheck className="w-5 h-5 text-[#00D5FF] shrink-0 mt-0.5" aria-hidden="true" />
              <p>
                <strong className="text-white font-semibold">Installation Disclaimer:</strong>{' '}
                {apkValidation.isValid
                  ? `This button downloads ${SITE_CONFIG.APK_FILENAME} directly over HTTPS from the configured release host. CLUTCHZONE is distributed as a direct Android APK and is not hosted on Google Play Store or third-party APK mirrors. Always verify the download source before installing.`
                  : 'Direct APK download is currently disabled because no valid HTTPS .apk release URL is configured. Set APK_DOWNLOAD_URL in src/config/siteConfig.ts to activate downloads.'}
              </p>
            </div>
          </div>
        </section>

        {/* 6. CONTACT & SUPPORT */}
        <section id="contact" className="bg-[#101A2C]">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-14 sm:py-16">
            <div className="cz-site-card rounded-2xl p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
              <div className="space-y-2 max-w-xl">
                <p className="text-xs font-semibold text-[#00D5FF]">Support &amp; Inquiries</p>
                <h2 className="font-display text-2xl font-bold text-white">
                  Need help with the APK?
                </h2>
                <p className="text-sm text-[#A7B5CC] leading-relaxed">
                  Reach out for installation questions, release updates, or official support information.
                </p>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center gap-3 shrink-0">
                {hasValidSupportEmail ? (
                  <a
                    href={`mailto:${SUPPORT_EMAIL.trim()}`}
                    className="cz-site-btn-primary inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[48px] rounded-xl text-sm font-semibold whitespace-nowrap"
                  >
                    <Mail className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{SUPPORT_EMAIL.trim()}</span>
                  </a>
                ) : (
                  <span className="inline-flex items-center gap-2 px-4 py-3 min-h-[48px] rounded-xl bg-[#080D19] border border-white/10 text-xs text-[#A7B5CC]">
                    <Mail className="w-4 h-4 text-[#00D5FF]/75 shrink-0" aria-hidden="true" />
                    <span>Support email not yet configured</span>
                  </span>
                )}

                <Link
                  to="/contact"
                  className="inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[48px] rounded-xl bg-[#080D19] hover:bg-[#0C1426] border border-white/15 hover:border-[#00D5FF]/45 text-white text-sm font-semibold transition-colors whitespace-nowrap"
                >
                  <span>Contact Page</span>
                </Link>

                {socialLinks.slice(0, 1).map((social) => (
                  <a
                    key={social.key}
                    href={social.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 px-5 py-3 min-h-[48px] rounded-xl bg-[#080D19] hover:bg-[#0C1426] border border-white/15 hover:border-[#00D5FF]/45 text-white text-sm font-semibold transition-colors whitespace-nowrap"
                  >
                    <span>{social.label}</span>
                    <ExternalLink className="w-3.5 h-3.5 text-[#00D5FF]" aria-hidden="true" />
                  </a>
                ))}
              </div>
            </div>
          </div>
        </section>
      </main>

      <WebsiteFooter />
    </div>
  );
};
