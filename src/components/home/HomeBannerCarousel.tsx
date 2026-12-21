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
      <div className="w-full aspect-[16/9] sm:aspect-[16/7] lg:aspect-[16/6] rounded-2xl bg-[#E0F2FE]/60 border border-[#DCE9F8] animate-pulse" />
    );
  }

  if (banners.length === 0) {
    if (!isAdmin) return null;
    return (
      <div className="cz-glass border border-[#4F46E5]/25 rounded-2xl px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 relative overflow-hidden">
        <div className="absolute inset-x-0 top-0 h-1 cz-rainbow-bar" />
        <div>
          <p className="text-sm font-bold text-[#0F1D35]">
            No active Promo / Video Banners yet
          </p>
          <p className="text-xs text-[#475569] mt-0.5">
            Add multiple guide or YouTube video banners (like “How to Use CLUTCHZONE”). Tournament banners are managed separately in Tournaments.
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigate('/admin?tab=banners')}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl cz-grad-brand text-white text-xs font-bold hover:opacity-95 transition-all shrink-0 cursor-pointer shadow-md"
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
    <div className="p-[2px] rounded-[18px] cz-rainbow-bar shadow-[0_14px_34px_-12px_rgba(37,99,235,0.35)]">
      <section
        aria-label="Featured Promo and Video Banners"
        className="relative rounded-2xl overflow-hidden bg-[#0F1D35] group"
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
      >
        {isAdmin && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              navigate('/admin?tab=banners');
            }}
            className="absolute top-2.5 right-2.5 z-20 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#0F1D35]/75 hover:bg-[#0F1D35]/90 border border-white/25 text-white text-[11px] font-bold backdrop-blur-sm transition-colors cursor-pointer"
          >
            <ImagePlus className="w-3 h-3 text-[#7DD3FC]" />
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
                    <div className="absolute inset-0 bg-gradient-to-t from-[#0F1D35]/85 via-[#0F1D35]/20 to-transparent pointer-events-none" />
                    <div className="absolute inset-x-0 bottom-0 p-4 sm:p-6 flex items-end justify-between gap-3">
                      <div className="max-w-xl space-y-1">
                        {banner.title && (
                          <h3 className="font-display text-lg sm:text-2xl font-bold text-white leading-tight drop-shadow-sm">
                            {banner.title}
                          </h3>
                        )}
                        {banner.description && (
                          <p className="text-xs sm:text-sm text-sky-50/95 line-clamp-2 drop-shadow-sm">
                            {banner.description}
                          </p>
                        )}
                      </div>
                      {hasLink && (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg cz-grad-brand text-white text-xs font-bold shrink-0 shadow-sm">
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
                    <span className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg cz-grad-brand text-white text-xs font-bold shadow-md">
                      <Play className="w-3.5 h-3.5 fill-current" />
                      Watch Video
                    </span>
                  )
                )}
              </>
            );

            const baseClass = `relative block w-full shrink-0 aspect-[16/9] sm:aspect-[16/7] lg:aspect-[16/6] bg-[#0F1D35] overflow-hidden ${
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
              className="hidden sm:inline-flex items-center justify-center w-9 h-9 rounded-full bg-white/85 hover:bg-white text-[#102A43] border border-[#DCE9F8] shadow-sm absolute left-3 top-1/2 -translate-y-1/2 opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity cursor-pointer"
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
              className="hidden sm:inline-flex items-center justify-center w-9 h-9 rounded-full bg-white/85 hover:bg-white text-[#102A43] border border-[#DCE9F8] shadow-sm absolute right-3 top-1/2 -translate-y-1/2 opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity cursor-pointer"
            >
              <ChevronRight className="w-5 h-5" />
            </button>

            <div
              className="absolute bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#0F1D35]/45 backdrop-blur-sm"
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
                      ? 'w-7 bg-gradient-to-r from-[#38BDF8] via-[#6366F1] to-[#A78BFA]'
                      : 'w-1.5 bg-white/65 hover:bg-white'
                  }`}
                />
              ))}
            </div>
          </>
        )}
      </section>
    </div>
  );
};
