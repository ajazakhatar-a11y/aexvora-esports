import React, { useState } from 'react';
import { Check, Copy, Download, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../../hooks/usePWAInstall';
import { isNativeAndroidApp } from '../../utils/platform';

interface PWAInstallButtonProps {
  variant?: 'header' | 'inline' | 'card';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = 'header' }) => {
  const { isInstallable, isInstalled, isIOS, isAndroid, isInIframe, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  if (isInstalled || isNativeAndroidApp()) {
    return null;
  }

  const handleAction = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (!accepted) {
        setShowGuide(true);
      }
      return;
    }
    setShowGuide(true);
  };

  const handleCopyUrl = async () => {
    try {
      const url = typeof window !== 'undefined' ? window.location.origin : '';
      if (url && navigator.clipboard) {
        await navigator.clipboard.writeText(url);
        setCopiedLink(true);
        window.setTimeout(() => setCopiedLink(false), 2000);
      }
    } catch {
      // Clipboard unavailable
    }
  };

  if (variant === 'header' && !isInstallable && !isIOS && !isAndroid) {
    return null;
  }

  return (
    <>
      {variant === 'header' && (
        <button
          type="button"
          onClick={() => void handleAction()}
          className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-xl cz-glow-btn text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          Install App
        </button>
      )}

      {variant === 'inline' && (
        <button
          type="button"
          onClick={() => void handleAction()}
          className="w-full min-h-[44px] flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#0B1730] border border-[#38BDF8]/30 text-[#BAE6FD] text-xs font-semibold hover:bg-[#11244A] transition-colors cursor-pointer"
        >
          <Smartphone className="w-4 h-4 text-[#38BDF8]" />
          {isInstallable ? 'Install CLUTCHZONE App (No Play Store Needed)' : 'How to Install App on Mobile'}
        </button>
      )}

      {variant === 'card' && (
        <section className="relative overflow-hidden cz-glow-card rounded-2xl p-5 space-y-4">
          <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[2px] cz-glow-line" />
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <h3 className="font-display text-lg font-bold text-white flex items-center gap-2">
                <Smartphone className="w-5 h-5 text-[#38BDF8]" />
                Install CLUTCHZONE Mobile App
              </h3>
              <p className="text-xs text-slate-300/80">
                Install CLUTCHZONE directly from Chrome or Safari onto your home screen without Google Play Store.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleAction()}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 rounded-xl cz-glow-btn font-semibold text-sm shrink-0 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              {isInstallable ? 'Install App Now' : 'Install Guide'}
            </button>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-[#38BDF8]/14 text-xs">
            <span className="text-slate-400 truncate font-mono">
              {typeof window !== 'undefined' ? window.location.origin : ''}
            </span>
            <button
              type="button"
              onClick={() => void handleCopyUrl()}
              className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-lg bg-[#0B1730] border border-[#38BDF8]/25 text-slate-200 font-semibold hover:border-[#38BDF8]/50 hover:text-white transition-colors self-start sm:self-auto shrink-0 cursor-pointer"
            >
              {copiedLink ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[#38BDF8]" />
                  Link Copied
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-[#38BDF8]" />
                  Copy Website Link
                </>
              )}
            </button>
          </div>
        </section>
      )}

      {showGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#03060E]/75 backdrop-blur-md p-4">
          <div className="relative overflow-hidden w-full max-w-md rounded-2xl cz-glow-card p-6 space-y-4">
            <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[2px] cz-glow-line" />
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#0B1A36] border border-[#38BDF8]/35 flex items-center justify-center text-[#38BDF8]">
                  {isIOS ? <Share className="w-4 h-4" /> : <Smartphone className="w-4 h-4" />}
                </div>
                <div>
                  <h3 className="font-display text-lg font-bold text-white">
                    {isIOS ? 'Install on iPhone / iPad' : 'Install CLUTCHZONE App'}
                  </h3>
                  <p className="text-xs text-slate-400">Direct browser download · No Play Store needed</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close install guide"
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-[#10203E] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="space-y-2.5 text-sm text-slate-200 cz-glow-inset rounded-xl p-4">
                <li>
                  1. Open this link in <span className="text-[#38BDF8] font-semibold">Safari</span>.
                </li>
                <li>
                  2. Tap the <span className="text-[#38BDF8] font-semibold">Share</span> button in the bottom toolbar.
                </li>
                <li>
                  3. Scroll down and tap{' '}
                  <span className="text-[#38BDF8] font-semibold">Add to Home Screen</span>.
                </li>
              </ol>
            ) : (
              <ol className="space-y-2.5 text-sm text-slate-200 cz-glow-inset rounded-xl p-4">
                {isInIframe && (
                  <li className="text-[#F87171] text-xs pb-2 border-b border-[#38BDF8]/15">
                    Open the published website link directly in Google Chrome (outside preview frames) to install.
                  </li>
                )}
                <li>
                  1. Open this website link in{' '}
                  <span className="text-[#38BDF8] font-semibold">Google Chrome</span> on Android or Desktop.
                </li>
                <li>
                  2. Tap the <span className="text-[#38BDF8] font-semibold">⋮ Menu</span> in the top-right corner.
                </li>
                <li>
                  3. Tap <span className="text-[#38BDF8] font-semibold">Install app</span> or{' '}
                  <span className="text-[#38BDF8] font-semibold">Add to Home screen</span>.
                </li>
              </ol>
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleCopyUrl()}
                className="flex-1 min-h-[42px] inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-xl bg-[#0B1730] border border-[#38BDF8]/25 text-xs font-semibold text-slate-200 hover:text-white hover:border-[#38BDF8]/50 transition-colors cursor-pointer"
              >
                {copiedLink ? <Check className="w-3.5 h-3.5 text-[#38BDF8]" /> : <Copy className="w-3.5 h-3.5 text-[#38BDF8]" />}
                {copiedLink ? 'Copied App Link!' : 'Copy Website Link'}
              </button>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="min-h-[42px] py-2.5 px-5 rounded-xl cz-glow-btn text-xs font-semibold cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
