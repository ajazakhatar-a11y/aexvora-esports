import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BellRing,
  CheckCircle2,
  ExternalLink,
  Image,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { updateNotificationPrefs } from '../../services/authService';
import { showLocalBrowserNotification } from '../../services/notificationService';
import {
  DeviceAndroidInfo,
  PermissionState,
  formatPermissionStatusLabel,
  getManagedPermissionsSnapshot,
  hasCompletedPermissionOnboarding,
  markPermissionOnboardingCompleted,
  openAndroidAppSettings,
  requestNotificationPermissionState,
  subscribeAppResume,
} from '../../services/permissionService';
import { NotificationPrefs } from '../../types';
import { AexvoraLogo } from './Logo';

const FALLBACK_PREFS: NotificationPrefs = {
  registration: true,
  roomPublished: true,
  results: true,
  teamInvites: true,
  announcements: true,
  pushEnabled: true,
};

export const PermissionOnboardingModal: React.FC = () => {
  const { authReady, firebaseUser, profile, privateAccount, refreshSession } = useAuth();
  const { showToast } = useToast();

  const [visible, setVisible] = useState(false);
  const [notifStatus, setNotifStatus] = useState<PermissionState>('prompt');
  const [deviceInfo, setDeviceInfo] = useState<DeviceAndroidInfo | null>(null);
  const [requesting, setRequesting] = useState(false);
  const [inlineNotice, setInlineNotice] = useState<string | null>(null);
  const syncedUidRef = useRef<string | null>(null);

  const uid = firebaseUser?.uid || '';

  const evaluateOnboardingState = useCallback(async () => {
    if (!authReady || !uid) {
      setVisible(false);
      return;
    }

    const snapshot = await getManagedPermissionsSnapshot();
    const notifItem = snapshot.items.find((item) => item.key === 'notifications');
    const currentStatus = notifItem?.status ?? 'unsupported';

    setDeviceInfo(snapshot.device);
    setNotifStatus(currentStatus);

    if (
      currentStatus === 'granted' &&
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

    if (currentStatus === 'granted' || currentStatus === 'unsupported') {
      markPermissionOnboardingCompleted(uid);
      setVisible(false);
      return;
    }

    if (!hasCompletedPermissionOnboarding(uid)) {
      setVisible(true);
    } else {
      setVisible(false);
    }
  }, [authReady, uid, privateAccount]);

  useEffect(() => {
    void evaluateOnboardingState();
  }, [evaluateOnboardingState]);

  useEffect(() => {
    if (!visible || !uid) return;
    return subscribeAppResume(() => {
      void evaluateOnboardingState();
    });
  }, [visible, uid, evaluateOnboardingState]);

  if (!visible || !uid) {
    return null;
  }

  const handleSkip = () => {
    markPermissionOnboardingCompleted(uid);
    setVisible(false);
    showToast(
      'You can review or enable permissions anytime in Profile → App Permissions.',
      'info'
    );
  };

  const handleContinueNotifications = async () => {
    setInlineNotice(null);

    if (notifStatus === 'permanently_denied') {
      const opened = await openAndroidAppSettings('notifications');
      if (!opened.opened && opened.fallbackMessage) {
        setInlineNotice(opened.fallbackMessage);
      }
      return;
    }

    setRequesting(true);
    try {
      const { status, device } = await requestNotificationPermissionState();
      setDeviceInfo(device);
      setNotifStatus(status);

      const basePrefs = privateAccount?.notificationPrefs || FALLBACK_PREFS;

      if (status === 'granted') {
        await updateNotificationPrefs(uid, {
          ...basePrefs,
          pushEnabled: true,
        }).catch(() => {});
        await refreshSession().catch(() => {});
        markPermissionOnboardingCompleted(uid);
        await showLocalBrowserNotification(
          'CLUTCHZONE Alerts Ready',
          'You will receive match reminders, Room IDs, and wallet notifications.',
          'clutchzone_welcome'
        );
        showToast('Match & wallet notifications enabled!', 'success');
        setVisible(false);
      } else if (status === 'denied') {
        await updateNotificationPrefs(uid, {
          ...basePrefs,
          pushEnabled: false,
        }).catch(() => {});
        setInlineNotice(
          'Notifications were not allowed. Tap Continue to try again, or Skip to continue without alerts.'
        );
      } else if (status === 'permanently_denied') {
        await updateNotificationPrefs(uid, {
          ...basePrefs,
          pushEnabled: false,
        }).catch(() => {});
        setInlineNotice(
          'Notifications are disabled in Android system settings. Open App Settings to allow them, or tap Skip.'
        );
      } else {
        markPermissionOnboardingCompleted(uid);
        setVisible(false);
      }
    } finally {
      setRequesting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0B0C0E]/88 backdrop-blur-md flex items-end sm:items-center justify-center p-3 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="permission-onboarding-title"
    >
      <div className="w-full max-w-md bg-[#13151A] border border-white/15 rounded-2xl p-5 sm:p-6 space-y-5 shadow-[0_24px_60px_rgba(0,0,0,0.85)] my-auto">
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-2">
            <AexvoraLogo size="sm" />
            <h2
              id="permission-onboarding-title"
              className="font-display text-2xl font-bold text-[#F5F7FA] leading-tight"
            >
              Welcome{profile?.username ? `, ${profile.username}` : ''} — Match Permissions
            </h2>
            <p className="text-xs text-[#8E95A5] leading-relaxed">
              Before requesting Android access, here is exactly what CLUTCHZONE uses and why.
              Every feature works even if you skip.
            </p>
          </div>
          <button
            type="button"
            onClick={handleSkip}
            aria-label="Skip permission setup"
            className="min-h-[44px] min-w-[44px] -mt-1 -mr-1 rounded-xl bg-[#0B0C0E] border border-white/10 text-[#8E95A5] hover:text-white flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Permission 1: Notifications */}
        <div className="bg-[#0B0C0E] border border-white/10 rounded-xl p-4 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-[#A3FF12]/15 border border-[#A3FF12]/30 flex items-center justify-center shrink-0">
                <BellRing className="w-5 h-5 text-[#A3FF12]" />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-[#F5F7FA]">
                  Tournament &amp; Wallet Notifications
                </h3>
                <p className="text-[11px] font-mono text-[#8E95A5]">
                  {deviceInfo?.isNativeAndroid
                    ? deviceInfo.requiresPostNotifications
                      ? 'Android 13+ POST_NOTIFICATIONS'
                      : 'Android System Notifications'
                    : 'Device Alert Permission'}
                </p>
              </div>
            </div>
            <span className="text-[11px] font-semibold text-[#A3FF12] shrink-0">
              {formatPermissionStatusLabel(notifStatus)}
            </span>
          </div>

          <ul className="space-y-1.5 text-xs text-[#C5CBD6] pl-1">
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#A3FF12] shrink-0 mt-0.5" />
              <span>Tournament registration confirmations &amp; slot updates</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#A3FF12] shrink-0 mt-0.5" />
              <span>Match countdown reminders &amp; Room ID alerts</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#A3FF12] shrink-0 mt-0.5" />
              <span>Important Rupee wallet, deposit &amp; prize notifications</span>
            </li>
          </ul>
        </div>

        {/* Permission 2: Photos & Media (Photo Picker) */}
        <div className="bg-[#0B0C0E] border border-white/10 rounded-xl p-4 space-y-2">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center shrink-0">
                <Image className="w-5 h-5 text-[#A3FF12]" />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-[#F5F7FA]">
                  Photos &amp; Media Uploads
                </h3>
                <p className="text-[11px] text-[#8E95A5]">
                  Android Photo Picker · No storage permission required
                </p>
              </div>
            </div>
          </div>
          <p className="text-xs text-[#8E95A5] leading-relaxed">
            When you upload an avatar, match scorecard, or UPI proof, Android opens the system Photo
            Picker for just the image you select.
          </p>
        </div>

        {/* Privacy transparency */}
        <div className="flex items-start gap-2.5 text-[11px] text-[#8E95A5] bg-[#1A1D24]/60 border border-white/8 rounded-xl px-3.5 py-2.5">
          <ShieldCheck className="w-4 h-4 text-[#A3FF12] shrink-0 mt-0.5" />
          <span>
            CLUTCHZONE does not request Camera, Microphone, or Location permissions unless a
            feature actively requires them.
          </span>
        </div>

        {inlineNotice && (
          <div className="text-xs text-amber-200 bg-amber-500/10 border border-amber-500/30 rounded-xl px-3.5 py-2.5 leading-relaxed">
            {inlineNotice}
          </div>
        )}

        {/* Actions */}
        <div className="grid grid-cols-2 gap-3 pt-1">
          <button
            type="button"
            onClick={handleSkip}
            disabled={requesting}
            className="min-h-[46px] px-4 rounded-xl bg-[#0B0C0E] border border-white/15 text-xs font-bold text-[#F5F7FA] hover:bg-[#1A1D24] disabled:opacity-50 cursor-pointer"
          >
            Skip
          </button>

          {notifStatus === 'permanently_denied' ? (
            <button
              type="button"
              onClick={() => void handleContinueNotifications()}
              className="min-h-[46px] px-4 rounded-xl bg-[#A3FF12] text-[#0B0C0E] text-xs font-extrabold uppercase tracking-wide hover:bg-[#B8FF47] inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              App Settings
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void handleContinueNotifications()}
              disabled={requesting}
              className="min-h-[46px] px-4 rounded-xl bg-[#A3FF12] text-[#0B0C0E] text-xs font-extrabold uppercase tracking-wide hover:bg-[#B8FF47] disabled:opacity-50 cursor-pointer"
            >
              {requesting
                ? 'Requesting...'
                : notifStatus === 'denied'
                  ? 'Allow Again'
                  : 'Continue'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
