import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BellRing, ExternalLink, KeyRound, Save } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import {
  sendForgotPasswordEmail,
  updateNotificationPrefs,
} from '../services/authService';
import {
  PermissionState,
  checkNotificationPermissionState,
  openAndroidAppSettings,
  requestNotificationPermissionState,
  subscribeAppResume,
} from '../services/permissionService';
import { NotificationPrefs } from '../types';
import { getErrorMessage } from '../utils/format';
import { EmptyState } from '../components/common/UIPrimitives';
import { PWAInstallButton } from '../components/common/PWAInstallButton';

export const SettingsPage: React.FC = () => {
  const { firebaseUser, privateAccount, refreshSession } = useAuth();
  const { showToast } = useToast();

  const [prefs, setPrefs] = useState<NotificationPrefs>({
    registration: true,
    roomPublished: true,
    results: true,
    teamInvites: true,
    announcements: true,
    pushEnabled: false,
  });
  const [saving, setSaving] = useState(false);
  const [permState, setPermState] = useState<PermissionState>('prompt');

  const refreshNotifState = useCallback(async () => {
    const { status } = await checkNotificationPermissionState();
    setPermState(status);
  }, []);

  useEffect(() => {
    void refreshNotifState();
    return subscribeAppResume(() => {
      void refreshNotifState();
    });
  }, [refreshNotifState]);

  useEffect(() => {
    if (privateAccount?.notificationPrefs) {
      setPrefs(privateAccount.notificationPrefs);
    }
  }, [privateAccount]);

  if (!firebaseUser) {
    return (
      <EmptyState
        title="Sign In to Manage Settings"
        description="Configure your notification preferences and account security."
        action={
          <Link
            to="/auth"
            className="inline-flex items-center justify-center min-h-[44px] px-5 py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-semibold text-sm transition-colors"
          >
            Sign In
          </Link>
        }
      />
    );
  }

  const handleSavePrefs = async () => {
    setSaving(true);
    try {
      await updateNotificationPrefs(firebaseUser.uid, prefs);
      await refreshSession();
      showToast('Notification preferences saved.', 'success');
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to save preferences.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold text-slate-900">
          Account Settings
        </h2>
        <p className="text-xs text-slate-500 mt-0.5">
          Notification preferences, app permissions, mobile installation, and security controls
        </p>
      </div>

      <PWAInstallButton variant="card" />

      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <h3 className="font-display text-lg font-bold text-slate-900">
          Notification Preferences
        </h3>

        <div className="space-y-3">
          {(
            [
              { key: 'registration', label: 'Tournament registration confirmations' },
              { key: 'roomPublished', label: 'Room ID & password release alerts' },
              { key: 'results', label: 'Match results & leaderboard updates' },
              { key: 'teamInvites', label: 'Team invitations and roster updates' },
              { key: 'announcements', label: 'Platform announcements & schedule changes' },
            ] as const
          ).map((item) => (
            <label
              key={item.key}
              className="flex items-center justify-between gap-4 py-2.5 border-b border-slate-100 last:border-0 cursor-pointer"
            >
              <span className="text-sm text-slate-800">{item.label}</span>
              <input
                type="checkbox"
                checked={prefs[item.key]}
                onChange={(e) => setPrefs((p) => ({ ...p, [item.key]: e.target.checked }))}
                className="w-4 h-4 accent-[#2563EB] rounded"
              />
            </label>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-slate-100">
          <div>
            <p className="text-sm font-medium text-slate-900">Device Push Alerts</p>
            <p className="text-xs text-slate-500">
              {permState === 'granted'
                ? 'Device permission granted'
                : permState === 'permanently_denied'
                  ? 'Blocked in Android settings — tap Open App Settings'
                  : permState === 'denied'
                    ? 'Permission denied — tap Allow again or manage in Settings'
                    : permState === 'unsupported'
                      ? 'In-app alerts active on this device'
                      : 'Allow device alerts for Room ID & wallet credits'}
            </p>
          </div>

          {permState === 'prompt' || permState === 'denied' ? (
            <button
              type="button"
              onClick={async () => {
                try {
                  const { status } = await requestNotificationPermissionState();
                  setPermState(status);
                  if (status === 'granted') {
                    const next = { ...prefs, pushEnabled: true };
                    setPrefs(next);
                    await updateNotificationPrefs(firebaseUser.uid, next);
                    await refreshSession();
                    showToast('Device notifications enabled!', 'success');
                  } else if (status === 'permanently_denied') {
                    showToast(
                      'Notifications blocked in Android Settings. Open App Settings to allow.',
                      'info'
                    );
                  } else {
                    showToast('Notification permission denied.', 'info');
                  }
                } catch (err) {
                  showToast(getErrorMessage(err, 'Failed to enable device alerts.'), 'error');
                }
              }}
              className="inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-xl bg-[#EFF6FF] border border-blue-200 text-xs font-semibold text-[#2563EB] hover:bg-blue-100 transition-colors cursor-pointer self-start"
            >
              <BellRing className="w-3.5 h-3.5" />
              {permState === 'denied' ? 'Request Again' : 'Allow Notifications'}
            </button>
          ) : permState === 'permanently_denied' ? (
            <button
              type="button"
              onClick={async () => {
                const res = await openAndroidAppSettings('notifications');
                if (!res.opened && res.fallbackMessage) {
                  showToast(res.fallbackMessage, 'info');
                }
              }}
              className="inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-xl bg-[#2563EB] text-white text-xs font-semibold hover:bg-[#1D4ED8] transition-colors cursor-pointer self-start"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Open App Settings
            </button>
          ) : permState === 'granted' ? (
            <input
              type="checkbox"
              checked={prefs.pushEnabled}
              onChange={(e) => setPrefs((p) => ({ ...p, pushEnabled: e.target.checked }))}
              className="w-4 h-4 accent-[#2563EB] rounded"
            />
          ) : null}
        </div>
        <button
          type="button"
          disabled={saving}
          onClick={handleSavePrefs}
          className="inline-flex items-center gap-2 min-h-[44px] px-5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-semibold text-sm transition-colors disabled:opacity-50 cursor-pointer"
        >
          <Save className="w-4 h-4" />
          {saving ? 'Saving...' : 'Save Preferences'}
        </button>
      </section>

      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
        <h3 className="font-display text-lg font-bold text-slate-900">Security</h3>
        <p className="text-xs text-slate-500 leading-relaxed">
          Send a password reset email to {privateAccount?.email || firebaseUser.email} if you sign
          in with email and password.
        </p>
        <button
          type="button"
          onClick={async () => {
            const targetEmail = privateAccount?.email || firebaseUser.email;
            if (!targetEmail) return;
            try {
              await sendForgotPasswordEmail(targetEmail);
              showToast('Password reset link dispatched to your email.', 'success');
            } catch (err) {
              showToast(
                getErrorMessage(err, 'Failed to send password reset email.'),
                'error'
              );
            }
          }}
          className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl bg-white border border-slate-300 text-xs font-semibold text-slate-800 hover:bg-slate-50 transition-colors cursor-pointer"
        >
          <KeyRound className="w-4 h-4 text-[#2563EB]" />
          Send Password Reset Email
        </button>
      </section>
    </div>
  );
};
