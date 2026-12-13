import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { KeyRound, Save } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import {
  sendForgotPasswordEmail,
  updateNotificationPrefs,
} from '../services/authService';
import { NotificationPrefs } from '../types';
import { EmptyState } from '../components/common/UIPrimitives';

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
            className="inline-flex px-5 py-2.5 rounded-lg bg-[#A3FF12] text-[#0B0C0E] font-bold text-sm"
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
      showToast(err instanceof Error ? err.message : 'Failed to save preferences.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h2 className="font-display text-3xl font-bold text-[#F5F7FA]">Account Settings</h2>
        <p className="text-xs text-[#8E95A5] mt-1">
          Notification preferences and security controls
        </p>
      </div>

      <section className="bg-[#13151A] border border-white/8 rounded-xl p-6 space-y-4">
        <h3 className="font-display text-xl font-bold text-[#F5F7FA]">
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
              className="flex items-center justify-between gap-4 py-2 border-b border-white/6 last:border-0 cursor-pointer"
            >
              <span className="text-sm text-[#F5F7FA]">{item.label}</span>
              <input
                type="checkbox"
                checked={prefs[item.key]}
                onChange={(e) => setPrefs((p) => ({ ...p, [item.key]: e.target.checked }))}
                className="w-4 h-4 accent-[#A3FF12]"
              />
            </label>
          ))}
        </div>
        <button
          type="button"
          disabled={saving}
          onClick={handleSavePrefs}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#A3FF12] text-[#0B0C0E] font-bold text-sm hover:bg-[#B8FF47] cursor-pointer"
        >
          <Save className="w-4 h-4" />
          {saving ? 'Saving...' : 'Save Preferences'}
        </button>
      </section>

      <section className="bg-[#13151A] border border-white/8 rounded-xl p-6 space-y-3">
        <h3 className="font-display text-xl font-bold text-[#F5F7FA]">Security</h3>
        <p className="text-xs text-[#8E95A5]">
          Send a password reset email to {privateAccount?.email || firebaseUser.email} if you sign
          in with email and password.
        </p>
        <button
          type="button"
          onClick={async () => {
            const targetEmail = privateAccount?.email || firebaseUser.email;
            if (!targetEmail) return;
            await sendForgotPasswordEmail(targetEmail);
            showToast('Password reset link dispatched to your email.', 'success');
          }}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#1A1D24] border border-white/10 text-xs font-semibold text-[#F5F7FA] hover:bg-[#252932] cursor-pointer"
        >
          <KeyRound className="w-4 h-4 text-[#A3FF12]" />
          Send Password Reset Email
        </button>
      </section>
    </div>
  );
};
