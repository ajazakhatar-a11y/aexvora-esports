import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { Tournament } from '../../types';
import { ImageWithFallback, StatusLabel } from '../common/UIPrimitives';
import { formatRupees } from '../../utils/format';

interface TournamentCardProps {
  tournament: Tournament;
  isRegistered?: boolean;
}

const FORMAT_ACCENTS: Record<
  string,
  { bar: string; border: string; shadow: string; entry: string; btn: string }
> = {
  solo: {
    bar: 'from-[#38BDF8] via-[#2563EB] to-[#4F46E5]',
    border: 'border-[#4F46E5]/18 hover:border-[#2563EB]/45',
    shadow: 'shadow-[0_10px_28px_-12px_rgba(15,29,53,0.16)] hover:shadow-[0_16px_34px_-12px_rgba(37,99,235,0.26)]',
    entry: 'text-[#2563EB]',
    btn: 'bg-gradient-to-r from-[#2563EB] via-[#4F46E5] to-[#7C3AED] text-white hover:brightness-105 shadow-[0_8px_18px_-6px_rgba(79,70,229,0.5)]',
  },
  duo: {
    bar: 'from-[#2563EB] via-[#4F46E5] to-[#7C3AED]',
    border: 'border-[#4F46E5]/18 hover:border-[#4F46E5]/45',
    shadow: 'shadow-[0_10px_28px_-12px_rgba(15,29,53,0.16)] hover:shadow-[0_16px_34px_-12px_rgba(79,70,229,0.26)]',
    entry: 'text-[#4F46E5]',
    btn: 'bg-gradient-to-r from-[#2563EB] via-[#4F46E5] to-[#7C3AED] text-white hover:brightness-105 shadow-[0_8px_18px_-6px_rgba(79,70,229,0.5)]',
  },
  squad: {
    bar: 'from-[#4F46E5] via-[#6366F1] to-[#7C3AED]',
    border: 'border-[#4F46E5]/18 hover:border-[#7C3AED]/45',
    shadow: 'shadow-[0_10px_28px_-12px_rgba(15,29,53,0.16)] hover:shadow-[0_16px_34px_-12px_rgba(124,58,237,0.26)]',
    entry: 'text-[#6D28D9]',
    btn: 'bg-gradient-to-r from-[#2563EB] via-[#4F46E5] to-[#7C3AED] text-white hover:brightness-105 shadow-[0_8px_18px_-6px_rgba(79,70,229,0.5)]',
  },
};

export const TournamentCard: React.FC<TournamentCardProps> = ({
  tournament,
  isRegistered = false,
}) => {
  const availableSlots = Math.max(0, tournament.maxSlots - tournament.registeredCount);
  const formatLabel =
    tournament.teamFormat.charAt(0).toUpperCase() + tournament.teamFormat.slice(1);
  const accent = FORMAT_ACCENTS[tournament.teamFormat] || FORMAT_ACCENTS.solo;

  const entryCost = Math.max(0, tournament.entryCostPoints || 0);
  const entryLabel = entryCost > 0 ? `${formatRupees(entryCost)} Entry` : 'Free Entry';
  const perKillPts = tournament.scoringConfig?.killPoints ?? 0;

  return (
    <article
      className={`cz-glass border ${accent.border} ${accent.shadow} rounded-2xl overflow-hidden flex flex-col transition-all duration-200 hover:-translate-y-0.5`}
    >
      <div className={`h-1.5 w-full bg-gradient-to-r ${accent.bar}`} />
      <div className="relative aspect-[16/9] w-full bg-gradient-to-br from-[#0F1D35] via-[#172B52] to-[#2E1F63] overflow-hidden">
        <ImageWithFallback
          src={tournament.bannerUrl}
          alt={tournament.name}
          fallbackTitle={tournament.name}
          className="w-full h-full object-cover"
        />
        <div className="absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-[#0F1D35]/70 to-transparent pointer-events-none" />
        <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between gap-2 text-xs">
          <span className="bg-white/95 backdrop-blur-sm px-2.5 py-0.5 rounded-full shadow-sm">
            <StatusLabel status={tournament.status} />
          </span>
          {tournament.isDemo && (
            <span className="text-[11px] font-mono font-semibold text-[#7DD3FC] tracking-wide">
              Demo Event
            </span>
          )}
        </div>
      </div>

      <div className="p-4 flex-1 flex flex-col justify-between gap-3">
        <div className="space-y-2">
          <h3 className="font-display text-lg font-bold text-[#102A43] leading-tight line-clamp-2">
            {tournament.name}
          </h3>

          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#4A607A]">
            <span className="font-semibold text-[#102A43]">{tournament.gameMode}</span>
            <span aria-hidden="true">·</span>
            <span>{formatLabel}</span>
            <span aria-hidden="true">·</span>
            <span className={`${accent.entry} font-bold font-mono`}>{entryLabel}</span>
            {(tournament.rewardPoolPoints || 0) > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-[#059669] font-bold font-mono">
                  {formatRupees(tournament.rewardPoolPoints || 0)} Prize
                </span>
              </>
            )}
            {perKillPts > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-[#102A43] font-mono">
                  +{perKillPts} pts/kill
                </span>
              </>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3 pt-2 border-t border-[#102A43]/10 text-xs">
            <div>
              <p className="text-[#4A607A]">Schedule</p>
              <p className="font-mono text-[#102A43] font-semibold mt-0.5 tabular-nums">
                {tournament.matchDate} · {tournament.matchTime}
              </p>
            </div>
            <div>
              <p className="text-[#4A607A]">Slots</p>
              <p className="font-mono text-[#102A43] font-semibold mt-0.5 tabular-nums">
                {availableSlots} / {tournament.maxSlots} left
              </p>
            </div>
          </div>
        </div>

        <Link
          to={`/tournaments/${tournament.id}`}
          className={`w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold transition-all whitespace-nowrap ${
            tournament.status === 'completed' || tournament.status === 'cancelled'
              ? 'bg-white/95 text-[#0F1D35] border border-[#4F46E5]/25 hover:border-[#4F46E5]/50 hover:bg-[#F4F7FF]'
              : isRegistered
                ? 'bg-emerald-600 text-white shadow-[0_6px_16px_-4px_rgba(5,150,105,0.45)] hover:bg-emerald-700'
                : tournament.status === 'live' ||
                    (tournament.status === 'registration_open' && availableSlots > 0)
                  ? accent.btn
                  : 'bg-white/90 text-[#102A43] border border-[#2563EB]/25 hover:bg-white'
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
                      ? 'Join Now'
                      : 'View'}
          </span>
          <ArrowRight className="w-4 h-4" />
        </Link>
      </div>
    </article>
  );
};
