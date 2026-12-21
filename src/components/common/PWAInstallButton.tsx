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
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gradient-to-r from-[#168BFF] to-[#0EA5E9] text-white text-xs font-bold hover:from-[#0E77E5] hover:to-[#0284C7] transition-all whitespace-nowrap shrink-0 cursor-pointer shadow-sm"
        >
          <Download className="w-3.5 h-3.5" />
          Install App
        </button>
      )}

      {variant === 'inline' && (
        <button
          type="button"
          onClick={() => void handleAction()}
          className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#E0F2FE] border border-[#93C5FD] text-[#102A43] text-xs font-bold hover:bg-[#BAE6FD] transition-colors cursor-pointer"
        >
          <Smartphone className="w-4 h-4 text-[#168BFF]" />
          {isInstallable ? 'Install CLUTCHZONE App (No Play Store Needed)' : 'How to Install App on Mobile'}
        </button>
      )}

      {variant === 'card' && (
        <section className="bg-white border border-[#DCE9F8] rounded-2xl p-6 space-y-4 shadow-[0_4px_20px_rgba(22,139,255,0.06)]">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <h3 className="font-display text-xl font-bold text-[#102A43] flex items-center gap-2">
                <Smartphone className="w-5 h-5 text-[#168BFF]" />
                Install CLUTCHZONE Mobile App
              </h3>
              <p className="text-xs text-[#5A7184]">
                Players can install CLUTCHZONE directly from Chrome or Safari onto their home screen without Google Play Store.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleAction()}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#168BFF] to-[#0EA5E9] text-white font-bold text-sm hover:from-[#0E77E5] hover:to-[#0284C7] transition-all shrink-0 cursor-pointer shadow-sm"
            >
              <Download className="w-4 h-4" />
              {isInstallable ? 'Install App Now' : 'Install Guide'}
            </button>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-[#EBF2FA] text-xs">
            <span className="text-[#5A7184] truncate font-mono">
              {typeof window !== 'undefined' ? window.location.origin : ''}
            </span>
            <button
              type="button"
              onClick={() => void handleCopyUrl()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F4F9FF] border border-[#DCE9F8] text-[#172B4D] font-semibold hover:bg-[#E0F2FE] transition-colors self-start sm:self-auto shrink-0 cursor-pointer"
            >
              {copiedLink ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-500" />
                  Link Copied
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-[#168BFF]" />
                  Copy Website Link
                </>
              )}
            </button>
          </div>
        </section>
      )}

      {showGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#102A43]/45 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl bg-white border border-[#DCE9F8] p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#E0F2FE] border border-[#93C5FD] flex items-center justify-center text-[#168BFF]">
                  {isIOS ? <Share className="w-4 h-4" /> : <Smartphone className="w-4 h-4" />}
                </div>
                <div>
                  <h3 className="font-display text-lg font-bold text-[#102A43]">
                    {isIOS ? 'Install on iPhone / iPad' : 'Install CLUTCHZONE App'}
                  </h3>
                  <p className="text-xs text-[#5A7184]">Direct browser download · No Play Store needed</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close install guide"
                className="p-1.5 rounded-xl text-[#5A7184] hover:text-[#102A43] hover:bg-[#F4F9FF] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="space-y-2.5 text-sm text-[#172B4D] bg-[#F4F9FF] border border-[#DCE9F8] rounded-xl p-4">
                <li>
                  1. Open this link in <span className="text-[#168BFF] font-semibold">Safari</span>.
                </li>
                <li>
                  2. Tap the <span className="text-[#168BFF] font-semibold">Share</span> button in the bottom toolbar.
                </li>
                <li>
                  3. Scroll down and tap{' '}
                  <span className="text-[#168BFF] font-semibold">Add to Home Screen</span>.
                </li>
              </ol>
            ) : (
              <ol className="space-y-2.5 text-sm text-[#172B4D] bg-[#F4F9FF] border border-[#DCE9F8] rounded-xl p-4">
                {isInIframe && (
                  <li className="text-amber-700 text-xs pb-1 border-b border-[#DCE9F8]">
                    Open the published website link directly in Google Chrome (outside preview frames) to install.
                  </li>
                )}
                <li>
                  1. Open this website link in{' '}
                  <span className="text-[#168BFF] font-semibold">Google Chrome</span> on Android or Desktop.
                </li>
                <li>
                  2. Tap the <span className="text-[#168BFF] font-semibold">⋮ Menu</span> in the top-right corner.
                </li>
                <li>
                  3. Tap <span className="text-[#168BFF] font-semibold">Install app</span> or{' '}
                  <span className="text-[#168BFF] font-semibold">Add to Home screen</span>.
                </li>
              </ol>
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleCopyUrl()}
                className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-xl bg-[#F4F9FF] border border-[#DCE9F8] text-xs font-semibold text-[#172B4D] hover:bg-[#E0F2FE] cursor-pointer"
              >
                {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5 text-[#168BFF]" />}
                {copiedLink ? 'Copied App Link!' : 'Copy Website Link'}
              </button>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="py-2.5 px-5 rounded-xl bg-gradient-to-r from-[#168BFF] to-[#0EA5E9] text-white text-xs font-bold hover:from-[#0E77E5] hover:to-[#0284C7] cursor-pointer shadow-sm"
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
