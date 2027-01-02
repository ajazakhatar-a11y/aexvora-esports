import czAppIconShowcase from '../assets/images/cz_app_icon_showcase_1798876227999.jpg';
import czCtaArena from '../assets/images/cz_cta_arena_1798876227556.jpg';
import czHeroBattlefield from '../assets/images/cz_hero_battlefield_1798876226064.jpg';

/**
 * Single centralized configuration for the CLUTCHZONE public APK download website.
 * Update the placeholder values below whenever you publish a new APK release.
 */

export interface SocialLinksConfig {
  telegram: string;
  whatsapp: string;
  instagram: string;
  youtube: string;
  discord: string;
  twitter: string;
}

export interface AppScreenshotSlot {
  id: string;
  title: string;
  caption: string;
  /** Leave empty to display a clearly labeled replaceable placeholder card. */
  imageUrl: string;
  alt: string;
}

export const SITE_CONFIG = {
  APP_NAME: 'CLUTCHZONE',
  APP_TAGLINE: 'Free Fire Esports Tournament App',

  /**
   * Direct HTTPS URL to the official .apk file (e.g. GitHub Releases asset URL).
   * Leave empty to safely disable download buttons with a clear configuration notice.
   */
  APK_DOWNLOAD_URL:
    'https://github.com/ajazakhatar-a11y/aexvora-esports/releases/download/V1.0.0/CLUTCHZONE.apk',
  APK_FILENAME: 'CLUTCHZONE.apk',

  /**
   * Release metadata placeholders.
   * Supply your verified release values here — nothing is invented on the site.
   */
  APP_VERSION: '', // e.g. "1.0.0"
  APK_FILE_SIZE: '', // e.g. "28.4 MB"
  LAST_UPDATED: '', // e.g. "January 2027"
  ANDROID_COMPATIBILITY: '', // e.g. "Android 8.0 or higher"

  /**
   * Public website & support placeholders.
   */
  WEBSITE_URL: 'https://clutchzone-1.ai.studio',
  SUPPORT_EMAIL: '', // e.g. "support@yourdomain.com"

  /**
   * App icon URL (leave empty to use the bundled CLUTCHZONE shield visual).
   */
  APP_ICON_URL: '',

  /**
   * Official social channels — links are rendered ONLY when set to a valid https:// URL.
   */
  SOCIAL_LINKS: {
    telegram: '',
    whatsapp: '',
    instagram: '',
    youtube: '',
    discord: '',
    twitter: '',
  } satisfies SocialLinksConfig,

  /**
   * App Preview gallery slots (3–4 phone screenshots).
   * Replace `imageUrl` with real screenshot paths/URLs when available.
   */
  APP_SCREENSHOTS: [
    {
      id: 'home-lobby',
      title: 'Home & Match Discovery',
      caption: 'Replace with a screenshot of your CLUTCHZONE home screen.',
      imageUrl: '',
      alt: 'CLUTCHZONE Android app home screen preview placeholder',
    },
    {
      id: 'tournament-details',
      title: 'Tournament Lobby',
      caption: 'Replace with a screenshot of match format and schedule details.',
      imageUrl: '',
      alt: 'CLUTCHZONE tournament lobby screen preview placeholder',
    },
    {
      id: 'rankings-results',
      title: 'Rankings & Results',
      caption: 'Replace with a screenshot of standings and leaderboard views.',
      imageUrl: '',
      alt: 'CLUTCHZONE rankings and results screen preview placeholder',
    },
    {
      id: 'profile-squad',
      title: 'Player Profile & Squad',
      caption: 'Replace with a screenshot of player profiles and team setup.',
      imageUrl: '',
      alt: 'CLUTCHZONE player profile and squad screen preview placeholder',
    },
  ] satisfies AppScreenshotSlot[],
} as const;

export const APK_DOWNLOAD_URL: string = SITE_CONFIG.APK_DOWNLOAD_URL;
export const APP_VERSION: string = SITE_CONFIG.APP_VERSION;
export const APK_FILE_SIZE: string = SITE_CONFIG.APK_FILE_SIZE;
export const LAST_UPDATED: string = SITE_CONFIG.LAST_UPDATED;
export const SUPPORT_EMAIL: string = SITE_CONFIG.SUPPORT_EMAIL;
export const APP_ICON_URL: string = SITE_CONFIG.APP_ICON_URL || czAppIconShowcase;
export const SOCIAL_LINKS: SocialLinksConfig = SITE_CONFIG.SOCIAL_LINKS;
export const WEBSITE_URL: string = SITE_CONFIG.WEBSITE_URL;

export const WEBSITE_MEDIA = {
  heroBanner: czHeroBattlefield,
  ctaArena: czCtaArena,
  appIconFallback: czAppIconShowcase,
} as const;

const BLOCKED_STORE_HOSTS = [
  'play.google.com',
  'apkpure.com',
  'uptodown.com',
  'aptoide.com',
  'apkmirror.com',
  'apkcombo.com',
  'apps.apple.com',
];

export interface ApkValidationResult {
  isValid: boolean;
  reason?: string;
}

/**
 * Validates that APK_DOWNLOAD_URL is a real, direct HTTPS .apk download link
 * and never points to Google Play Store or third-party app stores.
 */
export function validateApkUrl(rawUrl: string): ApkValidationResult {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return {
      isValid: false,
      reason: 'APK download URL is not configured yet.',
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      isValid: false,
      reason: 'Configured APK download URL is invalid.',
    };
  }

  if (parsed.protocol !== 'https:') {
    return {
      isValid: false,
      reason: 'APK download URL must use HTTPS.',
    };
  }

  const host = parsed.hostname.toLowerCase();
  if (BLOCKED_STORE_HOSTS.some((blocked) => host === blocked || host.endsWith(`.${blocked}`))) {
    return {
      isValid: false,
      reason: 'Third-party store or Play Store links are not allowed.',
    };
  }

  if (!parsed.pathname.toLowerCase().endsWith('.apk')) {
    return {
      isValid: false,
      reason: 'Configured link must point directly to a .apk file.',
    };
  }

  return { isValid: true };
}

export function isValidExternalHttpsUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function isValidEmail(rawEmail: string): boolean {
  const trimmed = rawEmail.trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
}

export interface ActiveSocialLink {
  key: keyof SocialLinksConfig;
  label: string;
  url: string;
}

const SOCIAL_LABELS: Record<keyof SocialLinksConfig, string> = {
  telegram: 'Telegram',
  whatsapp: 'WhatsApp',
  instagram: 'Instagram',
  youtube: 'YouTube',
  discord: 'Discord',
  twitter: 'X (Twitter)',
};

export function getConfiguredSocialLinks(): ActiveSocialLink[] {
  return (Object.keys(SOCIAL_LINKS) as Array<keyof SocialLinksConfig>)
    .filter((key) => isValidExternalHttpsUrl(SOCIAL_LINKS[key]))
    .map((key) => ({
      key,
      label: SOCIAL_LABELS[key],
      url: SOCIAL_LINKS[key].trim(),
    }));
}
