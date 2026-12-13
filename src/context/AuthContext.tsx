import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { User, onAuthStateChanged } from 'firebase/auth';
import { auth } from '../firebase/config';
import { ensureUserDocuments, refreshAuthUser } from '../services/authService';
import { subscribeUserNotifications } from '../services/notificationService';
import { getUserWallet } from '../services/walletService';
import {
  AppNotification,
  UserPrivateAccount,
  UserProfile,
  UserRole,
  VirtualWallet,
} from '../types';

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
  refreshSession: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [privateAccount, setPrivateAccount] = useState<UserPrivateAccount | null>(null);
  const [wallet, setWallet] = useState<VirtualWallet | null>(null);
  const [effectiveRole, setEffectiveRole] = useState<UserRole>('player');
  const [notifications, setNotifications] = useState<AppNotification[]>([]);

  const hydrateUser = useCallback(async (user: User | null) => {
    if (!user) {
      setProfile(null);
      setPrivateAccount(null);
      setWallet(null);
      setEffectiveRole('player');
      setNotifications([]);
      return;
    }

    try {
      const [{ profile: p, privateAccount: priv, effectiveRole: role }, w] = await Promise.all([
        ensureUserDocuments(user),
        getUserWallet(user.uid),
      ]);
      setProfile(p);
      setPrivateAccount(priv);
      setWallet(w);
      setEffectiveRole(role);
    } catch (err) {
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
    return unsub;
  }, [hydrateUser]);

  const uid = firebaseUser?.uid;
  useEffect(() => {
    if (!authReady || !uid) {
      setNotifications([]);
      return;
    }
    const unsub = subscribeUserNotifications(uid, (items) => {
      setNotifications(items);
    });
    return unsub;
  }, [authReady, uid]);

  const refreshSession = useCallback(async () => {
    const refreshed = await refreshAuthUser();
    const target = refreshed || auth.currentUser;
    setFirebaseUser(target ? { ...target } : null);
    await hydrateUser(target);
  }, [hydrateUser]);

  const isVerified = Boolean(firebaseUser?.emailVerified);
  const isSuperAdmin = isVerified && effectiveRole === 'super_admin';
  const isAdmin = isVerified && (effectiveRole === 'admin' || effectiveRole === 'super_admin');
  const unreadCount = notifications.filter((n) => !n.read).length;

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
