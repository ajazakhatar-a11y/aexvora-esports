import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { Tournament } from '../../types';
import { ImageWithFallback, StatusLabel } from '../common/UIPrimitives';

interface TournamentCardProps {
  tournament: Tournament;
  isRegistered?: boolean;
}

export const TournamentCard: React.FC<TournamentCardProps> = ({
  tournament,
  isRegistered = false,
}) => {
  const availableSlots = Math.max(0, tournament.maxSlots - tournament.registeredCount);
  const formatLabel =
    tournament.teamFormat.charAt(0).toUpperCase() + tournament.teamFormat.slice(1);

  return (
    <article className="bg-[#13151A] border border-white/8 rounded-xl overflow-hidden flex flex-col hover:border-white/15 transition-colors">
      <div className="relative aspect-video bg-[#1A1D24] overflow-hidden">
        <ImageWithFallback
          src={tournament.bannerUrl}
          alt={tournament.name}
          fallbackTitle={tournament.name}
          className="w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#13151A] via-[#13151A]/30 to-transparent" />
        <div className="absolute bottom-3 left-4 right-4 flex items-center justify-between gap-2 text-xs">
          <StatusLabel status={tournament.status} />
          {tournament.isDemo && (
            <span className="text-[11px] font-mono text-amber-300 tracking-wide">
              Demo Event
            </span>
          )}
        </div>
      </div>

      <div className="p-5 flex-1 flex flex-col justify-between gap-4">
        <div className="space-y-2.5">
          <h3 className="font-display text-xl font-bold text-[#F5F7FA] leading-tight line-clamp-2">
            {tournament.name}
          </h3>

          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#8E95A5]">
            <span>{tournament.gameMode}</span>
            <span aria-hidden="true">·</span>
            <span>{formatLabel}</span>
            <span aria-hidden="true">·</span>
            <span className="text-[#A3FF12] font-medium">Free Entry</span>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-2 border-t border-white/6 text-xs">
            <div>
              <p className="text-[#8E95A5]">Match Schedule</p>
              <p className="font-mono text-[#F5F7FA] mt-0.5 tabular-nums">
                {tournament.matchDate} · {tournament.matchTime}
              </p>
            </div>
            <div>
              <p className="text-[#8E95A5]">Available Slots</p>
              <p className="font-mono text-[#F5F7FA] mt-0.5 tabular-nums">
                {availableSlots} / {tournament.maxSlots} open
              </p>
            </div>
          </div>
        </div>

        <Link
          to={`/tournaments/${tournament.id}`}
          className={`w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap ${
            isRegistered
              ? 'bg-[#1A1D24] text-[#A3FF12] border border-[#A3FF12]/30 hover:bg-[#252932]'
              : tournament.status === 'registration_open' && availableSlots > 0
                ? 'bg-[#A3FF12] text-[#0B0C0E] hover:bg-[#B8FF47]'
                : 'bg-[#1A1D24] text-[#F5F7FA] hover:bg-[#252932]'
          }`}
        >
          <span>
            {isRegistered
              ? 'Registered · View Lobby'
              : tournament.status === 'registration_open' && availableSlots > 0
                ? 'Join Tournament'
                : 'View Details'}
          </span>
          <ArrowRight className="w-4 h-4" />
        </Link>
      </div>
    </article>
  );
};
