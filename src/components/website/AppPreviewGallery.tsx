import React, { useEffect, useState } from 'react';
import { Image as ImageIcon, Smartphone, X } from 'lucide-react';
import { AppScreenshotSlot, SITE_CONFIG } from '../../config/siteConfig';

const PlaceholderWireframe: React.FC<{ index: number; title: string }> = ({ index, title }) => {
  return (
    <div className="h-full w-full flex flex-col justify-between p-4 bg-[#0B1426] select-none">
      {/* Top chrome skeleton */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="h-2.5 w-20 rounded-full bg-[#176BFF]/35" />
          <div className="h-2.5 w-10 rounded-full bg-white/10" />
        </div>

        {/* Distinct minimal layout per slot */}
        {index === 0 && (
          <div className="space-y-2.5 pt-1">
            <div className="h-24 rounded-xl bg-[#14213A] border border-dashed border-[#00D5FF]/25 flex items-center justify-center">
              <ImageIcon className="w-6 h-6 text-[#00D5FF]/45" aria-hidden="true" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="h-14 rounded-xl bg-[#14213A] border border-white/8" />
              <div className="h-14 rounded-xl bg-[#14213A] border border-white/8" />
            </div>
          </div>
        )}

        {index === 1 && (
          <div className="space-y-2.5 pt-1">
            <div className="h-20 rounded-xl bg-[#14213A] border border-dashed border-[#00D5FF]/25" />
            <div className="h-4 w-3/4 rounded bg-white/12" />
            <div className="h-3 w-full rounded bg-white/8" />
            <div className="h-3 w-2/3 rounded bg-white/8" />
            <div className="h-9 rounded-lg bg-[#176BFF]/30 border border-[#00D5FF]/20 mt-2" />
          </div>
        )}

        {index === 2 && (
          <div className="space-y-2 pt-1">
            {[0, 1, 2, 3].map((row) => (
              <div
                key={row}
                className="flex items-center justify-between gap-2 px-2.5 py-2.5 rounded-lg bg-[#14213A] border border-white/8"
              >
                <div className="flex items-center gap-2">
                  <div className="w-5 h-5 rounded-md bg-[#00D5FF]/15" />
                  <div className="h-2.5 w-16 rounded bg-white/15" />
                </div>
                <div className="h-2.5 w-8 rounded bg-[#176BFF]/40" />
              </div>
            ))}
          </div>
        )}

        {index === 3 && (
          <div className="space-y-3 pt-2 flex flex-col items-center">
            <div className="w-14 h-14 rounded-2xl bg-[#14213A] border border-dashed border-[#00D5FF]/30 flex items-center justify-center">
              <Smartphone className="w-6 h-6 text-[#00D5FF]/50" aria-hidden="true" />
            </div>
            <div className="h-3 w-24 rounded bg-white/15" />
            <div className="w-full grid grid-cols-2 gap-2 pt-1">
              <div className="h-12 rounded-xl bg-[#14213A] border border-white/8" />
              <div className="h-12 rounded-xl bg-[#14213A] border border-white/8" />
            </div>
          </div>
        )}
      </div>

      {/* Explicit placeholder disclosure */}
      <div className="rounded-xl border border-dashed border-[#00D5FF]/30 bg-[#101A2C]/80 px-3 py-2.5 text-center space-y-1">
        <p className="text-[11px] font-semibold text-[#00D5FF]">Screenshot Placeholder</p>
        <p className="text-[10px] text-[#A7B5CC] leading-snug">{title}</p>
      </div>
    </div>
  );
};

export const AppPreviewGallery: React.FC = () => {
  const [failedIds, setFailedIds] = useState<Record<string, boolean>>({});
  const [activeShot, setActiveShot] = useState<AppScreenshotSlot | null>(null);

  useEffect(() => {
    if (!activeShot) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveShot(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeShot]);

  const shots = SITE_CONFIG.APP_SCREENSHOTS;
  const hasRealScreenshots = shots.some((s) => Boolean(s.imageUrl.trim()));

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {shots.map((slot, index) => {
          const url = slot.imageUrl.trim();
          const showImage = Boolean(url && !failedIds[slot.id]);

          return (
            <figure
              key={slot.id}
              className="cz-site-card rounded-2xl p-4 flex flex-col gap-3.5"
            >
              {/* Phone Frame */}
              {showImage ? (
                <button
                  type="button"
                  onClick={() => setActiveShot(slot)}
                  aria-label={`Open full preview of ${slot.title}`}
                  className="group relative w-full max-w-[230px] mx-auto aspect-[9/18] rounded-[1.75rem] p-2 bg-[#080D19] border border-white/12 hover:border-[#00D5FF]/50 transition-colors overflow-hidden cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00D5FF]"
                >
                  <div className="w-full h-full rounded-[1.35rem] overflow-hidden bg-[#101A2C]">
                    <img
                      src={url}
                      alt={slot.alt}
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      onError={() =>
                        setFailedIds((prev) => ({ ...prev, [slot.id]: true }))
                      }
                      className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
                    />
                  </div>
                </button>
              ) : (
                <div className="relative w-full max-w-[230px] mx-auto aspect-[9/18] rounded-[1.75rem] p-2 bg-[#080D19] border border-white/10">
                  <div className="w-full h-full rounded-[1.35rem] overflow-hidden border border-white/6">
                    <PlaceholderWireframe index={index} title={slot.title} />
                  </div>
                </div>
              )}

              <figcaption className="text-center space-y-1">
                <h3 className="font-display text-sm font-bold text-white">{slot.title}</h3>
                <p className="text-xs text-[#A7B5CC] leading-relaxed">{slot.caption}</p>
              </figcaption>
            </figure>
          );
        })}
      </div>

      {!hasRealScreenshots && (
        <p className="text-xs text-[#A7B5CC] text-center max-w-2xl mx-auto leading-relaxed">
          These frames are replaceable placeholder slots rather than fabricated app captures. Add your actual Android app screenshot paths or HTTPS URLs in{' '}
          <span className="font-mono text-white">APP_SCREENSHOTS</span> inside{' '}
          <span className="font-mono text-white">src/config/siteConfig.ts</span> to display them automatically.
        </p>
      )}

      {/* Lightbox for real screenshots */}
      {activeShot && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={activeShot.title}
          onClick={() => setActiveShot(null)}
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-sm w-full bg-[#101A2C] border border-white/15 rounded-2xl p-3 space-y-3 shadow-2xl"
          >
            <button
              type="button"
              onClick={() => setActiveShot(null)}
              aria-label="Close screenshot preview"
              className="absolute top-3 right-3 z-10 w-9 h-9 rounded-full bg-[#080D19]/90 border border-white/20 text-white flex items-center justify-center hover:border-[#00D5FF] transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
            <img
              src={activeShot.imageUrl}
              alt={activeShot.alt}
              referrerPolicy="no-referrer"
              className="w-full max-h-[75vh] object-contain rounded-xl bg-[#080D19]"
            />
            <div className="px-1 pb-1">
              <p className="font-display text-sm font-bold text-white">{activeShot.title}</p>
              <p className="text-xs text-[#A7B5CC]">{activeShot.caption}</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
