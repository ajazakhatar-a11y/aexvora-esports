import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, BellRing, CheckCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { updateNotificationPrefs } from '../services/authService';
import {
  BrowserNotificationPermission,
  checkPushMessagingSupport,
  getBrowserNotificationPermission,
  markAllNotificationsRead,
  markNotificationRead,
  requestBrowserNotificationPermission,
  showLocalBrowserNotification,
} from '../services/notificationService';
import { formatDateTime, getErrorMessage } from '../utils/format';
import { EmptyState } from '../components/common/UIPrimitives';

export const NotificationsPage: React.FC = () => {
  const { firebaseUser, privateAccount, notifications, unreadCount, refreshSession } = useAuth();
  const { showToast } = useToast();
  const [pushStatus, setPushStatus] = useState<string>('');
  const [browserPerm, setBrowserPerm] = useState<BrowserNotificationPermission>(() =>
    getBrowserNotificationPermission()
  );

  useEffect(() => {
    setBrowserPerm(getBrowserNotificationPermission());
    checkPushMessagingSupport()
      .then((res) => setPushStatus(res.reason))
      .catch(() => setPushStatus('In-app notifications active'));
  }, []);

  if (!firebaseUser) {
    return (
      <EmptyState
        title="Sign In to View Notifications"
        description="Stay updated with tournament reminders, room ID drops, team invitations, and score announcements."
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

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold text-slate-900">
            Notifications {unreadCount > 0 ? `(${unreadCount})` : ''}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">{pushStatus}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {browserPerm === 'default' && (
            <button
              type="button"
              onClick={async () => {
                try {
                  const res = await requestBrowserNotificationPermission();
                  setBrowserPerm(res);
                  if (res === 'granted') {
                    if (privateAccount?.notificationPrefs) {
                      await updateNotificationPrefs(firebaseUser.uid, {
                        ...privateAccount.notificationPrefs,
                        pushEnabled: true,
                      });
                      await refreshSession();
                    }
                    await showLocalBrowserNotification(
                      'CLUTCHZONE Alerts Enabled',
                      'You will now receive match & wallet notifications.',
                      'clutchzone_notif_enable'
                    );
                    showToast('Browser notifications enabled!', 'success');
                  } else if (res === 'denied') {
                    showToast('Notifications blocked in browser settings.', 'info');
                  }
                } catch (err) {
                  showToast(getErrorMessage(err, 'Failed to enable notifications.'), 'error');
                }
              }}
              className="inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-lg bg-[#2563EB] text-white text-xs font-semibold hover:bg-[#1D4ED8] transition-colors cursor-pointer"
            >
              <BellRing className="w-4 h-4" />
              Enable Alerts
            </button>
          )}
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={async () => {
                try {
                  await markAllNotificationsRead(firebaseUser.uid);
                  showToast('All notifications marked as read.', 'success');
                } catch (err) {
                  showToast(
                    getErrorMessage(err, 'Failed to mark notifications as read.'),
                    'error'
                  );
                }
              }}
              className="inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-lg bg-white border border-slate-300 text-xs font-semibold text-slate-800 hover:bg-slate-50 transition-colors cursor-pointer"
            >
              <CheckCheck className="w-4 h-4 text-[#2563EB]" />
              Mark All as Read
            </button>
          )}
        </div>
      </div>

      {notifications.length === 0 ? (
        <EmptyState
          title="No Notifications Yet"
          description="Registration confirmations, match reminders, room releases, and admin updates appear here."
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden divide-y divide-slate-100">
          {notifications.map((item) => (
            <div
              key={item.id}
              className={`p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                item.read ? 'bg-white' : 'bg-[#EFF6FF]/40'
              }`}
            >
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <Bell className={`w-3.5 h-3.5 shrink-0 ${item.read ? 'text-slate-400' : 'text-[#2563EB]'}`} />
                  <span className={`font-semibold ${item.read ? 'text-slate-700' : 'text-slate-900'}`}>
                    {item.title}
                  </span>
                  <span className="text-slate-300">·</span>
                  <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                    {formatDateTime(item.createdAt)}
                  </span>
                </div>
                <p className="text-sm text-slate-600 leading-relaxed">{item.message}</p>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                {item.link && (
                  <Link
                    to={item.link}
                    className="inline-flex items-center min-h-[36px] text-xs font-semibold text-[#2563EB] hover:text-[#1D4ED8] hover:underline"
                  >
                    Open
                  </Link>
                )}
                {!item.read && (
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await markNotificationRead(item.id);
                      } catch (err) {
                        showToast(
                          getErrorMessage(err, 'Could not mark notification read.'),
                          'error'
                        );
                      }
                    }}
                    className="min-h-[36px] px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    Mark Read
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
