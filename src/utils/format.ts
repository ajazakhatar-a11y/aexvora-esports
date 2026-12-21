import { Timestamp } from 'firebase/firestore';
import { TournamentStatus } from '../types';

export function formatTimestamp(value?: Timestamp | Date | string | null): string {
  if (!value) return '—';
  let date: Date;
  if (value instanceof Date) {
    date = value;
  } else if (typeof value === 'string') {
    date = new Date(value);
  } else if (typeof (value as Timestamp).toDate === 'function') {
    date = (value as Timestamp).toDate();
  } else {
    return '—';
  }
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function formatDateTime(value?: Timestamp | Date | string | null): string {
  if (!value) return '—';
  let date: Date;
  if (value instanceof Date) {
    date = value;
  } else if (typeof value === 'string') {
    date = new Date(value);
  } else if (typeof (value as Timestamp).toDate === 'function') {
    date = (value as Timestamp).toDate();
  } else {
    return '—';
  }
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('en-IN', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZoneName: 'short',
  });
}

export function formatRupees(amount: number): string {
  const safe = Math.round(Number(amount) || 0);
  const abs = Math.abs(safe).toLocaleString('en-IN');
  return safe < 0 ? `-₹${abs}` : `₹${abs}`;
}

export type TournamentModeFilter = 'all' | 'br' | 'cs' | 'lonewolf' | 'custom';

export const TOURNAMENT_MODE_OPTIONS: ReadonlyArray<{
  id: TournamentModeFilter;
  label: string;
}> = [
  { id: 'all', label: 'All' },
  { id: 'br', label: 'BR' },
  { id: 'cs', label: 'CS' },
  { id: 'lonewolf', label: 'Lone Wolf' },
  { id: 'custom', label: 'Custom' },
];

export function matchesTournamentMode(
  tournament: { gameMode: string; name: string },
  filter: TournamentModeFilter
): boolean {
  if (filter === 'all') return true;
  const mode = (tournament.gameMode || '').toLowerCase();
  const combined = `${mode} ${(tournament.name || '').toLowerCase()}`;

  if (filter === 'br') {
    return (
      /\bbr\b|battle\s*royale/.test(mode) ||
      (/\bbr\b|battle\s*royale/.test(combined) &&
        !/lone\s*wolf|lonewolf|clash|\bcs\b|custom/.test(mode))
    );
  }
  if (filter === 'cs') {
    return /\bcs\b|clash\s*squad|\bclash\b/.test(combined);
  }
  if (filter === 'lonewolf') {
    return /lone\s*wolf|lonewolf/.test(combined);
  }
  if (filter === 'custom') {
    return /\bcustom\b/.test(combined);
  }
  return true;
}

export type TournamentStatusTab = 'ongoing' | 'upcoming' | 'results';

export const TOURNAMENT_STATUS_TABS: ReadonlyArray<{
  id: TournamentStatusTab;
  label: string;
}> = [
  { id: 'ongoing', label: 'Ongoing' },
  { id: 'upcoming', label: 'Upcoming' },
  { id: 'results', label: 'Results' },
];

export function matchesTournamentStatusTab(
  tournament: { status: TournamentStatus },
  tab: TournamentStatusTab
): boolean {
  if (tab === 'ongoing') {
    return tournament.status === 'live';
  }
  if (tab === 'results') {
    return tournament.status === 'completed' || tournament.status === 'cancelled';
  }
  return (
    tournament.status === 'upcoming' ||
    tournament.status === 'registration_open' ||
    tournament.status === 'full' ||
    tournament.status === 'registration_closed'
  );
}

export function getErrorMessage(err: unknown, fallback: string): string {
  const raw = err instanceof Error ? err.message : typeof err === 'string' ? err : '';
  if (!raw) return fallback;

  let extracted = raw.trim();
  if (extracted.startsWith('{') && extracted.endsWith('}')) {
    try {
      const parsed = JSON.parse(extracted) as { error?: unknown };
      if (typeof parsed.error === 'string' && parsed.error.trim()) {
        extracted = parsed.error.trim();
      }
    } catch {
      // Keep original message if not valid JSON
    }
  }

  const lower = extracted.toLowerCase();
  if (
    lower.includes('missing or insufficient permissions') ||
    lower.includes('permission-denied')
  ) {
    return 'Action blocked by permissions. Please verify your email or check your access.';
  }
  if (lower.includes('unavailable') || lower.includes('network')) {
    return 'Network unavailable. Please check your connection and try again.';
  }

  return extracted.replace(/^Firebase:\s*/i, '').trim() || fallback;
}

