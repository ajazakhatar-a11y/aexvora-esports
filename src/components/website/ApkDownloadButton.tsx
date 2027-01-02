import React, { useState } from 'react';
import { AlertCircle, CheckCircle2, Download } from 'lucide-react';
import { APK_DOWNLOAD_URL, SITE_CONFIG, validateApkUrl } from '../../config/siteConfig';

interface ApkDownloadButtonProps {
  label?: string;
  size?: 'sm' | 'md' | 'lg';
  variant?: 'primary' | 'compact';
  className?: string;
  showStatusNote?: boolean;
  onClick?: () => void;
}

/**
 * Single reusable direct APK download trigger shared across Header, Hero, and CTA.
 * Strictly reads APK_DOWNLOAD_URL from siteConfig.ts and never redirects to app stores.
 */
export const ApkDownloadButton: React.FC<ApkDownloadButtonProps> = ({
  label = 'Download APK',
  size = 'md',
  variant = 'primary',
  className = '',
  showStatusNote = false,
  onClick,
}) => {
  const [status, setStatus] = useState<'idle' | 'starting' | 'error'>('idle');
  const [errorMessage, setErrorMessage] = useState('');

  const validation = validateApkUrl(APK_DOWNLOAD_URL);

  const sizeClasses =
    size === 'sm'
      ? 'px-4 py-2 min-h-[40px] text-xs sm:text-sm'
      : size === 'lg'
        ? 'px-7 py-3.5 min-h-[52px] text-sm sm:text-base'
        : 'px-6 py-3 min-h-[48px] text-sm';

  const handleDownload = (e: React.MouseEvent<HTMLAnchorElement>) => {
    onClick?.();

    if (!validation.isValid) {
      e.preventDefault();
      setStatus('error');
      setErrorMessage(
        validation.reason || 'APK download link is currently unavailable.'
      );
      return;
    }

    setErrorMessage('');
    setStatus('starting');

    // Clear visual confirmation notice after a short moment (does not claim install completion).
    window.setTimeout(() => {
      setStatus((prev) => (prev === 'starting' ? 'idle' : prev));
    }, 4500);
  };

  if (!validation.isValid) {
    return (
      <div className={variant === 'compact' ? 'inline-flex flex-col items-end' : 'space-y-2'}>
        <button
          type="button"
          disabled
          aria-disabled="true"
          title={validation.reason}
          className={`inline-flex items-center justify-center gap-2 rounded-xl font-semibold whitespace-nowrap shrink-0 bg-[#14213A] border border-white/10 text-[#A7B5CC] cursor-not-allowed ${sizeClasses} ${className}`}
        >
          <AlertCircle className="w-4 h-4 shrink-0 text-amber-400" />
          <span>Download Unavailable</span>
        </button>
        {showStatusNote && (
          <p role="alert" className="text-xs text-amber-300/90 leading-relaxed max-w-md">
            {validation.reason} Update <span className="font-mono text-white">APK_DOWNLOAD_URL</span> in{' '}
            <span className="font-mono text-white">src/config/siteConfig.ts</span> to enable direct downloads.
          </p>
        )}
      </div>
    );
  }

  return (
    <div className={variant === 'compact' ? 'inline-flex' : 'space-y-2'}>
      <a
        href={APK_DOWNLOAD_URL}
        download={SITE_CONFIG.APK_FILENAME}
        rel="noopener noreferrer"
        onClick={handleDownload}
        className={`cz-site-btn-primary inline-flex items-center justify-center gap-2 rounded-xl font-semibold whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00D5FF] focus-visible:ring-offset-2 focus-visible:ring-offset-[#080D19] ${sizeClasses} ${className}`}
      >
        <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
        <span>{status === 'starting' ? 'Starting Download...' : label}</span>
      </a>

      {showStatusNote && status === 'starting' && (
        <p role="status" className="inline-flex items-center gap-1.5 text-xs text-[#00D5FF]">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>
            Download request sent for {SITE_CONFIG.APK_FILENAME}. If it does not begin, check your browser downloads or allow downloads from this host.
          </span>
        </p>
      )}

      {showStatusNote && status === 'error' && errorMessage && (
        <p role="alert" className="inline-flex items-center gap-1.5 text-xs text-rose-300">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>{errorMessage}</span>
        </p>
      )}
    </div>
  );
};
