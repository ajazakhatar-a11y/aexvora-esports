import {
  DEFAULT_DEMO_WITHDRAWAL_CONFIG,
  DEMO_DESTINATION_PRESETS,
  DemoDestinationPresetId,
  DemoWithdrawalConfig,
  DemoWithdrawalRequest,
  DemoWithdrawalStatus,
  DemoWithdrawalStatusEvent,
} from '../types/withdrawalDemo';

const DEMO_REQUESTS_STORAGE_KEY = 'clutchzone_demo_withdrawals_v1';
const DEMO_CONFIG_STORAGE_KEY = 'clutchzone_demo_withdrawal_config_v1';
const DEMO_EVENT_NAME = 'clutchzone:demo-withdrawals-changed';
const DUPLICATE_WINDOW_MS = 60_000;

function safeParseJson<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function generateRandomId(prefix: string): string {
  const bytes = new Uint8Array(4);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  const hex = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();
  return `${prefix}-${hex}`;
}

function notifyDemoStoreChanged(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(DEMO_EVENT_NAME));
  }
}

export function subscribeDemoWithdrawalUpdates(listener: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const onStorage = (event: StorageEvent) => {
    if (
      event.key === DEMO_REQUESTS_STORAGE_KEY ||
      event.key === DEMO_CONFIG_STORAGE_KEY ||
      event.key === null
    ) {
      listener();
    }
  };
  const onCustom = () => listener();
  window.addEventListener('storage', onStorage);
  window.addEventListener(DEMO_EVENT_NAME, onCustom);
  return () => {
    window.removeEventListener('storage', onStorage);
    window.removeEventListener(DEMO_EVENT_NAME, onCustom);
  };
}

export function getDemoWithdrawalConfig(): DemoWithdrawalConfig {
  if (typeof window === 'undefined') return { ...DEFAULT_DEMO_WITHDRAWAL_CONFIG };
  const parsed = safeParseJson<Partial<DemoWithdrawalConfig>>(
    window.localStorage.getItem(DEMO_CONFIG_STORAGE_KEY),
    {}
  );
  const minAmount =
    typeof parsed.minAmount === 'number' && Number.isFinite(parsed.minAmount)
      ? Math.max(10, Math.min(100000, Math.trunc(parsed.minAmount)))
      : DEFAULT_DEMO_WITHDRAWAL_CONFIG.minAmount;
  const maxAmount =
    typeof parsed.maxAmount === 'number' && Number.isFinite(parsed.maxAmount)
      ? Math.max(minAmount, Math.min(500000, Math.trunc(parsed.maxAmount)))
      : Math.max(minAmount, DEFAULT_DEMO_WITHDRAWAL_CONFIG.maxAmount);
  const dailyLimit =
    typeof parsed.dailyLimit === 'number' && Number.isFinite(parsed.dailyLimit)
      ? Math.max(maxAmount, Math.min(1000000, Math.trunc(parsed.dailyLimit)))
      : Math.max(maxAmount, DEFAULT_DEMO_WITHDRAWAL_CONFIG.dailyLimit);

  return {
    minAmount,
    maxAmount,
    dailyLimit,
    availabilityEnabled:
      typeof parsed.availabilityEnabled === 'boolean'
        ? parsed.availabilityEnabled
        : DEFAULT_DEMO_WITHDRAWAL_CONFIG.availabilityEnabled,
    availabilityMessage:
      typeof parsed.availabilityMessage === 'string' && parsed.availabilityMessage.trim()
        ? parsed.availabilityMessage.trim().slice(0, 260)
        : DEFAULT_DEMO_WITHDRAWAL_CONFIG.availabilityMessage,
    updatedAt:
      typeof parsed.updatedAt === 'string'
        ? parsed.updatedAt
        : DEFAULT_DEMO_WITHDRAWAL_CONFIG.updatedAt,
    updatedBy:
      typeof parsed.updatedBy === 'string'
        ? parsed.updatedBy
        : DEFAULT_DEMO_WITHDRAWAL_CONFIG.updatedBy,
  };
}

export function saveDemoWithdrawalConfig(
  next: Omit<DemoWithdrawalConfig, 'updatedAt'>
): DemoWithdrawalConfig {
  const minAmount = Math.max(10, Math.min(100000, Math.trunc(Number(next.minAmount) || 100)));
  const maxAmount = Math.max(minAmount, Math.min(500000, Math.trunc(Number(next.maxAmount) || minAmount)));
  const dailyLimit = Math.max(
    maxAmount,
    Math.min(1000000, Math.trunc(Number(next.dailyLimit) || maxAmount))
  );
  const sanitized: DemoWithdrawalConfig = {
    minAmount,
    maxAmount,
    dailyLimit,
    availabilityEnabled: Boolean(next.availabilityEnabled),
    availabilityMessage:
      (next.availabilityMessage || '').trim().slice(0, 260) ||
      DEFAULT_DEMO_WITHDRAWAL_CONFIG.availabilityMessage,
    updatedAt: new Date().toISOString(),
    updatedBy: (next.updatedBy || 'admin').slice(0, 80),
  };

  if (typeof window !== 'undefined') {
    window.localStorage.setItem(DEMO_CONFIG_STORAGE_KEY, JSON.stringify(sanitized));
    notifyDemoStoreChanged();
  }
  return sanitized;
}

export function listAllDemoWithdrawalRequests(): DemoWithdrawalRequest[] {
  if (typeof window === 'undefined') return [];
  const rawList = safeParseJson<DemoWithdrawalRequest[]>(
    window.localStorage.getItem(DEMO_REQUESTS_STORAGE_KEY),
    []
  );
  if (!Array.isArray(rawList)) return [];
  return rawList
    .filter((item) => item && typeof item.requestId === 'string' && item.simulated === true)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

export function listUserDemoWithdrawalRequests(userId: string): DemoWithdrawalRequest[] {
  if (!userId) return [];
  return listAllDemoWithdrawalRequests().filter((item) => item.userId === userId);
}

function writeDemoRequests(list: DemoWithdrawalRequest[]): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(DEMO_REQUESTS_STORAGE_KEY, JSON.stringify(list));
  notifyDemoStoreChanged();
}

export function getUserTodayDemoTotal(userId: string): number {
  const now = new Date();
  const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  return listUserDemoWithdrawalRequests(userId)
    .filter((req) => {
      if (req.status === 'failed' || req.status === 'cancelled') return false;
      const created = new Date(req.createdAt).getTime();
      return Number.isFinite(created) && created >= startOfDay;
    })
    .reduce((sum, req) => sum + req.displayAmount, 0);
}

export function createDemoWithdrawalRequest(params: {
  userId: string;
  username: string;
  amount: number;
  destinationPresetId: DemoDestinationPresetId;
  idempotencyKey?: string;
}): DemoWithdrawalRequest {
  const config = getDemoWithdrawalConfig();
  if (!config.availabilityEnabled) {
    throw new Error('Demo withdrawal requests are currently paused by admin settings.');
  }

  const cleanAmount = Math.trunc(Number(params.amount) || 0);
  if (cleanAmount < config.minAmount || cleanAmount > config.maxAmount) {
    throw new Error(
      `Enter an amount between ₹${config.minAmount.toLocaleString('en-IN')} and ₹${config.maxAmount.toLocaleString('en-IN')}.`
    );
  }

  const todayTotal = getUserTodayDemoTotal(params.userId);
  if (todayTotal + cleanAmount > config.dailyLimit) {
    throw new Error(
      `Daily demo limit exceeded. Remaining today: ₹${Math.max(0, config.dailyLimit - todayTotal).toLocaleString('en-IN')}.`
    );
  }

  const preset = DEMO_DESTINATION_PRESETS.find((p) => p.id === params.destinationPresetId);
  if (!preset) {
    throw new Error('Select a valid demo withdrawal destination.');
  }

  const existing = listAllDemoWithdrawalRequests();
  const nowMs = Date.now();
  const key = (params.idempotencyKey || '').trim();

  if (key && existing.some((req) => req.idempotencyKey === key)) {
    throw new Error('Duplicate demo request blocked. This submission was already recorded.');
  }

  const recentDuplicate = existing.find((req) => {
    if (req.userId !== params.userId) return false;
    if (req.displayAmount !== cleanAmount) return false;
    if (req.destinationPresetId !== preset.id) return false;
    if (req.status === 'cancelled' || req.status === 'failed') return false;
    const elapsed = nowMs - new Date(req.createdAt).getTime();
    return elapsed >= 0 && elapsed < DUPLICATE_WINDOW_MS;
  });

  if (recentDuplicate) {
    throw new Error(
      `Duplicate request prevented (${recentDuplicate.requestId} already created for ₹${cleanAmount.toLocaleString('en-IN')}). Please wait a minute before submitting the same demo amount.`
    );
  }

  const nowIso = new Date(nowMs).toISOString();
  const requestId = generateRandomId('WD-DEMO');
  const firstEvent: DemoWithdrawalStatusEvent = {
    id: generateRandomId('EVT'),
    fromStatus: 'created',
    toStatus: 'pending',
    actorId: params.userId,
    actorRole: 'player',
    note: 'Simulated withdrawal request created (no real money moved).',
    timestamp: nowIso,
  };

  const record: DemoWithdrawalRequest = {
    requestId,
    userId: params.userId,
    username: (params.username || 'player').slice(0, 40),
    displayAmount: cleanAmount,
    currency: 'INR',
    destinationPresetId: preset.id,
    destinationType: preset.type,
    destinationLabel: preset.label,
    destinationMasked: preset.maskedValue,
    idempotencyKey: key || generateRandomId('IDEM'),
    createdAt: nowIso,
    updatedAt: nowIso,
    status: 'pending',
    adminNote: 'Awaiting simulated admin review.',
    simulated: true,
    providerReference: null,
    statusHistory: [firstEvent],
  };

  writeDemoRequests([record, ...existing]);
  return record;
}

/**
 * Admin-only demo workflow status update.
 * Never alters real Firestore balances, ledger entries, or payout providers.
 */
export function adminUpdateDemoWithdrawalStatus(params: {
  requestId: string;
  nextStatus: DemoWithdrawalStatus;
  adminNote: string;
  actorId: string;
  actorRole: 'admin' | 'super_admin';
}): DemoWithdrawalRequest {
  const existing = listAllDemoWithdrawalRequests();
  const idx = existing.findIndex((r) => r.requestId === params.requestId);
  if (idx < 0) {
    throw new Error('Demo withdrawal request not found.');
  }

  const current = existing[idx];
  const cleanNote = (params.adminNote || '').trim().slice(0, 300);
  const nowIso = new Date().toISOString();

  if (current.status === params.nextStatus && cleanNote === current.adminNote) {
    return current;
  }

  const event: DemoWithdrawalStatusEvent = {
    id: generateRandomId('EVT'),
    fromStatus: current.status,
    toStatus: params.nextStatus,
    actorId: params.actorId,
    actorRole: params.actorRole,
    note:
      cleanNote ||
      `Simulated status updated from ${current.status} to ${params.nextStatus}.`,
    timestamp: nowIso,
  };

  const updated: DemoWithdrawalRequest = {
    ...current,
    status: params.nextStatus,
    updatedAt: nowIso,
    adminNote: cleanNote || current.adminNote,
    statusHistory: [...current.statusHistory, event],
  };

  const nextList = [...existing];
  nextList[idx] = updated;
  writeDemoRequests(nextList);
  return updated;
}

/**
 * Explicit admin action to populate 6 sample demo requests covering every
 * lifecycle status for UI inspection. Runs only when clicked; never auto-seeds.
 */
export function loadSampleDemoWithdrawalRequests(actorId: string): number {
  const existing = listAllDemoWithdrawalRequests();
  const existingIds = new Set(existing.map((r) => r.requestId));
  const now = Date.now();
  const hoursAgo = (h: number) => new Date(now - h * 3600_000).toISOString();

  const samples: DemoWithdrawalRequest[] = [
    {
      requestId: 'WD-DEMO-SMP101',
      userId: 'demo-user-01',
      username: 'clutch_alpha',
      displayAmount: 500,
      currency: 'INR',
      destinationPresetId: 'demo_upi_primary',
      destinationType: 'demo_upi',
      destinationLabel: 'Demo UPI Handle (Primary)',
      destinationMasked: 'player-demo@example-upi',
      idempotencyKey: 'sample-idem-101',
      createdAt: hoursAgo(1),
      updatedAt: hoursAgo(1),
      status: 'pending',
      adminNote: 'Queued in simulated review inbox.',
      simulated: true,
      providerReference: null,
      statusHistory: [
        {
          id: 'EVT-SMP101A',
          fromStatus: 'created',
          toStatus: 'pending',
          actorId: 'demo-user-01',
          actorRole: 'player',
          note: 'Simulated request created (sample data).',
          timestamp: hoursAgo(1),
        },
      ],
    },
    {
      requestId: 'WD-DEMO-SMP102',
      userId: 'demo-user-02',
      username: 'nova_sniper',
      displayAmount: 1200,
      currency: 'INR',
      destinationPresetId: 'demo_bank_masked',
      destinationType: 'demo_bank',
      destinationLabel: 'Demo Bank Account (Placeholder)',
      destinationMasked: 'DEMO BANK ·••• 0000',
      idempotencyKey: 'sample-idem-102',
      createdAt: hoursAgo(4),
      updatedAt: hoursAgo(2),
      status: 'under_review',
      adminNote: 'Checking tournament match history (simulated review).',
      simulated: true,
      providerReference: null,
      statusHistory: [
        {
          id: 'EVT-SMP102A',
          fromStatus: 'created',
          toStatus: 'pending',
          actorId: 'demo-user-02',
          actorRole: 'player',
          note: 'Simulated request created.',
          timestamp: hoursAgo(4),
        },
        {
          id: 'EVT-SMP102B',
          fromStatus: 'pending',
          toStatus: 'under_review',
          actorId: actorId,
          actorRole: 'admin',
          note: 'Moved to Under Review for demo walkthrough.',
          timestamp: hoursAgo(2),
        },
      ],
    },
    {
      requestId: 'WD-DEMO-SMP103',
      userId: 'demo-user-03',
      username: 'viper_ff',
      displayAmount: 850,
      currency: 'INR',
      destinationPresetId: 'demo_upi_primary',
      destinationType: 'demo_upi',
      destinationLabel: 'Demo UPI Handle (Primary)',
      destinationMasked: 'player-demo@example-upi',
      idempotencyKey: 'sample-idem-103',
      createdAt: hoursAgo(8),
      updatedAt: hoursAgo(3),
      status: 'processing',
      adminNote: 'Simulated processing state — no payout sent.',
      simulated: true,
      providerReference: null,
      statusHistory: [
        {
          id: 'EVT-SMP103A',
          fromStatus: 'created',
          toStatus: 'pending',
          actorId: 'demo-user-03',
          actorRole: 'player',
          note: 'Simulated request created.',
          timestamp: hoursAgo(8),
        },
        {
          id: 'EVT-SMP103B',
          fromStatus: 'pending',
          toStatus: 'processing',
          actorId: actorId,
          actorRole: 'admin',
          note: 'Marked Processing (UI preview only).',
          timestamp: hoursAgo(3),
        },
      ],
    },
    {
      requestId: 'WD-DEMO-SMP104',
      userId: 'demo-user-04',
      username: 'shadow_igl',
      displayAmount: 2500,
      currency: 'INR',
      destinationPresetId: 'demo_upi_backup',
      destinationType: 'demo_upi',
      destinationLabel: 'Demo UPI Handle (Backup)',
      destinationMasked: 'backup-demo@example-upi',
      idempotencyKey: 'sample-idem-104',
      createdAt: hoursAgo(24),
      updatedAt: hoursAgo(18),
      status: 'completed',
      adminNote: 'Marked Completed in demo workflow (no bank transfer occurred).',
      simulated: true,
      providerReference: null,
      statusHistory: [
        {
          id: 'EVT-SMP104A',
          fromStatus: 'created',
          toStatus: 'pending',
          actorId: 'demo-user-04',
          actorRole: 'player',
          note: 'Simulated request created.',
          timestamp: hoursAgo(24),
        },
        {
          id: 'EVT-SMP104B',
          fromStatus: 'pending',
          toStatus: 'completed',
          actorId: actorId,
          actorRole: 'super_admin',
          note: 'Simulated completion recorded.',
          timestamp: hoursAgo(18),
        },
      ],
    },
    {
      requestId: 'WD-DEMO-SMP105',
      userId: 'demo-user-05',
      username: 'blaze_rusher',
      displayAmount: 400,
      currency: 'INR',
      destinationPresetId: 'demo_bank_masked',
      destinationType: 'demo_bank',
      destinationLabel: 'Demo Bank Account (Placeholder)',
      destinationMasked: 'DEMO BANK ·••• 0000',
      idempotencyKey: 'sample-idem-105',
      createdAt: hoursAgo(30),
      updatedAt: hoursAgo(28),
      status: 'failed',
      adminNote: 'Simulated failure state for UI testing.',
      simulated: true,
      providerReference: null,
      statusHistory: [
        {
          id: 'EVT-SMP105A',
          fromStatus: 'created',
          toStatus: 'pending',
          actorId: 'demo-user-05',
          actorRole: 'player',
          note: 'Simulated request created.',
          timestamp: hoursAgo(30),
        },
        {
          id: 'EVT-SMP105B',
          fromStatus: 'pending',
          toStatus: 'failed',
          actorId: actorId,
          actorRole: 'admin',
          note: 'Marked Failed to preview error handling UI.',
          timestamp: hoursAgo(28),
        },
      ],
    },
    {
      requestId: 'WD-DEMO-SMP106',
      userId: 'demo-user-06',
      username: 'zen_ace',
      displayAmount: 300,
      currency: 'INR',
      destinationPresetId: 'demo_upi_primary',
      destinationType: 'demo_upi',
      destinationLabel: 'Demo UPI Handle (Primary)',
      destinationMasked: 'player-demo@example-upi',
      idempotencyKey: 'sample-idem-106',
      createdAt: hoursAgo(36),
      updatedAt: hoursAgo(34),
      status: 'cancelled',
      adminNote: 'Cancelled during simulated review.',
      simulated: true,
      providerReference: null,
      statusHistory: [
        {
          id: 'EVT-SMP106A',
          fromStatus: 'created',
          toStatus: 'pending',
          actorId: 'demo-user-06',
          actorRole: 'player',
          note: 'Simulated request created.',
          timestamp: hoursAgo(36),
        },
        {
          id: 'EVT-SMP106B',
          fromStatus: 'pending',
          toStatus: 'cancelled',
          actorId: actorId,
          actorRole: 'admin',
          note: 'Marked Cancelled in demo console.',
          timestamp: hoursAgo(34),
        },
      ],
    },
  ];

  const toAdd = samples.filter((s) => !existingIds.has(s.requestId));
  if (toAdd.length > 0) {
    writeDemoRequests([...toAdd, ...existing]);
  }
  return toAdd.length;
}
