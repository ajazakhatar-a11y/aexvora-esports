import React from 'react';

interface LogoProps {
  size?: 'sm' | 'md' | 'lg';
  showTagline?: boolean;
}

export const ClutchZoneLogo: React.FC<LogoProps> = ({ size = 'md', showTagline = false }) => {
  const iconDim = size === 'sm' ? 'w-7 h-7' : size === 'lg' ? 'w-11 h-11' : 'w-8 h-8';
  const textClass =
    size === 'sm'
      ? 'text-lg tracking-[0.06em]'
      : size === 'lg'
        ? 'text-3xl tracking-[0.08em]'
        : 'text-xl tracking-[0.06em]';

  return (
    <div className="flex items-center gap-2.5 shrink-0 select-none">
      <svg
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={`${iconDim} shrink-0`}
        aria-hidden="true"
      >
        <rect x="1" y="1" width="38" height="38" rx="8" fill="#13151A" stroke="rgba(255,255,255,0.12)" />
        {/* Sharp geometric ClutchZone C-crest */}
        <path
          d="M27.5 11.5H15.5L10.5 16.5V23.5L15.5 28.5H27.5V23.8H17.4L15.2 21.6V18.4L17.4 16.2H27.5V11.5Z"
          fill="#F5F7FA"
        />
        {/* Neon lime clutch strike */}
        <path
          d="M29.5 14L20.5 21.5H25.5L18.5 29.5L29 20.2H24L29.5 14Z"
          fill="#A3FF12"
        />
      </svg>
      <div className="flex flex-col leading-none">
        <span className={`font-display font-extrabold text-[#F5F7FA] whitespace-nowrap ${textClass}`}>
          CLUTCH<span className="text-[#A3FF12]">ZONE</span>
        </span>
        {showTagline && (
          <span className="text-[10px] tracking-[0.18em] text-[#8E95A5] mt-1 font-medium">
            COMPETE · DOMINATE · CONQUER
          </span>
        )}
      </div>
    </div>
  );
};

export const AexvoraLogo = ClutchZoneLogo;
