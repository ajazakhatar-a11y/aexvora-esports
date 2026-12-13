import React from 'react';

interface LogoProps {
  size?: 'sm' | 'md' | 'lg';
  showTagline?: boolean;
}

export const AexvoraLogo: React.FC<LogoProps> = ({ size = 'md', showTagline = false }) => {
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
        {/* Sharp geometric A apex */}
        <path
          d="M20 7L31 32H25.2L20 19.6L14.8 32H9L20 7Z"
          fill="#F5F7FA"
        />
        {/* Neon lime tactical crossbar */}
        <path
          d="M15.2 25.5L20 22.8L24.8 25.5L23.4 28.5H16.6L15.2 25.5Z"
          fill="#A3FF12"
        />
      </svg>
      <div className="flex flex-col leading-none">
        <span className={`font-display font-bold text-[#F5F7FA] whitespace-nowrap ${textClass}`}>
          AEXVORA <span className="text-[#A3FF12]">ESPORTS</span>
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
