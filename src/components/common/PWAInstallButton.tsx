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
          className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          Install App
        </button>
      )}

      {variant === 'inline' && (
        <button
          type="button"
          onClick={() => void handleAction()}
          className="w-full min-h-[44px] flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#EFF6FF] border border-blue-200 text-slate-900 text-xs font-semibold hover:bg-blue-100 transition-colors cursor-pointer"
        >
          <Smartphone className="w-4 h-4 text-[#2563EB]" />
          {isInstallable ? 'Install CLUTCHZONE App (No Play Store Needed)' : 'How to Install App on Mobile'}
        </button>
      )}

      {variant === 'card' && (
        <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <h3 className="font-display text-lg font-bold text-slate-900 flex items-center gap-2">
                <Smartphone className="w-5 h-5 text-[#2563EB]" />
                Install CLUTCHZONE Mobile App
              </h3>
              <p className="text-xs text-slate-500">
                Install CLUTCHZONE directly from Chrome or Safari onto your home screen without Google Play Store.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleAction()}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-semibold text-sm transition-colors shrink-0 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              {isInstallable ? 'Install App Now' : 'Install Guide'}
            </button>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-slate-100 text-xs">
            <span className="text-slate-500 truncate font-mono">
              {typeof window !== 'undefined' ? window.location.origin : ''}
            </span>
            <button
              type="button"
              onClick={() => void handleCopyUrl()}
              className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-slate-800 font-semibold hover:bg-slate-50 transition-colors self-start sm:self-auto shrink-0 cursor-pointer"
            >
              {copiedLink ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  Link Copied
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-[#2563EB]" />
                  Copy Website Link
                </>
              )}
            </button>
          </div>
        </section>
      )}

      {showGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl bg-white border border-slate-200 p-6 shadow-xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#EFF6FF] border border-blue-200 flex items-center justify-center text-[#2563EB]">
                  {isIOS ? <Share className="w-4 h-4" /> : <Smartphone className="w-4 h-4" />}
                </div>
                <div>
                  <h3 className="font-display text-lg font-bold text-slate-900">
                    {isIOS ? 'Install on iPhone / iPad' : 'Install CLUTCHZONE App'}
                  </h3>
                  <p className="text-xs text-slate-500">Direct browser download · No Play Store needed</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close install guide"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="space-y-2.5 text-sm text-slate-700 bg-slate-50 border border-slate-200 rounded-xl p-4">
                <li>
                  1. Open this link in <span className="text-[#2563EB] font-semibold">Safari</span>.
                </li>
                <li>
                  2. Tap the <span className="text-[#2563EB] font-semibold">Share</span> button in the bottom toolbar.
                </li>
                <li>
                  3. Scroll down and tap{' '}
                  <span className="text-[#2563EB] font-semibold">Add to Home Screen</span>.
                </li>
              </ol>
            ) : (
              <ol className="space-y-2.5 text-sm text-slate-700 bg-slate-50 border border-slate-200 rounded-xl p-4">
                {isInIframe && (
                  <li className="text-amber-700 text-xs pb-2 border-b border-slate-200">
                    Open the published website link directly in Google Chrome (outside preview frames) to install.
                  </li>
                )}
                <li>
                  1. Open this website link in{' '}
                  <span className="text-[#2563EB] font-semibold">Google Chrome</span> on Android or Desktop.
                </li>
                <li>
                  2. Tap the <span className="text-[#2563EB] font-semibold">⋮ Menu</span> in the top-right corner.
                </li>
                <li>
                  3. Tap <span className="text-[#2563EB] font-semibold">Install app</span> or{' '}
                  <span className="text-[#2563EB] font-semibold">Add to Home screen</span>.
                </li>
              </ol>
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleCopyUrl()}
                className="flex-1 min-h-[42px] inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-xl bg-white border border-slate-300 text-xs font-semibold text-slate-800 hover:bg-slate-50 transition-colors cursor-pointer"
              >
                {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5 text-[#2563EB]" />}
                {copiedLink ? 'Copied App Link!' : 'Copy Website Link'}
              </button>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="min-h-[42px] py-2.5 px-5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold transition-colors cursor-pointer"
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
