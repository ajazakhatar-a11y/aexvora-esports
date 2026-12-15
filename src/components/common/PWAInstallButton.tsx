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

  // In compact header mode, surface directly when native install is ready or on mobile (Android/iOS)
  if (variant === 'header' && !isInstallable && !isIOS && !isAndroid) {
    return null;
  }

  return (
    <>
      {variant === 'header' && (
        <button
          type="button"
          onClick={() => void handleAction()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#A3FF12] text-[#0B0C0E] text-xs font-bold hover:bg-[#B8FF47] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          Install App
        </button>
      )}

      {variant === 'inline' && (
        <button
          type="button"
          onClick={() => void handleAction()}
          className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#1A1D24] border border-[#A3FF12]/35 text-[#A3FF12] text-xs font-bold hover:bg-[#252932] transition-colors cursor-pointer"
        >
          <Smartphone className="w-4 h-4" />
          {isInstallable ? 'Install CLUTCHZONE App (No Play Store Needed)' : 'How to Install App on Mobile'}
        </button>
      )}

      {variant === 'card' && (
        <section className="bg-[#13151A] border border-[#A3FF12]/25 rounded-xl p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <h3 className="font-display text-xl font-bold text-[#F5F7FA] flex items-center gap-2">
                <Smartphone className="w-5 h-5 text-[#A3FF12]" />
                Install CLUTCHZONE Mobile App
              </h3>
              <p className="text-xs text-[#8E95A5]">
                Players can install CLUTCHZONE directly from Chrome or Safari onto their home screen without Google Play Store.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleAction()}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#A3FF12] text-[#0B0C0E] font-bold text-sm hover:bg-[#B8FF47] transition-colors shrink-0 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              {isInstallable ? 'Install App Now' : 'Install Guide'}
            </button>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-white/8 text-xs">
            <span className="text-[#8E95A5] truncate font-mono">
              {typeof window !== 'undefined' ? window.location.origin : ''}
            </span>
            <button
              type="button"
              onClick={() => void handleCopyUrl()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1A1D24] border border-white/10 text-[#F5F7FA] font-semibold hover:bg-[#252932] transition-colors self-start sm:self-auto shrink-0 cursor-pointer"
            >
              {copiedLink ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[#A3FF12]" />
                  Link Copied
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-[#A3FF12]" />
                  Copy Website Link
                </>
              )}
            </button>
          </div>
        </section>
      )}

      {showGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-xl bg-[#13151A] border border-white/12 p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-[#A3FF12]/15 border border-[#A3FF12]/30 flex items-center justify-center text-[#A3FF12]">
                  {isIOS ? <Share className="w-4 h-4" /> : <Smartphone className="w-4 h-4" />}
                </div>
                <div>
                  <h3 className="font-display text-lg font-bold text-[#F5F7FA]">
                    {isIOS ? 'Install on iPhone / iPad' : 'Install CLUTCHZONE App'}
                  </h3>
                  <p className="text-xs text-[#8E95A5]">Direct browser download · No Play Store needed</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close install guide"
                className="p-1.5 rounded-lg text-[#8E95A5] hover:text-white hover:bg-white/5 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="space-y-2.5 text-sm text-[#F5F7FA] bg-[#0B0C0E] border border-white/8 rounded-lg p-4">
                <li>
                  1. Open this link in <span className="text-[#A3FF12] font-semibold">Safari</span>.
                </li>
                <li>
                  2. Tap the <span className="text-[#A3FF12] font-semibold">Share</span> button in the bottom toolbar.
                </li>
                <li>
                  3. Scroll down and tap{' '}
                  <span className="text-[#A3FF12] font-semibold">Add to Home Screen</span>.
                </li>
              </ol>
            ) : (
              <ol className="space-y-2.5 text-sm text-[#F5F7FA] bg-[#0B0C0E] border border-white/8 rounded-lg p-4">
                {isInIframe && (
                  <li className="text-amber-300 text-xs pb-1 border-b border-white/8">
                    Open the published website link directly in Google Chrome (outside preview frames) to install.
                  </li>
                )}
                <li>
                  1. Open this website link in{' '}
                  <span className="text-[#A3FF12] font-semibold">Google Chrome</span> on Android or Desktop.
                </li>
                <li>
                  2. Tap the <span className="text-[#A3FF12] font-semibold">⋮ Menu</span> in the top-right corner.
                </li>
                <li>
                  3. Tap <span className="text-[#A3FF12] font-semibold">Install app</span> or{' '}
                  <span className="text-[#A3FF12] font-semibold">Add to Home screen</span>.
                </li>
              </ol>
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleCopyUrl()}
                className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-lg bg-[#1A1D24] border border-white/10 text-xs font-semibold text-[#F5F7FA] hover:bg-[#252932] cursor-pointer"
              >
                {copiedLink ? <Check className="w-3.5 h-3.5 text-[#A3FF12]" /> : <Copy className="w-3.5 h-3.5 text-[#A3FF12]" />}
                {copiedLink ? 'Copied App Link!' : 'Copy Website Link'}
              </button>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="py-2.5 px-5 rounded-lg bg-[#A3FF12] text-[#0B0C0E] text-xs font-bold hover:bg-[#B8FF47] cursor-pointer"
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
