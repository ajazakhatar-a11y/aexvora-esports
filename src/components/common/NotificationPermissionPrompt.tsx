import React, { useEffect, useRef, useState } from 'react';
import { BellRing, ShieldCheck, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { updateNotificationPrefs } from '../../services/authService';
import {
  BrowserNotificationPermission,
  checkAppNotificationPermission,
  getBrowserNotificationPermission,
  requestAppNotificationPermission,
  showLocalBrowserNotification,
} from '../../services/notificationService';
import { NotificationPrefs } from '../../types';

const FALLBACK_PREFS: NotificationPrefs = {
  registration: true,
  roomPublished: true,
  results: true,
  teamInvites: true,
  announcements: true,
  pushEnabled: true,
};

export const NotificationPermissionPrompt: React.FC = () => {
  const { authReady, firebaseUser, privateAccount, refreshSession } = useAuth();
  const { showToast } = useToast();

  const [permission, setPermission] = useState<BrowserNotificationPermission>(() =>
    getBrowserNotificationPermission()
  );
  const [visible, setVisible] = useState(false);
  const [requesting, setRequesting] = useState(false);
  const syncedUidRef = useRef<string | null>(null);

  const uid = firebaseUser?.uid;
  const sessionKey = uid ? `clutchzone_notif_prompt_dismissed_${uid}` : '';

  useEffect(() => {
    let active = true;

    if (!authReady || !uid) {
      setVisible(false);
      return () => {
        active = false;
      };
    }

    const syncPermissions = async () => {
      const currentPerm = await checkAppNotificationPermission();
      if (!active) return;
      setPermission(currentPerm);

      if (
        currentPerm === 'granted' &&
        privateAccount?.notificationPrefs &&
        !privateAccount.notificationPrefs.pushEnabled &&
        syncedUidRef.current !== uid
      ) {
        syncedUidRef.current = uid;
        void updateNotificationPrefs(uid, {
          ...privateAccount.notificationPrefs,
          pushEnabled: true,
        }).catch(() => {});
      }

      if (currentPerm !== 'default') {
        setVisible(false);
        return;
      }

      const dismissed =
        typeof window !== 'undefined' &&
        window.sessionStorage?.getItem(sessionKey) === '1';
      if (!dismissed) {
        setVisible(true);
      }
    };

    void syncPermissions();

    return () => {
      active = false;
    };
  }, [authReady, uid, sessionKey, privateAccount]);

  if (!visible || !uid || permission !== 'default') {
    return null;
  }

  const markDismissed = () => {
    if (typeof window !== 'undefined' && window.sessionStorage && sessionKey) {
      window.sessionStorage.setItem(sessionKey, '1');
    }
    setVisible(false);
  };

  const handleAllow = async () => {
    setRequesting(true);
    try {
      const result = await requestAppNotificationPermission();
      setPermission(result);
      const basePrefs = privateAccount?.notificationPrefs || FALLBACK_PREFS;

      if (result === 'granted') {
        await updateNotificationPrefs(uid, {
          ...basePrefs,
          pushEnabled: true,
        }).catch(() => {});
        await refreshSession().catch(() => {});
        await showLocalBrowserNotification(
          'CLUTCHZONE Alerts Enabled',
          'You will now get Room ID, match, and Rupee wallet updates.',
          'clutchzone_welcome'
        );
        showToast('Permissions & match notifications enabled!', 'success');
        setVisible(false);
      } else if (result === 'denied') {
        await updateNotificationPrefs(uid, {
          ...basePrefs,
          pushEnabled: false,
        }).catch(() => {});
        markDismissed();
        showToast('Notifications blocked in device settings. You can enable them anytime in Settings.', 'info');
      } else {
        markDismissed();
      }
    } finally {
      setRequesting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="notif-perm-title"
    >
      <div className="w-full max-w-sm bg-[#13151A] border border-white/15 rounded-3xl p-5 sm:p-6 space-y-4 shadow-[0_20px_50px_rgba(0,0,0,0.7)]">
        <div className="flex items-start justify-between gap-3">
          <div className="w-11 h-11 rounded-2xl bg-[#A3FF12]/15 border border-[#A3FF12]/30 flex items-center justify-center shrink-0">
            <BellRing className="w-5 h-5 text-[#A3FF12]" />
          </div>
          <button
            type="button"
            onClick={markDismissed}
            aria-label="Close notification prompt"
            className="p-1.5 rounded-lg bg-[#0B0C0E] text-[#8E95A5] hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-1.5">
          <h3 id="notif-perm-title" className="font-display text-xl font-bold text-[#F5F7FA]">
            Allow Match Notifications
          </h3>
          <p className="text-xs text-[#8E95A5] leading-relaxed">
            Allow CLUTCHZONE permissions to receive instant Room ID &amp; Password alerts, match updates, and wallet rewards.
          </p>
        </div>

        <div className="flex items-center gap-2 text-[11px] text-[#A3FF12] bg-[#0B0C0E] border border-white/8 rounded-xl px-3 py-2">
          <ShieldCheck className="w-4 h-4 shrink-0" />
          <span>Only important match &amp; wallet updates</span>
        </div>

        <div className="grid grid-cols-2 gap-2.5 pt-1">
          <button
            type="button"
            onClick={markDismissed}
            disabled={requesting}
            className="py-3 px-4 rounded-full bg-[#0B0C0E] border border-white/15 text-xs font-bold text-[#F5F7FA] hover:bg-[#1A1D24] cursor-pointer"
          >
            Not Now
          </button>
          <button
            type="button"
            onClick={handleAllow}
            disabled={requesting}
            className="py-3 px-4 rounded-full bg-[#A3FF12] text-[#0B0C0E] text-xs font-extrabold uppercase tracking-wide hover:bg-[#B8FF47] disabled:opacity-50 cursor-pointer"
          >
            {requesting ? 'Allowing...' : 'Allow'}
          </button>
        </div>
      </div>
    </div>
  );
};
