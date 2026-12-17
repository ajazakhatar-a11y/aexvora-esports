import React, { useCallback, useEffect, useState } from 'react';
import {
  BellRing,
  CheckCircle2,
  ExternalLink,
  Image,
  Lock,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { updateNotificationPrefs } from '../../services/authService';
import { showLocalBrowserNotification } from '../../services/notificationService';
import {
  DeviceAndroidInfo,
  ManagedPermissionItem,
  PermissionState,
  UnusedPermissionNotice,
  formatPermissionStatusLabel,
  getManagedPermissionsSnapshot,
  openAndroidAppSettings,
  requestNotificationPermissionState,
  subscribeAppResume,
} from '../../services/permissionService';
import { NotificationPrefs } from '../../types';

const DEFAULT_PREFS: NotificationPrefs = {
  registration: true,
  roomPublished: true,
  results: true,
  teamInvites: true,
  announcements: true,
  pushEnabled: true,
};

function getStatusBadgeClasses(status: PermissionState): string {
  switch (status) {
    case 'granted':
      return 'bg-[#A3FF12]/15 border-[#A3FF12]/40 text-[#A3FF12]';
    case 'permanently_denied':
      return 'bg-rose-500/15 border-rose-500/35 text-rose-300';
    case 'denied':
      return 'bg-amber-500/15 border-amber-500/35 text-amber-200';
    case 'system_managed':
      return 'bg-sky-500/15 border-sky-500/35 text-sky-200';
    default:
      return 'bg-white/5 border-white/15 text-[#C5CBD6]';
  }
}

export const AppPermissionsSection: React.FC = () => {
  const { firebaseUser, privateAccount, refreshSession } = useAuth();
  const { showToast } = useToast();

  const [device, setDevice] = useState<DeviceAndroidInfo | null>(null);
  const [items, setItems] = useState<ManagedPermissionItem[]>([]);
  const [unusedHardware, setUnusedHardware] = useState<UnusedPermissionNotice[]>([]);
  const [loading, setLoading] = useState(true);
  const [requestingNotif, setRequestingNotif] = useState(false);

  const loadSnapshot = useCallback(async () => {
    try {
      const snap = await getManagedPermissionsSnapshot();
      setDevice(snap.device);
      setItems(snap.items);
      setUnusedHardware(snap.unusedHardware);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSnapshot();
    return subscribeAppResume(() => {
      void loadSnapshot();
    });
  }, [loadSnapshot]);

  const handleRequestNotifications = async () => {
    if (!firebaseUser) return;
    setRequestingNotif(true);
    try {
      const { status } = await requestNotificationPermissionState();
      await loadSnapshot();

      const basePrefs = privateAccount?.notificationPrefs || DEFAULT_PREFS;
      if (status === 'granted') {
        await updateNotificationPrefs(firebaseUser.uid, {
          ...basePrefs,
          pushEnabled: true,
        }).catch(() => {});
        await refreshSession().catch(() => {});
        await showLocalBrowserNotification(
          'CLUTCHZONE Notifications Enabled',
          'Match alerts, Room IDs, and wallet notifications are now active.',
          'clutchzone_perm_granted'
        );
        showToast('Notification permission granted.', 'success');
      } else if (status === 'denied') {
        await updateNotificationPrefs(firebaseUser.uid, {
          ...basePrefs,
          pushEnabled: false,
        }).catch(() => {});
        showToast('Notification permission denied. Tap Allow again or enable in Settings.', 'info');
      } else if (status === 'permanently_denied') {
        await updateNotificationPrefs(firebaseUser.uid, {
          ...basePrefs,
          pushEnabled: false,
        }).catch(() => {});
        showToast(
          'Notifications are blocked in Android Settings. Use Open App Settings to enable them.',
          'info'
        );
      }
    } finally {
      setRequestingNotif(false);
    }
  };

  const handleOpenSettings = async (target: 'app_details' | 'notifications' = 'notifications') => {
    const result = await openAndroidAppSettings(target);
    if (!result.opened && result.fallbackMessage) {
      showToast(result.fallbackMessage, 'info');
    }
  };

  return (
    <section
      id="app-permissions"
      className="bg-[#13151A] border border-white/8 rounded-xl p-5 sm:p-6 space-y-5 scroll-mt-20"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/8 pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[#A3FF12]" />
            <h3 className="font-display text-xl font-bold text-[#F5F7FA]">App Permissions</h3>
          </div>
          <p className="text-xs text-[#8E95A5]">
            {device?.isNativeAndroid
              ? `Android ${device.osVersion}${device.apiLevel ? ` (API ${device.apiLevel})` : ''} · Least-privilege runtime access`
              : 'Device runtime permissions & Android privacy controls'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadSnapshot()}
          className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3.5 rounded-lg bg-[#0B0C0E] border border-white/10 text-xs font-semibold text-[#F5F7FA] hover:border-[#A3FF12]/40 transition-colors self-start sm:self-auto cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5 text-[#A3FF12]" />
          Refresh Status
        </button>
      </div>

      {loading ? (
        <div className="space-y-3">
          <div className="h-24 rounded-xl bg-[#0B0C0E] animate-pulse" />
          <div className="h-24 rounded-xl bg-[#0B0C0E] animate-pulse" />
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {items.map((item) => {
              const isNotifications = item.key === 'notifications';
              const Icon = isNotifications ? BellRing : Image;

              return (
                <div
                  key={item.key}
                  className="bg-[#0B0C0E] border border-white/10 rounded-xl p-4 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-[#13151A] border border-white/10 flex items-center justify-center shrink-0">
                          <Icon className="w-5 h-5 text-[#A3FF12]" />
                        </div>
                        <div className="min-w-0">
                          <h4 className="text-sm font-bold text-[#F5F7FA]">{item.title}</h4>
                          <p className="text-[11px] font-mono text-[#8E95A5] truncate">
                            {item.androidPermissionName}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`inline-flex items-center px-2.5 py-1 rounded-md border text-[11px] font-semibold shrink-0 ${getStatusBadgeClasses(
                          item.status
                        )}`}
                      >
                        {formatPermissionStatusLabel(item.status)}
                      </span>
                    </div>

                    <p className="text-xs text-[#8E95A5] leading-relaxed">{item.summary}</p>

                    <ul className="space-y-1 text-xs text-[#C5CBD6]">
                      {item.reasons.map((reason) => (
                        <li key={reason} className="flex items-start gap-2">
                          <CheckCircle2 className="w-3.5 h-3.5 text-[#A3FF12] shrink-0 mt-0.5" />
                          <span>{reason}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {isNotifications && (
                    <div className="pt-2 border-t border-white/6 flex flex-wrap items-center gap-2">
                      {item.canRequestInApp && (
                        <button
                          type="button"
                          onClick={() => void handleRequestNotifications()}
                          disabled={requestingNotif}
                          className="min-h-[44px] px-4 rounded-lg bg-[#A3FF12] text-[#0B0C0E] text-xs font-extrabold hover:bg-[#B8FF47] disabled:opacity-50 cursor-pointer"
                        >
                          {requestingNotif
                            ? 'Requesting...'
                            : item.status === 'denied'
                              ? 'Request Again'
                              : 'Allow Notifications'}
                        </button>
                      )}

                      {(item.requiresSettingsRedirect ||
                        item.status === 'denied' ||
                        (item.status === 'granted' && device?.isNativeAndroid)) && (
                        <button
                          type="button"
                          onClick={() => void handleOpenSettings('notifications')}
                          className={`min-h-[44px] px-4 rounded-lg inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer ${
                            item.requiresSettingsRedirect
                              ? 'bg-[#A3FF12] text-[#0B0C0E] hover:bg-[#B8FF47]'
                              : 'bg-[#13151A] border border-white/15 text-[#F5F7FA] hover:bg-[#1A1D24]'
                          }`}
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          Open Android App Settings
                        </button>
                      )}

                      {item.status === 'unsupported' && (
                        <span className="text-[11px] text-[#8E95A5]">
                          In-app tournament &amp; wallet alerts remain active on this device.
                        </span>
                      )}
                    </div>
                  )}

                  {!isNotifications && (
                    <div className="pt-2 border-t border-white/6">
                      <p className="text-[11px] text-[#8E95A5]">
                        No storage or gallery permission is requested in advance — your files stay
                        private until you pick an image.
                      </p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Transparent Unrequested Hardware Permissions Notice */}
          <div className="bg-[#0B0C0E] border border-white/8 rounded-xl p-4 space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#F5F7FA]">
              <Lock className="w-4 h-4 text-[#A3FF12]" />
              <span>Permissions Never Requested Without Active Need</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
              {unusedHardware.map((entry) => (
                <div
                  key={entry.id}
                  className="bg-[#13151A] border border-white/6 rounded-lg p-3 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#F5F7FA]">{entry.title}</span>
                    <span className="text-[10px] font-mono text-[#8E95A5]">Not Requested</span>
                  </div>
                  <p className="text-[11px] text-[#8E95A5] leading-relaxed">{entry.reason}</p>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </section>
  );
};
