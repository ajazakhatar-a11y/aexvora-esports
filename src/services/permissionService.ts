import { isNativeAndroidApp } from '../utils/platform';

export type PermissionKey = 'notifications' | 'photos_media';

export type PermissionState =
  | 'granted'
  | 'denied'
  | 'permanently_denied'
  | 'prompt'
  | 'system_managed'
  | 'unsupported';

export interface DeviceAndroidInfo {
  isNativeAndroid: boolean;
  apiLevel: number | null;
  osVersion: string;
  requiresPostNotifications: boolean;
  model: string;
}

export interface ManagedPermissionItem {
  key: PermissionKey;
  title: string;
  androidPermissionName: string;
  summary: string;
  reasons: string[];
  status: PermissionState;
  canRequestInApp: boolean;
  requiresSettingsRedirect: boolean;
}

export interface UnusedPermissionNotice {
  id: 'camera' | 'location' | 'microphone';
  title: string;
  reason: string;
}

interface CapacitorLocalNotificationsPlugin {
  checkPermissions?: () => Promise<{ display?: string }>;
  requestPermissions?: () => Promise<{ display?: string }>;
  createChannel?: (channel: {
    id: string;
    name: string;
    description?: string;
    importance?: number;
    visibility?: number;
  }) => Promise<void>;
  schedule?: (options: {
    notifications: Array<{
      id: number;
      title: string;
      body: string;
      channelId?: string;
    }>;
  }) => Promise<void>;
}

interface CapacitorDevicePlugin {
  getInfo?: () => Promise<{
    platform?: string;
    osVersion?: string;
    androidSDKVersion?: number;
    model?: string;
  }>;
}

type PluginListenerHandleLike = { remove?: () => void | Promise<void> };

interface CapacitorAppPlugin {
  addListener?: (
    eventName: 'appStateChange',
    listenerFunc: (state: { isActive: boolean }) => void
  ) => PluginListenerHandleLike | Promise<PluginListenerHandleLike>;
}

interface CapacitorNativeSettingsPlugin {
  openAndroid?: (options: {
    option: 'application_details' | 'app_notification';
  }) => Promise<{ status?: boolean }>;
  open?: (options: {
    optionAndroid?: 'application_details' | 'app_notification';
  }) => Promise<{ status?: boolean }>;
}

interface CapacitorGlobal {
  Capacitor?: {
    isNativePlatform?: () => boolean;
    Plugins?: {
      LocalNotifications?: CapacitorLocalNotificationsPlugin;
      Device?: CapacitorDevicePlugin;
      App?: CapacitorAppPlugin;
      NativeSettings?: CapacitorNativeSettingsPlugin;
    };
  };
}

const NOTIF_ASKED_KEY = 'clutchzone_notif_asked_v1';
const ONBOARDING_KEY_PREFIX = 'clutchzone_perm_onboarding_done_v1_';
const DEFAULT_CHANNEL_ID = 'clutchzone_match_alerts';

function getCapacitorPlugins() {
  if (typeof window === 'undefined') return undefined;
  return (window as unknown as CapacitorGlobal).Capacitor?.Plugins;
}

function parseAndroidMajorVersion(osVersion?: string): number | null {
  if (!osVersion) return null;
  const match = osVersion.trim().match(/^(\d+)/);
  if (!match) return null;
  const major = Number(match[1]);
  return Number.isFinite(major) ? major : null;
}

function inferApiLevelFromOsVersion(osVersion?: string): number | null {
  const major = parseAndroidMajorVersion(osVersion);
  if (major === null) return null;
  if (major >= 15) return 35;
  if (major === 14) return 34;
  if (major === 13) return 33;
  if (major === 12) return 31;
  if (major === 11) return 30;
  if (major === 10) return 29;
  if (major === 9) return 28;
  return 26;
}

function parseUaAndroidVersion(): string {
  if (typeof window === 'undefined') return '';
  const ua = window.navigator?.userAgent || '';
  const match = ua.match(/Android\s+([0-9.]+)/i);
  return match ? match[1] : '';
}

export async function getAndroidDeviceInfo(): Promise<DeviceAndroidInfo> {
  const isNative = isNativeAndroidApp();
  const plugins = getCapacitorPlugins();

  if (!isNative) {
    return {
      isNativeAndroid: false,
      apiLevel: null,
      osVersion: typeof navigator !== 'undefined' ? navigator.platform || 'Web' : 'Web',
      requiresPostNotifications: false,
      model: 'Browser',
    };
  }

  let osVersion = parseUaAndroidVersion();
  let apiLevel = inferApiLevelFromOsVersion(osVersion);
  let model = 'Android Device';

  try {
    if (plugins?.Device?.getInfo) {
      const info = await plugins.Device.getInfo();
      if (info.osVersion) {
        osVersion = info.osVersion;
      }
      if (typeof info.androidSDKVersion === 'number' && info.androidSDKVersion > 0) {
        apiLevel = info.androidSDKVersion;
      } else if (osVersion) {
        apiLevel = inferApiLevelFromOsVersion(osVersion);
      }
      if (info.model) {
        model = info.model;
      }
    }
  } catch {
    // Fall back safely to UA inference
  }

  const requiresPostNotifications = apiLevel !== null ? apiLevel >= 33 : true;

  return {
    isNativeAndroid: true,
    apiLevel,
    osVersion: osVersion || 'Android',
    requiresPostNotifications,
    model,
  };
}

function wasNotificationPromptedBefore(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(NOTIF_ASKED_KEY) === '1';
  } catch {
    return false;
  }
}

function markNotificationPromptedBefore(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(NOTIF_ASKED_KEY, '1');
  } catch {
    // Ignore storage quota errors
  }
}

async function ensureNotificationChannel(): Promise<void> {
  const localNotifications = getCapacitorPlugins()?.LocalNotifications;
  if (!localNotifications?.createChannel) return;
  try {
    await localNotifications.createChannel({
      id: DEFAULT_CHANNEL_ID,
      name: 'Tournament & Wallet Alerts',
      description: 'Room IDs, match start reminders, tournament announcements, and wallet updates.',
      importance: 4,
      visibility: 1,
    });
  } catch {
    // Channel creation is best-effort on Android 8+
  }
}

function mapCapacitorDisplayToState(
  display: string | undefined,
  deviceInfo: DeviceAndroidInfo
): PermissionState {
  if (display === 'granted') {
    return 'granted';
  }
  if (display === 'prompt') {
    return 'prompt';
  }
  if (display === 'prompt-with-rationale') {
    // Denied once on Android 13+; native dialog can still be requested again
    return 'denied';
  }
  if (display === 'denied') {
    // Android 12 and below has no runtime POST_NOTIFICATIONS dialog; user must toggle in OS settings
    if (!deviceInfo.requiresPostNotifications) {
      return 'permanently_denied';
    }
    return wasNotificationPromptedBefore() ? 'permanently_denied' : 'denied';
  }
  return 'prompt';
}

export async function checkNotificationPermissionState(): Promise<{
  status: PermissionState;
  device: DeviceAndroidInfo;
}> {
  const device = await getAndroidDeviceInfo();

  if (typeof window === 'undefined') {
    return { status: 'unsupported', device };
  }

  if (device.isNativeAndroid) {
    const localNotifications = getCapacitorPlugins()?.LocalNotifications;
    if (localNotifications?.checkPermissions) {
      try {
        const res = await localNotifications.checkPermissions();
        return {
          status: mapCapacitorDisplayToState(res?.display, device),
          device,
        };
      } catch {
        return { status: 'unsupported', device };
      }
    }
  }

  if (!('Notification' in window)) {
    return { status: 'unsupported', device };
  }

  const webPerm = Notification.permission;
  if (webPerm === 'granted') return { status: 'granted', device };
  if (webPerm === 'denied') return { status: 'permanently_denied', device };
  return { status: 'prompt', device };
}

export async function requestNotificationPermissionState(): Promise<{
  status: PermissionState;
  device: DeviceAndroidInfo;
}> {
  const device = await getAndroidDeviceInfo();

  if (typeof window === 'undefined') {
    return { status: 'unsupported', device };
  }

  if (device.isNativeAndroid) {
    const localNotifications = getCapacitorPlugins()?.LocalNotifications;
    if (localNotifications?.requestPermissions) {
      try {
        const preCheck = localNotifications.checkPermissions
          ? await localNotifications.checkPermissions()
          : null;

        // On Android 12 and lower, notifications can only be re-enabled from App Settings if disabled
        if (!device.requiresPostNotifications && preCheck?.display === 'denied') {
          return { status: 'permanently_denied', device };
        }

        await ensureNotificationChannel();
        markNotificationPromptedBefore();

        const reqRes = await localNotifications.requestPermissions();
        if (reqRes?.display === 'granted') {
          return { status: 'granted', device };
        }

        // Re-read checkPermissions so Android's shouldShowRequestPermissionRationale reflects accurately:
        // 1st denial => 'prompt-with-rationale' ('denied')
        // 2nd denial => 'denied' + asked before ('permanently_denied')
        if (localNotifications.checkPermissions) {
          const postCheck = await localNotifications.checkPermissions();
          return {
            status: mapCapacitorDisplayToState(postCheck?.display, device),
            device,
          };
        }

        return {
          status: mapCapacitorDisplayToState(reqRes?.display, device),
          device,
        };
      } catch {
        return { status: 'unsupported', device };
      }
    }
    return { status: 'unsupported', device };
  }

  if (!('Notification' in window)) {
    return { status: 'unsupported', device };
  }

  try {
    markNotificationPromptedBefore();
    const res = await Notification.requestPermission();
    if (res === 'granted') return { status: 'granted', device };
    if (res === 'denied') return { status: 'permanently_denied', device };
    return { status: 'prompt', device };
  } catch {
    return {
      status:
        Notification.permission === 'granted'
          ? 'granted'
          : Notification.permission === 'denied'
            ? 'permanently_denied'
            : 'prompt',
      device,
    };
  }
}

export async function triggerNativeTestOrWelcomeNotification(
  title: string,
  body: string
): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  const localNotifications = getCapacitorPlugins()?.LocalNotifications;
  if (isNativeAndroidApp() && localNotifications?.schedule) {
    try {
      const { status } = await checkNotificationPermissionState();
      if (status !== 'granted') return false;
      await ensureNotificationChannel();
      const id = Math.floor((Date.now() % 1_900_000_000) + Math.random() * 1000);
      await localNotifications.schedule({
        notifications: [
          {
            id,
            title,
            body,
            channelId: DEFAULT_CHANNEL_ID,
          },
        ],
      });
      return true;
    } catch {
      return false;
    }
  }
  return false;
}

export async function openAndroidAppSettings(
  target: 'app_details' | 'notifications' = 'app_details'
): Promise<{ opened: boolean; fallbackMessage?: string }> {
  const nativeSettings = getCapacitorPlugins()?.NativeSettings;
  const option = target === 'notifications' ? 'app_notification' : 'application_details';

  if (nativeSettings?.openAndroid) {
    try {
      await nativeSettings.openAndroid({ option });
      return { opened: true };
    } catch {
      if (target === 'notifications') {
        try {
          await nativeSettings.openAndroid({ option: 'application_details' });
          return { opened: true };
        } catch {
          // Fall through to open() fallback
        }
      }
    }
  }

  if (nativeSettings?.open) {
    try {
      await nativeSettings.open({ optionAndroid: option });
      return { opened: true };
    } catch {
      // Fall through cleanly
    }
  }

  return {
    opened: false,
    fallbackMessage: isNativeAndroidApp()
      ? 'Open Android Settings → Apps → CLUTCHZONE → Permissions / Notifications to update access.'
      : 'Click the lock or site-settings icon in your browser address bar to allow Notifications.',
  };
}

export function subscribeAppResume(onResume: () => void): () => void {
  if (typeof window === 'undefined') return () => {};

  let lastFired = 0;
  const trigger = () => {
    const now = Date.now();
    if (now - lastFired < 400) return;
    lastFired = now;
    onResume();
  };

  let capHandle: PluginListenerHandleLike | null = null;
  let unmounted = false;

  const appPlugin = getCapacitorPlugins()?.App;
  if (appPlugin?.addListener) {
    try {
      const maybePromise = appPlugin.addListener('appStateChange', ({ isActive }) => {
        if (isActive && !unmounted) {
          trigger();
        }
      });
      void Promise.resolve(maybePromise)
        .then((handle) => {
          if (!handle) return;
          if (unmounted) {
            if (typeof handle.remove === 'function') {
              void Promise.resolve(handle.remove()).catch(() => {});
            }
          } else {
            capHandle = handle;
          }
        })
        .catch(() => {});
    } catch {
      // Fall back to window focus & visibilitychange listeners
    }
  }

  const handleVisibility = () => {
    if (document.visibilityState === 'visible') {
      trigger();
    }
  };

  window.addEventListener('focus', trigger);
  document.addEventListener('visibilitychange', handleVisibility);

  return () => {
    unmounted = true;
    window.removeEventListener('focus', trigger);
    document.removeEventListener('visibilitychange', handleVisibility);
    if (capHandle && typeof capHandle.remove === 'function') {
      try {
        void Promise.resolve(capHandle.remove()).catch(() => {});
      } catch {
        // Ignore cleanup errors on unmount
      }
    }
  };
}

export async function getManagedPermissionsSnapshot(): Promise<{
  device: DeviceAndroidInfo;
  items: ManagedPermissionItem[];
  unusedHardware: UnusedPermissionNotice[];
}> {
  const { status: notifStatus, device } = await checkNotificationPermissionState();

  const items: ManagedPermissionItem[] = [
    {
      key: 'notifications',
      title: 'Match & Wallet Notifications',
      androidPermissionName: device.isNativeAndroid
        ? device.requiresPostNotifications
          ? 'POST_NOTIFICATIONS (Android 13+)'
          : 'App Notifications (Android OS)'
        : 'Browser Notifications',
      summary:
        'Stay alerted when Room IDs & passwords go live, matches begin, or Rupee deposits/payouts settle.',
      reasons: [
        'Tournament registration confirmations & slot assignments',
        'Live Room ID & password alerts and match countdowns',
        'Official announcements, deposit approvals & prize payouts',
      ],
      status: notifStatus,
      canRequestInApp: notifStatus === 'prompt' || notifStatus === 'denied',
      requiresSettingsRedirect: notifStatus === 'permanently_denied',
    },
    {
      key: 'photos_media',
      title: 'Photos & Media Upload',
      androidPermissionName: 'Android Photo Picker (No Storage Permission Needed)',
      summary:
        'CLUTCHZONE uses Android’s built-in system Photo Picker when you choose an avatar, match scorecard, or UPI payment screenshot.',
      reasons: [
        'Upload your player avatar in Profile setup',
        'Attach match result screenshots for points verification',
        'Share Rupee deposit screenshots cleanly without full gallery access',
      ],
      status: 'system_managed',
      canRequestInApp: false,
      requiresSettingsRedirect: false,
    },
  ];

  const unusedHardware: UnusedPermissionNotice[] = [
    {
      id: 'camera',
      title: 'Camera',
      reason: 'Not requested — CLUTCHZONE does not capture live camera photos or video.',
    },
    {
      id: 'location',
      title: 'Location',
      reason: 'Not requested — tournaments do not require GPS or background location tracking.',
    },
    {
      id: 'microphone',
      title: 'Microphone',
      reason: 'Not requested — in-app voice chat or audio recording is not active.',
    },
  ];

  return { device, items, unusedHardware };
}

export function hasCompletedPermissionOnboarding(uid: string): boolean {
  if (typeof window === 'undefined' || !uid) return false;
  try {
    return window.localStorage.getItem(`${ONBOARDING_KEY_PREFIX}${uid}`) === '1';
  } catch {
    return false;
  }
}

export function markPermissionOnboardingCompleted(uid: string): void {
  if (typeof window === 'undefined' || !uid) return;
  try {
    window.localStorage.setItem(`${ONBOARDING_KEY_PREFIX}${uid}`, '1');
  } catch {
    // Ignore storage errors
  }
}

export function clearPermissionOnboardingCompleted(uid: string): void {
  if (typeof window === 'undefined' || !uid) return;
  try {
    window.localStorage.removeItem(`${ONBOARDING_KEY_PREFIX}${uid}`);
  } catch {
    // Ignore storage errors
  }
}

export function formatPermissionStatusLabel(status: PermissionState): string {
  switch (status) {
    case 'granted':
      return 'Allowed';
    case 'denied':
      return 'Not Allowed';
    case 'permanently_denied':
      return 'Blocked in Settings';
    case 'prompt':
      return 'Not Asked Yet';
    case 'system_managed':
      return 'On-Demand Photo Picker';
    case 'unsupported':
      return 'In-App Only';
    default:
      return 'Not Asked Yet';
  }
}
