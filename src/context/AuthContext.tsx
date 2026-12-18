import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { User, onAuthStateChanged } from 'firebase/auth';
import { auth } from '../firebase/config';
import { ensureUserDocuments, refreshAuthUser } from '../services/authService';
import {
  showLocalBrowserNotification,
  subscribeUserNotifications,
} from '../services/notificationService';
import {
  subscribeAllTopupRequests,
  subscribeAllWithdrawalRequests,
  subscribeUserWallet,
} from '../services/walletService';
import { isPendingTopupStatus } from '../services/paymentGatewayService';
import {
  AppNotification,
  UserPrivateAccount,
  UserProfile,
  UserRole,
  VirtualWallet,
} from '../types';
import { getErrorMessage } from '../utils/format';

interface AuthContextValue {
  authReady: boolean;
  firebaseUser: User | null;
  profile: UserProfile | null;
  privateAccount: UserPrivateAccount | null;
  wallet: VirtualWallet | null;
  effectiveRole: UserRole;
  isAdmin: boolean;
  isSuperAdmin: boolean;
  isVerified: boolean;
  notifications: AppNotification[];
  unreadCount: number;
  pendingOwnerTopupsCount: number;
  pendingOwnerWithdrawalsCount: number;
  connectionError: string | null;
  retryingConnection: boolean;
  refreshSession: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function isTransientOfflineError(err: unknown): boolean {
  const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
  return (
    msg.includes('client is offline') ||
    msg.includes('could not reach cloud firestore') ||
    msg.includes('unavailable') ||
    msg.includes('operation could not be completed') ||
    msg.includes('network')
  );
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [privateAccount, setPrivateAccount] = useState<UserPrivateAccount | null>(null);
  const [wallet, setWallet] = useState<VirtualWallet | null>(null);
  const [effectiveRole, setEffectiveRole] = useState<UserRole>('player');
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [pendingOwnerTopupsCount, setPendingOwnerTopupsCount] = useState(0);
  const [pendingOwnerWithdrawalsCount, setPendingOwnerWithdrawalsCount] = useState(0);
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const [retryingConnection, setRetryingConnection] = useState(false);
  const [, setSessionVersion] = useState(0);
  const retryTimerRef = useRef<number | null>(null);

  const clearRetryTimer = () => {
    if (retryTimerRef.current !== null && typeof window !== 'undefined') {
      window.clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
  };

  const hydrateUser = useCallback(async (user: User | null, attempt = 0) => {
    clearRetryTimer();
    if (!user) {
      setProfile(null);
      setPrivateAccount(null);
      setWallet(null);
      setEffectiveRole('player');
      setNotifications([]);
      setConnectionError(null);
      setRetryingConnection(false);
      return;
    }

    try {
      const { profile: p, privateAccount: priv, wallet: w, effectiveRole: role } =
        await ensureUserDocuments(user);
      if (auth.currentUser?.uid !== user.uid) return;
      setProfile(p);
      setPrivateAccount(priv);
      setWallet(w);
      setEffectiveRole(role);
      setConnectionError(null);
      setRetryingConnection(false);
    } catch (err) {
      if (auth.currentUser?.uid !== user.uid) return;
      if (isTransientOfflineError(err) && attempt < 3 && typeof window !== 'undefined') {
        setRetryingConnection(true);
        const delayMs = attempt === 0 ? 1200 : attempt === 1 ? 2500 : 4000;
        retryTimerRef.current = window.setTimeout(() => {
          if (auth.currentUser?.uid === user.uid) {
            void hydrateUser(auth.currentUser, attempt + 1);
          }
        }, delayMs);
        return;
      }
      setRetryingConnection(false);
      setConnectionError(
        getErrorMessage(err, 'Unable to reach database. Please check your internet connection.')
      );
      console.error('Failed to hydrate user session:', err);
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        await hydrateUser(user);
      } else {
        await hydrateUser(null);
      }
      setAuthReady(true);
    });
    return () => {
      clearRetryTimer();
      unsub();
    };
  }, [hydrateUser]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onOnline = () => {
      if (auth.currentUser && (!profile || connectionError)) {
        void hydrateUser(auth.currentUser, 0);
      }
    };
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [profile, connectionError, hydrateUser]);

  const uid = firebaseUser?.uid;
  const seenNotifIdsRef = useRef<Set<string> | null>(null);
  const pushEnabledRef = useRef<boolean>(true);

  useEffect(() => {
    pushEnabledRef.current = privateAccount?.notificationPrefs?.pushEnabled !== false;
  }, [privateAccount?.notificationPrefs?.pushEnabled]);

  useEffect(() => {
    seenNotifIdsRef.current = null;
    if (!authReady || !uid) {
      setNotifications([]);
      setWallet(null);
      return;
    }
    const unsubNotifications = subscribeUserNotifications(uid, (items) => {
      if (seenNotifIdsRef.current === null) {
        seenNotifIdsRef.current = new Set(items.map((n) => n.id));
      } else {
        for (const item of items) {
          if (!seenNotifIdsRef.current.has(item.id)) {
            seenNotifIdsRef.current.add(item.id);
            if (!item.read && pushEnabledRef.current) {
              void showLocalBrowserNotification(item.title, item.message, item.id);
            }
          }
        }
      }
      setNotifications(items);
    });
    const unsubWallet = subscribeUserWallet(uid, (nextWallet) => {
      setWallet(nextWallet);
    });
    return () => {
      unsubNotifications();
      unsubWallet();
    };
  }, [authReady, uid]);

  const refreshSession = useCallback(async () => {
    const refreshed = await refreshAuthUser();
    const target = refreshed || auth.currentUser;
    setFirebaseUser(target);
    setSessionVersion((v) => v + 1);
    await hydrateUser(target, 0);
  }, [hydrateUser]);

  const isVerified = Boolean(firebaseUser?.emailVerified);
  const isSuperAdmin = isVerified && effectiveRole === 'super_admin';
  const isAdmin = isVerified && (effectiveRole === 'admin' || effectiveRole === 'super_admin');
  const unreadCount = notifications.filter((n) => !n.read).length;

  const seenTopupIdsRef = useRef<Set<string> | null>(null);
  useEffect(() => {
    seenTopupIdsRef.current = null;
    if (!authReady || !uid || !isSuperAdmin) {
      setPendingOwnerTopupsCount(0);
      setPendingOwnerWithdrawalsCount(0);
      return;
    }
    const unsubTopups = subscribeAllTopupRequests((items) => {
      const pendingItems = items.filter((r) => isPendingTopupStatus(r.status));
      setPendingOwnerTopupsCount(pendingItems.length);
      if (seenTopupIdsRef.current === null) {
        seenTopupIdsRef.current = new Set(pendingItems.map((r) => r.id));
      } else {
        for (const r of pendingItems) {
          if (!seenTopupIdsRef.current.has(r.id)) {
            seenTopupIdsRef.current.add(r.id);
            if (pushEnabledRef.current) {
              void showLocalBrowserNotification(
                `New Deposit Request: ₹${r.amount}`,
                `@${r.username} submitted UTR ${r.utrNumber}. Verify in bank statement.`,
                `owner_topup_${r.id}`
              );
            }
          }
        }
      }
    }, 80);
    const unsubWithdrawals = subscribeAllWithdrawalRequests((items) => {
      setPendingOwnerWithdrawalsCount(items.filter((r) => r.status === 'pending').length);
    }, 80);
    return () => {
      unsubTopups();
      unsubWithdrawals();
    };
  }, [authReady, uid, isSuperAdmin]);

  return (
    <AuthContext.Provider
      value={{
        authReady,
        firebaseUser,
        profile,
        privateAccount,
        wallet,
        effectiveRole,
        isAdmin,
        isSuperAdmin,
        isVerified,
        notifications,
        unreadCount,
        pendingOwnerTopupsCount,
        pendingOwnerWithdrawalsCount,
        connectionError,
        retryingConnection,
        refreshSession,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
