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
            className="inline-flex px-5 py-2.5 rounded-lg bg-[#A3FF12] text-[#0B0C0E] font-bold text-sm"
          >
            Sign In
          </Link>
        }
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-3xl font-bold text-[#F5F7FA]">
            Notifications ({unreadCount} unread)
          </h2>
          <p className="text-xs text-[#8E95A5] mt-1">{pushStatus}</p>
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
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#A3FF12] text-[#0B0C0E] text-xs font-bold hover:bg-[#B8FF47] cursor-pointer"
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
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#1A1D24] border border-white/10 text-xs font-semibold text-[#F5F7FA] hover:bg-[#252932] cursor-pointer"
            >
              <CheckCheck className="w-4 h-4 text-[#A3FF12]" />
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
        <div className="bg-[#13151A] border border-white/8 rounded-xl divide-y divide-white/6">
          {notifications.map((item) => (
            <div
              key={item.id}
              className={`p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                item.read ? 'opacity-75' : ''
              }`}
            >
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2 text-xs">
                  <Bell className={`w-3.5 h-3.5 ${item.read ? 'text-[#8E95A5]' : 'text-[#A3FF12]'}`} />
                  <span className="font-semibold text-[#F5F7FA]">{item.title}</span>
                  <span className="text-[#8E95A5]">·</span>
                  <span className="font-mono text-[11px] text-[#8E95A5]">
                    {formatDateTime(item.createdAt)}
                  </span>
                </div>
                <p className="text-sm text-[#8E95A5] leading-relaxed">{item.message}</p>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                {item.link && (
                  <Link
                    to={item.link}
                    className="text-xs font-semibold text-[#A3FF12] hover:underline"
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
                    className="px-3 py-1.5 rounded-lg bg-[#1A1D24] text-xs font-medium text-[#F5F7FA] hover:bg-[#252932] cursor-pointer"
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
