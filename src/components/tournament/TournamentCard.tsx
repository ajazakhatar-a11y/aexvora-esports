import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Calendar, MapPin } from 'lucide-react';
import { Tournament } from '../../types';
import { ImageWithFallback, SmoothProgressBar } from '../common/UIPrimitives';
import { formatRupees } from '../../utils/format';

interface TournamentCardProps {
  tournament: Tournament;
  isRegistered?: boolean;
}

export const TournamentCard: React.FC<TournamentCardProps> = ({
  tournament,
  isRegistered = false,
}) => {
  const maxSlots = Math.max(1, tournament.maxSlots || 1);
  const filled = Math.min(maxSlots, Math.max(0, tournament.registeredCount || 0));
  const availableSlots = Math.max(0, maxSlots - filled);
  const fillPercent = Math.round((filled / maxSlots) * 100);
  const isNearlyFull = fillPercent >= 80 && availableSlots > 0;

  const formatLabel =
    tournament.teamFormat.charAt(0).toUpperCase() + tournament.teamFormat.slice(1);
  const entryCost = Math.max(0, tournament.entryCostPoints || 0);
  const prizePool = Math.max(0, tournament.rewardPoolPoints || 0);
  const perKillInr = Math.max(0, tournament.scoringConfig?.perKillRewardInr || 0);
  const perKillPts = Math.max(0, tournament.scoringConfig?.killPoints || 0);

  const statusText = tournament.status
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());

  const statusDotClass =
    tournament.status === 'registration_open'
      ? 'text-emerald-300'
      : tournament.status === 'live'
        ? 'text-amber-300'
        : tournament.status === 'cancelled'
          ? 'text-rose-300'
          : 'text-slate-200';

  const perKillDisplay =
    perKillInr > 0
      ? formatRupees(perKillInr)
      : perKillPts > 0
        ? `+${perKillPts} pts`
        : '—';

  const fourthLabel = perKillInr > 0 && perKillPts > 0 ? 'Kill Pts' : 'Slots';
  const fourthValue =
    perKillInr > 0 && perKillPts > 0
      ? `+${perKillPts} pts`
      : `${filled} / ${maxSlots}`;

  return (
    <article className="group bg-white border border-slate-200 hover:border-slate-300 rounded-2xl overflow-hidden flex flex-col transition-all duration-200 hover:shadow-[0_10px_28px_-12px_rgba(15,23,42,0.14)]">
      {/* Banner Header */}
      <div className="relative aspect-[16/9] w-full bg-slate-900 overflow-hidden">
        <ImageWithFallback
          src={tournament.bannerUrl}
          alt={tournament.name}
          fallbackTitle={tournament.name}
          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
        />
        <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-slate-950/90 via-slate-950/45 to-transparent pointer-events-none" />
        <div className="absolute bottom-3 left-4 right-4 flex items-end justify-between gap-2">
          <div className="min-w-0">
            <span className={`text-[11px] font-semibold tracking-wide ${statusDotClass}`}>
              {statusText}
            </span>
            <h3 className="font-display text-base font-bold text-white leading-snug line-clamp-1 mt-0.5">
              {tournament.name}
            </h3>
          </div>
          {tournament.isDemo && (
            <span className="text-[10px] font-mono text-slate-200 shrink-0 pb-0.5">
              Demo
            </span>
          )}
        </div>
      </div>

      {/* Card Body */}
      <div className="p-4 flex-1 flex flex-col justify-between gap-3.5">
        <div className="space-y-3">
          {/* Quiet unboxed match meta */}
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1 min-w-0">
              <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span className="font-semibold text-slate-700">{tournament.gameMode}</span>
              <span aria-hidden="true">·</span>
              <span className="truncate">{formatLabel}</span>
              {tournament.map && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="truncate">{tournament.map}</span>
                </>
              )}
            </span>
            <span className="inline-flex items-center gap-1 font-mono tabular-nums text-[11px] shrink-0">
              <Calendar className="w-3 h-3 text-slate-400 shrink-0" />
              {tournament.matchDate} · {tournament.matchTime}
            </span>
          </div>

          {/* Unified Stats Box: Prize Pool, Per Kill, Entry Fee, Kill Pts / Slots */}
          <div className="rounded-xl bg-slate-50 border border-slate-200 grid grid-cols-2 divide-x divide-slate-200 overflow-hidden">
            <div className="divide-y divide-slate-200">
              <div className="px-3 py-2.5">
                <p className="text-[11px] text-slate-500 leading-none">Prize Pool</p>
                <p className="font-mono text-sm font-bold text-emerald-700 tabular-nums mt-1">
                  {prizePool > 0 ? formatRupees(prizePool) : '—'}
                </p>
              </div>
              <div className="px-3 py-2.5">
                <p className="text-[11px] text-slate-500 leading-none">Entry Fee</p>
                <p className="font-mono text-sm font-bold text-[#2563EB] tabular-nums mt-1">
                  {entryCost > 0 ? formatRupees(entryCost) : 'Free'}
                </p>
              </div>
            </div>
            <div className="divide-y divide-slate-200">
              <div className="px-3 py-2.5">
                <p className="text-[11px] text-slate-500 leading-none">Per Kill</p>
                <p className="font-mono text-sm font-bold text-slate-900 tabular-nums mt-1">
                  {perKillDisplay}
                </p>
              </div>
              <div className="px-3 py-2.5">
                <p className="text-[11px] text-slate-500 leading-none">{fourthLabel}</p>
                <p className="font-mono text-sm font-bold text-slate-900 tabular-nums mt-1">
                  {fourthValue}
                </p>
              </div>
            </div>
          </div>

          {/* Slots Fill Progress */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-500 font-mono tabular-nums">
                {filled} / {maxSlots} joined
              </span>
              <span
                className={`font-mono font-semibold tabular-nums ${
                  availableSlots === 0
                    ? 'text-rose-600'
                    : isNearlyFull
                      ? 'text-amber-700'
                      : 'text-slate-700'
                }`}
              >
                {availableSlots === 0 ? 'Full' : `${availableSlots} left`}
              </span>
            </div>
            <SmoothProgressBar
              percent={fillPercent}
              tone={availableSlots === 0 ? 'danger' : isNearlyFull ? 'warning' : 'primary'}
              ariaLabel={`${filled} of ${maxSlots} slots filled`}
            />
          </div>
        </div>

        {/* Action Button */}
        <Link
          to={`/tournaments/${tournament.id}`}
          className={`w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl text-sm font-semibold transition-colors whitespace-nowrap ${
            tournament.status === 'completed' || tournament.status === 'cancelled'
              ? 'bg-slate-100 text-slate-900 hover:bg-slate-200'
              : isRegistered
                ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                : tournament.status === 'live' ||
                    (tournament.status === 'registration_open' && availableSlots > 0)
                  ? 'bg-[#2563EB] text-white hover:bg-[#1D4ED8]'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
          }`}
        >
          <span>
            {tournament.status === 'completed'
              ? 'View Results'
              : tournament.status === 'cancelled'
                ? 'View Details'
                : isRegistered
                  ? 'Joined · View Room'
                  : tournament.status === 'live'
                    ? 'Live · View Match'
                    : tournament.status === 'registration_open' && availableSlots > 0
                      ? 'Join Tournament'
                      : 'View Details'}
          </span>
          <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
        </Link>
      </div>
    </article>
  );
};
