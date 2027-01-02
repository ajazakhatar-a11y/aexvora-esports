import React, { useState } from 'react';
import { Shield, Trophy, Users, Swords } from 'lucide-react';
import { SITE_CONFIG, WEBSITE_MEDIA } from '../../config/siteConfig';

/**
 * Sleek Android phone mockup displaying a realistic illustrative CLUTCHZONE interface.
 * Clearly labeled as an interface preview below the frame.
 */
export const HeroPhoneMockup: React.FC = () => {
  const [heroImgError, setHeroImgError] = useState(false);

  return (
    <div className="flex flex-col items-center lg:items-end">
      <div className="relative w-full max-w-[300px] sm:max-w-[320px] rounded-[2.5rem] bg-[#0B1222] p-2.5 border border-[#00D5FF]/25 shadow-[0_28px_70px_-20px_rgba(0,0,0,0.92),0_0_50px_-22px_rgba(23,107,255,0.55)]">
        {/* Subtle top speaker notch */}
        <div
          aria-hidden="true"
          className="absolute top-4 left-1/2 -translate-x-1/2 w-20 h-4 rounded-full bg-[#080D19] z-20 flex items-center justify-center"
        >
          <span className="w-8 h-1 rounded-full bg-white/15" />
        </div>

        {/* Phone Screen */}
        <div className="relative rounded-[2rem] bg-[#080D19] overflow-hidden border border-white/8 pt-8 pb-5 px-4 space-y-4">
          {/* App Top Bar */}
          <div className="flex items-center justify-between pt-2">
            <div className="flex items-center gap-2">
              <span className="w-6 h-6 rounded-md bg-[#176BFF] flex items-center justify-center text-[10px] font-extrabold text-white">
                CZ
              </span>
              <span className="font-display text-sm font-bold tracking-tight text-white">
                CLUTCH<span className="text-[#00D5FF]">ZONE</span>
              </span>
            </div>
            <span className="text-[11px] font-medium text-[#A7B5CC]">Android</span>
          </div>

          {/* Visual Arena Card */}
          <div className="relative rounded-2xl overflow-hidden bg-[#101A2C] border border-white/10 aspect-[16/10]">
            {!heroImgError ? (
              <img
                src={WEBSITE_MEDIA.heroBanner}
                alt="CLUTCHZONE Free Fire esports artwork"
                referrerPolicy="no-referrer"
                onError={() => setHeroImgError(true)}
                className="w-full h-full object-cover object-right"
              />
            ) : (
              <div className="w-full h-full bg-[#14213A] flex items-center justify-center">
                <Swords className="w-8 h-8 text-[#00D5FF]/70" />
              </div>
            )}
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-t from-[#080D19]/95 via-[#080D19]/35 to-transparent"
            />
            <div className="absolute inset-x-3 bottom-3 space-y-0.5">
              <p className="text-[11px] font-medium text-[#00D5FF]">Battle Royale Scrims</p>
              <p className="font-display text-sm font-bold text-white leading-tight">
                {SITE_CONFIG.APP_NAME} Arena
              </p>
            </div>
          </div>

          {/* Format Preview Rows */}
          <div className="space-y-2">
            <p className="text-[11px] font-semibold text-[#A7B5CC]">Tournament Formats</p>
            <div className="space-y-2">
              {[
                { icon: Swords, label: 'Solo Custom Matches', meta: 'Individual rank' },
                { icon: Users, label: 'Duo & Squad Battles', meta: 'Team coordination' },
                { icon: Trophy, label: 'Standings & Results', meta: 'Verified tables' },
              ].map(({ icon: Icon, label, meta }) => (
                <div
                  key={label}
                  className="flex items-center justify-between gap-2.5 rounded-xl bg-[#14213A]/90 border border-white/8 px-3 py-2.5"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Icon className="w-4 h-4 text-[#00D5FF] shrink-0" aria-hidden="true" />
                    <span className="text-xs font-medium text-white truncate">{label}</span>
                  </div>
                  <span className="text-[10px] text-[#A7B5CC] whitespace-nowrap shrink-0">
                    {meta}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Bottom Safe Indicator */}
          <div className="pt-2 flex items-center justify-center gap-1.5 text-[11px] text-[#A7B5CC]">
            <Shield className="w-3.5 h-3.5 text-[#00D5FF]" aria-hidden="true" />
            <span>Direct Android APK</span>
          </div>
          <div aria-hidden="true" className="mx-auto w-24 h-1 rounded-full bg-white/20" />
        </div>
      </div>

      <p className="mt-3 text-xs text-[#A7B5CC]/80 text-center lg:text-right">
        Illustrative interface preview · Actual app UI may vary by release
      </p>
    </div>
  );
};
