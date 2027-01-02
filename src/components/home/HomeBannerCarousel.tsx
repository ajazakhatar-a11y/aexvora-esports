import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  ImagePlus,
  Play,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import {
  isYouTubeUrl,
  normalizeBannerLinkUrl,
  subscribeHomeBanners,
} from '../../services/bannerService';
import { HomeBanner } from '../../types';
import { resolveAssetUrl } from '../../assets/media';
import { isSafeImageUrl } from '../../services/walletService';

interface HomeBannerCarouselProps {
  autoSlideMs?: number;
  isAdmin?: boolean;
}

export const HomeBannerCarousel: React.FC<HomeBannerCarouselProps> = ({
  autoSlideMs = 5000,
  isAdmin = false,
}) => {
  const navigate = useNavigate();
  const [banners, setBanners] = useState<HomeBanner[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  const touchStartXRef = useRef<number | null>(null);
  const touchDeltaXRef = useRef(0);
  const didSwipeRef = useRef(false);

  useEffect(() => {
    const unsub = subscribeHomeBanners(
      true,
      (items) => {
        const valid = items.filter((b) => b.active && isSafeImageUrl(b.imageUrl));
        setBanners(valid);
        setLoading(false);
        setActiveIndex((prev) => (valid.length === 0 ? 0 : prev % valid.length));
      },
      () => {
        setLoading(false);
      }
    );
    return () => unsub();
  }, []);

  useEffect(() => {
    if (banners.length <= 1 || paused) return;
    if (
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % banners.length);
    }, autoSlideMs);
    return () => window.clearInterval(timer);
  }, [banners.length, paused, autoSlideMs]);

  if (loading) {
    return (
      <div className="w-full aspect-[16/9] sm:aspect-[16/7] lg:aspect-[16/6] rounded-2xl bg-[#0D1A33] border border-[#38BDF8]/18 animate-pulse" />
    );
  }

  if (banners.length === 0) {
    if (!isAdmin) return null;
    return (
      <div className="relative overflow-hidden cz-glow-card rounded-2xl px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[2px] cz-glow-line" />
        <div>
          <p className="text-sm font-semibold text-white">
            No active Promo / Video Banners yet
          </p>
          <p className="text-xs text-slate-400 mt-0.5">
            Add guide or YouTube video banners. Tournament banners are managed separately in Tournaments.
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigate('/admin?tab=banners')}
          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl cz-glow-btn text-xs font-semibold shrink-0 cursor-pointer"
        >
          <ImagePlus className="w-3.5 h-3.5" />
          Manage Banners
        </button>
      </div>
    );
  }

  const goTo = (nextIdx: number) => {
    if (banners.length === 0) return;
    setActiveIndex(((nextIdx % banners.length) + banners.length) % banners.length);
  };

  const onTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    setPaused(true);
    touchStartXRef.current = e.touches[0]?.clientX ?? null;
    touchDeltaXRef.current = 0;
    didSwipeRef.current = false;
  };

  const onTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (touchStartXRef.current === null) return;
    const delta = (e.touches[0]?.clientX ?? 0) - touchStartXRef.current;
    touchDeltaXRef.current = delta;
    if (Math.abs(delta) > 12) {
      didSwipeRef.current = true;
    }
  };

  const onTouchEnd = () => {
    if (touchStartXRef.current !== null && Math.abs(touchDeltaXRef.current) > 40) {
      if (touchDeltaXRef.current < 0) {
        goTo(activeIndex + 1);
      } else {
        goTo(activeIndex - 1);
      }
    }
    touchStartXRef.current = null;
    touchDeltaXRef.current = 0;
    setPaused(false);
    window.setTimeout(() => {
      didSwipeRef.current = false;
    }, 100);
  };

  return (
    <section
      aria-label="Featured Promo and Video Banners"
      className="relative rounded-2xl overflow-hidden border border-[#38BDF8]/30 bg-[#070E1F] shadow-[0_20px_50px_-24px_rgba(2,6,23,0.92),0_0_28px_-14px_rgba(56,189,248,0.4)] group"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onTouchStart={onTouchStart}
      onTouchMove={onTouchMove}
      onTouchEnd={onTouchEnd}
    >
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[2px] z-20 cz-glow-line" />
      {isAdmin && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            navigate('/admin?tab=banners');
          }}
          className="absolute top-3 right-3 z-20 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#070E1F]/85 hover:bg-[#0D1A35] border border-[#38BDF8]/35 text-[#BAE6FD] text-[11px] font-semibold transition-colors cursor-pointer"
        >
          <ImagePlus className="w-3 h-3" />
          <span>Manage ({banners.length})</span>
        </button>
      )}

      <div
        className="flex transition-transform duration-500 ease-out"
        style={{ transform: `translateX(-${activeIndex * 100}%)` }}
      >
        {banners.map((banner) => {
          const hasText = Boolean(
            (banner.title || '').trim() || (banner.description || '').trim()
          );
          const normalizedLink = normalizeBannerLinkUrl(banner.linkUrl);
          const isExternal = normalizedLink.startsWith('https://');
          const isInternal = normalizedLink.startsWith('/');
          const hasLink = isExternal || isInternal;
          const isVideo = isYouTubeUrl(normalizedLink);

          const slideContent = (
            <>
              <img
                src={resolveAssetUrl(banner.imageUrl)}
                alt={banner.title || 'CLUTCHZONE Banner'}
                referrerPolicy="no-referrer"
                draggable={false}
                className="w-full h-full object-cover select-none"
              />

              {hasText ? (
                <>
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-slate-950/20 to-transparent pointer-events-none" />
                  <div className="absolute inset-x-0 bottom-0 p-4 sm:p-5 flex items-end justify-between gap-3">
                    <div className="max-w-xl space-y-0.5">
                      {banner.title && (
                        <h3 className="font-display text-lg sm:text-xl font-bold text-white leading-tight">
                          {banner.title}
                        </h3>
                      )}
                      {banner.description && (
                        <p className="text-xs sm:text-sm text-slate-200 line-clamp-2">
                          {banner.description}
                        </p>
                      )}
                    </div>
                    {hasLink && (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#2563EB] text-white text-xs font-semibold shrink-0">
                        {isVideo ? (
                          <>
                            <Play className="w-3.5 h-3.5 fill-current" />
                            Watch Video
                          </>
                        ) : (
                          <>
                            Open
                            <ExternalLink className="w-3.5 h-3.5" />
                          </>
                        )}
                      </span>
                    )}
                  </div>
                </>
              ) : (
                isVideo && (
                  <span className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#2563EB] text-white text-xs font-semibold">
                    <Play className="w-3.5 h-3.5 fill-current" />
                    Watch Video
                  </span>
                )
              )}
            </>
          );

          const baseClass = `relative block w-full shrink-0 aspect-[16/9] sm:aspect-[16/7] lg:aspect-[16/6] bg-slate-900 overflow-hidden ${
            hasLink ? 'cursor-pointer' : ''
          }`;

          if (isExternal) {
            return (
              <a
                key={banner.id}
                href={normalizedLink}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => {
                  if (didSwipeRef.current) {
                    e.preventDefault();
                  }
                }}
                aria-label={
                  banner.title
                    ? `${banner.title}${isVideo ? ' (Watch on YouTube)' : ''}`
                    : isVideo
                      ? 'Watch video on YouTube'
                      : 'Open banner link'
                }
                className={baseClass}
              >
                {slideContent}
              </a>
            );
          }

          if (isInternal) {
            return (
              <button
                key={banner.id}
                type="button"
                onClick={() => {
                  if (!didSwipeRef.current) navigate(normalizedLink);
                }}
                aria-label={banner.title || 'Open banner link'}
                className={`${baseClass} text-left`}
              >
                {slideContent}
              </button>
            );
          }

          return (
            <div key={banner.id} className={baseClass}>
              {slideContent}
            </div>
          );
        })}
      </div>

      {banners.length > 1 && (
        <>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              goTo(activeIndex - 1);
            }}
            aria-label="Previous banner"
            className="hidden sm:inline-flex items-center justify-center w-9 h-9 rounded-full bg-white/90 hover:bg-white text-slate-900 shadow-sm absolute left-3 top-1/2 -translate-y-1/2 opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity cursor-pointer"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              goTo(activeIndex + 1);
            }}
            aria-label="Next banner"
            className="hidden sm:inline-flex items-center justify-center w-9 h-9 rounded-full bg-white/90 hover:bg-white text-slate-900 shadow-sm absolute right-3 top-1/2 -translate-y-1/2 opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity cursor-pointer"
          >
            <ChevronRight className="w-5 h-5" />
          </button>

          <div
            className="absolute bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-1.5 px-2 py-1 rounded-full bg-slate-900/50"
            role="tablist"
            aria-label="Banner slides"
          >
            {banners.map((b, idx) => (
              <button
                key={b.id}
                type="button"
                role="tab"
                aria-selected={idx === activeIndex}
                aria-label={`Slide ${idx + 1}`}
                onClick={(e) => {
                  e.stopPropagation();
                  goTo(idx);
                }}
                className={`h-1.5 rounded-full transition-all cursor-pointer ${
                  idx === activeIndex
                    ? 'w-5 bg-white'
                    : 'w-1.5 bg-white/50 hover:bg-white/80'
                }`}
              />
            ))}
          </div>
        </>
      )}
    </section>
  );
};
