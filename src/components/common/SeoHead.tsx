import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

interface RouteSeoMeta {
  title: string;
  description: string;
  robots: string;
}

const DEFAULT_SEO: RouteSeoMeta = {
  title: 'CLUTCHZONE — Free Fire Esports Tournaments & Scrims',
  description:
    'Join CLUTCHZONE for competitive Free Fire tournaments, solo, duo & squad scrims, instant Room IDs, and verified UPI wallet payouts.',
  robots: 'index, follow, max-image-preview:large',
};

function resolveRouteSeo(pathname: string): RouteSeoMeta {
  if (pathname === '/tournaments' || pathname.startsWith('/tournaments/')) {
    return {
      title: 'Live Free Fire Tournaments & Scrims | CLUTCHZONE',
      description:
        'Browse open Free Fire Solo, Duo, and Squad tournaments on CLUTCHZONE. Check entry fees, prize pools, kill points, and reserve your slot.',
      robots: 'index, follow, max-image-preview:large',
    };
  }
  if (pathname === '/leaderboard') {
    return {
      title: 'Esports Rankings & Leaderboards | CLUTCHZONE',
      description:
        'View verified Free Fire tournament standings, match kills, wins, and top ranked squads on CLUTCHZONE.',
      robots: 'index, follow, max-image-preview:large',
    };
  }
  if (pathname === '/auth') {
    return {
      title: 'Sign In or Create Account | CLUTCHZONE',
      description:
        'Sign in to CLUTCHZONE with Google or email to join Free Fire tournaments, manage squads, and access your esports wallet.',
      robots: 'index, follow',
    };
  }
  if (
    pathname.startsWith('/admin') ||
    pathname.startsWith('/super-admin') ||
    pathname.startsWith('/wallet') ||
    pathname.startsWith('/settings') ||
    pathname.startsWith('/profile')
  ) {
    return {
      ...DEFAULT_SEO,
      robots: 'noindex, nofollow',
    };
  }
  return DEFAULT_SEO;
}

export const SeoHead: React.FC = () => {
  const { pathname } = useLocation();

  useEffect(() => {
    const meta = resolveRouteSeo(pathname);
    document.title = meta.title;

    const setMetaTag = (selector: string, attrName: 'name' | 'property', key: string, content: string) => {
      let el = document.querySelector<HTMLMetaElement>(selector);
      if (!el) {
        el = document.createElement('meta');
        el.setAttribute(attrName, key);
        document.head.appendChild(el);
      }
      el.setAttribute('content', content);
    };

    setMetaTag('meta[name="description"]', 'name', 'description', meta.description);
    setMetaTag('meta[name="robots"]', 'name', 'robots', meta.robots);
    setMetaTag('meta[property="og:title"]', 'property', 'og:title', meta.title);
    setMetaTag('meta[property="og:description"]', 'property', 'og:description', meta.description);
    setMetaTag('meta[name="twitter:title"]', 'name', 'twitter:title', meta.title);
    setMetaTag('meta[name="twitter:description"]', 'name', 'twitter:description', meta.description);

    const canonicalUrl = `${window.location.origin}${pathname}`;
    setMetaTag('meta[property="og:url"]', 'property', 'og:url', canonicalUrl);

    let canonicalEl = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!canonicalEl) {
      canonicalEl = document.createElement('link');
      canonicalEl.setAttribute('rel', 'canonical');
      document.head.appendChild(canonicalEl);
    }
    canonicalEl.setAttribute('href', canonicalUrl);
  }, [pathname]);

  return null;
};
