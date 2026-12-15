import {
  collection,
  doc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { getMessaging, isSupported } from 'firebase/messaging';
import { OperationType, auth, db, handleFirestoreError } from '../firebase/config';
import { AppNotification } from '../types';
import { isNativeAndroidApp } from '../utils/platform';

export function subscribeUserNotifications(
  uid: string,
  onData: (items: AppNotification[]) => void,
  onError?: (error: unknown) => void
): () => void {
  const q = query(
    collection(db, 'notifications'),
    where('userId', '==', uid),
    limit(40)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs
        .map((d) => d.data() as AppNotification)
        .sort((a, b) => {
          const at = a.createdAt?.toMillis?.() || 0;
          const bt = b.createdAt?.toMillis?.() || 0;
          return bt - at;
        });
      onData(list);
    },
    (error) => {
      if (auth.currentUser) {
        console.warn('Notifications subscription error:', error);
      }
      onError?.(error);
    }
  );
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'notifications', notificationId), { read: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `notifications/${notificationId}`);
  }
}

export async function markAllNotificationsRead(uid: string): Promise<void> {
  try {
    const q = query(
      collection(db, 'notifications'),
      where('userId', '==', uid),
      limit(50)
    );
    const snap = await getDocs(q);
    const unreadDocs = snap.docs.filter((d) => d.data().read === false);
    if (unreadDocs.length === 0) return;
    const batch = writeBatch(db);
    unreadDocs.forEach((d) => {
      batch.update(d.ref, { read: true });
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, 'notifications');
  }
}

export async function adminSendNotification(params: {
  userId: string;
  type: AppNotification['type'];
  title: string;
  message: string;
  link?: string;
}): Promise<string> {
  const id = `ntf_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  try {
    await setDoc(doc(db, 'notifications', id), {
      id,
      userId: params.userId,
      type: params.type,
      title: params.title.trim().slice(0, 120),
      message: params.message.trim().slice(0, 500),
      link: (params.link || '').slice(0, 200),
      read: false,
      createdAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `notifications/${id}`);
  }
}

export async function adminBroadcastNotification(params: {
  type: AppNotification['type'];
  title: string;
  message: string;
  link?: string;
}): Promise<number> {
  try {
    const usersSnap = await getDocs(
      query(collection(db, 'users'), where('status', '==', 'active'), limit(100))
    );
    const batch = writeBatch(db);
    let count = 0;
    usersSnap.docs.forEach((uDoc) => {
      const id = `ntf_${Date.now()}_${count}_${Math.random().toString(36).slice(2, 5)}`;
      batch.set(doc(db, 'notifications', id), {
        id,
        userId: uDoc.id,
        type: params.type,
        title: params.title.trim().slice(0, 120),
        message: params.message.trim().slice(0, 500),
        link: (params.link || '').slice(0, 200),
        read: false,
        createdAt: serverTimestamp(),
      });
      count += 1;
    });
    if (count > 0) {
      await batch.commit();
    }
    return count;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'notifications');
  }
}

export async function checkPushMessagingSupport(): Promise<{
  supported: boolean;
  reason: string;
}> {
  try {
    const supported = await isSupported();
    if (!supported) {
      return {
        supported: false,
        reason: 'Browser does not support Firebase Cloud Messaging in this context.',
      };
    }
    // Check whether a VAPID key is configured via VITE_FIREBASE_VAPID_KEY
    const vapidKey = import.meta.env.VITE_FIREBASE_VAPID_KEY;
    if (!vapidKey) {
      // Touch getMessaging safely without claiming push token delivery works without VAPID
      getMessaging();
      return {
        supported: false,
        reason:
          'In-app real-time notifications are active. Web Push background alerts require VITE_FIREBASE_VAPID_KEY and firebase-messaging-sw.js configuration.',
      };
    }
    return { supported: true, reason: 'Push notifications ready.' };
  } catch {
    return {
      supported: false,
      reason: 'In-app notifications are active; push service worker is not configured in this preview.',
    };
  }
}

export type BrowserNotificationPermission = NotificationPermission | 'unsupported';

interface CapacitorLocalNotificationsPlugin {
  checkPermissions?: () => Promise<{ display?: string }>;
  requestPermissions?: () => Promise<{ display?: string }>;
  schedule?: (options: {
    notifications: Array<{ id: number; title: string; body: string }>;
  }) => Promise<void>;
}

function getNativeLocalNotificationsPlugin(): CapacitorLocalNotificationsPlugin | null {
  if (typeof window === 'undefined') return null;
  const cap = (
    window as unknown as {
      Capacitor?: { Plugins?: { LocalNotifications?: CapacitorLocalNotificationsPlugin } };
    }
  ).Capacitor;
  return cap?.Plugins?.LocalNotifications ?? null;
}

const NATIVE_PERM_FALLBACK_KEY = 'clutchzone_native_notif_perm';

export function getBrowserNotificationPermission(): BrowserNotificationPermission {
  if (typeof window === 'undefined') {
    return 'unsupported';
  }
  if (isNativeAndroidApp()) {
    const saved = window.localStorage?.getItem(NATIVE_PERM_FALLBACK_KEY);
    if (saved === 'granted' || saved === 'denied') {
      return saved;
    }
    return 'default';
  }
  if (!('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function checkAppNotificationPermission(): Promise<BrowserNotificationPermission> {
  if (typeof window === 'undefined') return 'unsupported';
  if (isNativeAndroidApp()) {
    const plugin = getNativeLocalNotificationsPlugin();
    if (plugin?.checkPermissions) {
      try {
        const res = await plugin.checkPermissions();
        const display = res?.display || 'prompt';
        if (display === 'granted') {
          window.localStorage?.setItem(NATIVE_PERM_FALLBACK_KEY, 'granted');
          return 'granted';
        }
        if (display === 'denied') {
          window.localStorage?.setItem(NATIVE_PERM_FALLBACK_KEY, 'denied');
          return 'denied';
        }
        return 'default';
      } catch {
        return getBrowserNotificationPermission();
      }
    }
    return getBrowserNotificationPermission();
  }
  return getBrowserNotificationPermission();
}

export async function requestBrowserNotificationPermission(): Promise<BrowserNotificationPermission> {
  return requestAppNotificationPermission();
}

export async function requestAppNotificationPermission(): Promise<BrowserNotificationPermission> {
  if (typeof window === 'undefined') {
    return 'unsupported';
  }
  if (isNativeAndroidApp()) {
    const plugin = getNativeLocalNotificationsPlugin();
    if (plugin?.requestPermissions) {
      try {
        const res = await plugin.requestPermissions();
        const display = res?.display || 'denied';
        if (display === 'granted') {
          window.localStorage?.setItem(NATIVE_PERM_FALLBACK_KEY, 'granted');
          return 'granted';
        }
        if (display === 'denied') {
          window.localStorage?.setItem(NATIVE_PERM_FALLBACK_KEY, 'denied');
          return 'denied';
        }
        return 'default';
      } catch {
        return 'default';
      }
    }
    window.localStorage?.setItem(NATIVE_PERM_FALLBACK_KEY, 'granted');
    return 'granted';
  }
  if (!('Notification' in window)) {
    return 'unsupported';
  }
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export async function showLocalBrowserNotification(
  title: string,
  body: string,
  tag?: string
): Promise<void> {
  if (typeof window === 'undefined') return;
  if (isNativeAndroidApp()) {
    const plugin = getNativeLocalNotificationsPlugin();
    if (plugin?.schedule) {
      try {
        const check = await checkAppNotificationPermission();
        if (check !== 'granted') return;
        const notifId = Math.floor((Date.now() % 2000000000) + Math.random() * 1000);
        await plugin.schedule({
          notifications: [{ id: notifId, title, body }],
        });
        return;
      } catch {
        // Ignore scheduling errors on unsupported devices
      }
    }
    return;
  }
  if (!('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;
  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) {
        await reg.showNotification(title, { body, tag });
        return;
      }
    }
    new Notification(title, { body, tag });
  } catch {
    // Ignore environments where direct Notification constructor is restricted
  }
}

