import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, Copy, KeyRound, Lock, Upload } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import {
  getPrivateRoomCredentials,
  listMatchesForTournament,
  listMySubmittedResults,
  submitMatchResult,
} from '../services/matchService';
import { submitResultDispute } from '../services/supportService';
import {
  getTournamentById,
  listUserRegistrations,
} from '../services/tournamentService';
import {
  Match,
  MatchResult,
  MatchRoomCredentials,
  Registration,
  Tournament,
} from '../types';
import { formatRupees, getErrorMessage } from '../utils/format';
import { EmptyState, SkeletonRows, StatusLabel } from '../components/common/UIPrimitives';

export const MyMatchesPage: React.FC = () => {
  const { firebaseUser, profile, isVerified } = useAuth();
  const { showToast } = useToast();

  const [registrations, setRegistrations] = useState<Registration[]>([]);
  const [matches, setMatches] = useState<Match[]>([]);
  const [tournamentsMap, setTournamentsMap] = useState<Record<string, Tournament>>({});
  const [roomCredsMap, setRoomCredsMap] = useState<Record<string, MatchRoomCredentials | null>>({});
  const [myResults, setMyResults] = useState<MatchResult[]>([]);
  const [loading, setLoading] = useState(true);

  // Result Submission Modal state
  const [submitTarget, setSubmitTarget] = useState<{
    match: Match;
    reg: Registration;
  } | null>(null);
  const [kills, setKills] = useState(0);
  const [placement, setPlacement] = useState(1);
  const [screenshotFile, setScreenshotFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Dispute Modal state
  const [disputeTarget, setDisputeTarget] = useState<MatchResult | null>(null);
  const [disputeReason, setDisputeReason] = useState('');
  const [disputeNote, setDisputeNote] = useState('');
  const [filingDispute, setFilingDispute] = useState(false);

  const loadMyMatches = async () => {
    if (!firebaseUser) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [regs, results] = await Promise.all([
        listUserRegistrations(firebaseUser.uid),
        listMySubmittedResults(firebaseUser.uid),
      ]);
      const activeRegs = regs.filter((r) => r.status !== 'cancelled');
      setRegistrations(activeRegs);
      setMyResults(results);

      const regTrnIds = Array.from(new Set(activeRegs.map((r) => r.tournamentId)));
      const [matchGroups, trnDocs] = await Promise.all([
        Promise.all(regTrnIds.map((tid) => listMatchesForTournament(tid))),
        Promise.all(regTrnIds.map((tid) => getTournamentById(tid))),
      ]);

      const matchMap = new Map<string, Match>();
      matchGroups.flat().forEach((m) => {
        matchMap.set(m.id, m);
      });
      const myMatches = Array.from(matchMap.values());
      setMatches(myMatches);

      const tMap: Record<string, Tournament> = {};
      trnDocs.forEach((t, idx) => {
        if (t) tMap[regTrnIds[idx]] = t;
      });
      setTournamentsMap(tMap);

      // Fetch private room credentials ONLY for matches where roomPublished === true
      const creds: Record<string, MatchRoomCredentials | null> = {};
      await Promise.all(
        myMatches
          .filter((m) => m.roomPublished)
          .map(async (m) => {
            creds[m.id] = await getPrivateRoomCredentials(m.id);
          })
      );
      setRoomCredsMap(creds);
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to load your matches.'), 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadMyMatches();
  }, [firebaseUser?.uid]);

  if (!firebaseUser || !profile) {
    return (
      <EmptyState
        title="Sign In to View Your Matches"
        description="Registered lobbies, private Room IDs & Passwords, and match score submission appear here."
        action={
          <Link
            to="/auth"
            className="inline-flex px-5 py-2.5 min-h-[44px] items-center rounded-xl cz-glow-btn text-white font-semibold text-sm transition-all"
          >
            Sign In
          </Link>
        }
      />
    );
  }

  const copyText = async (label: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      showToast(`${label} copied to clipboard.`, 'success');
    } catch {
      showToast(`Unable to copy ${label}.`, 'error');
    }
  };

  const handleSubmitResult = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!submitTarget) return;
    if (!isVerified) {
      showToast('Please verify your email address before submitting match results.', 'error');
      return;
    }
    const trn = tournamentsMap[submitTarget.match.tournamentId];
    if (!trn) {
      showToast('Tournament details are still loading. Please try again.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      await submitMatchResult({
        tournamentId: trn.id,
        tournamentName: trn.name,
        matchId: submitTarget.match.id,
        participantId: submitTarget.reg.teamId || profile.uid,
        participantName: submitTarget.reg.participantName,
        user: profile,
        kills,
        placement,
        scoringConfig: trn.scoringConfig,
        screenshotFile,
      });
      showToast('Result submitted for Admin verification.', 'success');
      setSubmitTarget(null);
      setScreenshotFile(null);
      await loadMyMatches();
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to submit result.'), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleFileDispute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!disputeTarget) return;
    if (!isVerified) {
      showToast('Please verify your email address before filing a dispute.', 'error');
      return;
    }
    setFilingDispute(true);
    try {
      await submitResultDispute({
        userId: profile.uid,
        username: profile.username,
        tournamentId: disputeTarget.tournamentId,
        matchId: disputeTarget.matchId,
        resultId: disputeTarget.id,
        reason: disputeReason,
        evidenceNote: disputeNote,
      });
      showToast('Dispute filed. Admins will review it shortly.', 'success');
      setDisputeTarget(null);
      setDisputeReason('');
      setDisputeNote('');
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to file dispute.'), 'error');
    } finally {
      setFilingDispute(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold text-white">
          My Matches
        </h2>
        <p className="text-xs text-slate-400 mt-0.5">
          Private Room IDs &amp; passwords for your registered lobbies
        </p>
      </div>

      {loading ? (
        <SkeletonRows rows={4} />
      ) : registrations.length === 0 ? (
        <EmptyState
          title="No Joined Tournaments"
          description="Join an open tournament from Home to view match schedules and room credentials."
          action={
            <Link
              to="/"
              className="inline-flex px-5 py-2.5 min-h-[44px] items-center rounded-xl cz-glow-btn text-white font-semibold text-sm transition-all"
            >
              View Tournaments
            </Link>
          }
        />
      ) : matches.length === 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {registrations.map((reg) => (
            <div
              key={reg.id}
              className="relative overflow-hidden cz-glow-card cz-glow-card-hover rounded-2xl p-4 space-y-3"
            >
              <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[2px] cz-glow-line" />
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="font-display text-base font-bold text-white">
                    {reg.tournamentName}
                  </h3>
                  <p className="text-xs font-mono text-slate-400 mt-0.5">
                    Slot #{reg.slotNumber} · {reg.teamFormat.toUpperCase()}
                    {reg.freeFireUid ? ` · UID: ${reg.freeFireUid}` : ''}
                    {reg.freeFireIgn ? ` · ${reg.freeFireIgn}` : ''}
                  </p>
                </div>
                <StatusLabel status={reg.approvalStatus || reg.status} />
              </div>
              <div className="cz-glow-inset rounded-lg p-3 flex items-center gap-2 text-xs text-slate-300">
                <Lock className="w-4 h-4 text-[#38BDF8]/70 shrink-0" />
                <span>Room ID &amp; Password will appear here once published by host.</span>
              </div>
              <Link
                to={`/tournaments/${reg.tournamentId}`}
                className="inline-flex text-xs font-semibold text-[#7DD3FC] hover:text-white transition-colors"
              >
                Open Tournament Lobby →
              </Link>
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {matches.map((match) => {
            const reg = registrations.find((r) => r.tournamentId === match.tournamentId);
            const creds = roomCredsMap[match.id];
            const existingResult = myResults.find((r) => r.matchId === match.id);

            const trn = tournamentsMap[match.tournamentId];
            const perKillInr = trn?.scoringConfig?.perKillRewardInr ?? 0;
            const perKillPts = trn?.scoringConfig?.killPoints ?? 0;

            return (
              <div
                key={match.id}
                className="relative overflow-hidden cz-glow-card cz-glow-card-hover rounded-2xl p-4 sm:p-5 space-y-4"
              >
                <div
                  aria-hidden="true"
                  className={`pointer-events-none absolute inset-x-0 top-0 h-[2px] ${
                    match.status === 'live' ? 'cz-glow-line-red' : 'cz-glow-line'
                  }`}
                />
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs text-[#7DD3FC]/80">{match.tournamentName}</p>
                    <h3 className="font-display text-lg font-bold text-white">
                      Match #{match.matchNumber} · {match.roundName}
                    </h3>
                    <p className="text-xs font-mono text-slate-400 mt-0.5 tabular-nums">
                      {match.map} · {match.scheduledDate} {match.scheduledTime}
                    </p>
                  </div>
                  <StatusLabel status={match.status} />
                </div>

                {trn && (
                  <div className="rounded-xl cz-glow-inset grid grid-cols-3 divide-x divide-[#38BDF8]/12 overflow-hidden">
                    <div className="px-3 py-2">
                      <p className="text-[10px] text-slate-400">Prize Pool</p>
                      <p className="font-mono text-xs sm:text-sm font-bold text-[#7DD3FC] tabular-nums mt-0.5">
                        {formatRupees(trn.rewardPoolPoints || 0)}
                      </p>
                    </div>
                    <div className="px-3 py-2">
                      <p className="text-[10px] text-slate-400">Per Kill</p>
                      <p className="font-mono text-xs sm:text-sm font-bold text-white tabular-nums mt-0.5">
                        {perKillInr > 0
                          ? formatRupees(perKillInr)
                          : perKillPts > 0
                            ? `+${perKillPts} pts`
                            : '—'}
                      </p>
                    </div>
                    <div className="px-3 py-2">
                      <p className="text-[10px] text-slate-400">Entry Fee</p>
                      <p className="font-mono text-xs sm:text-sm font-bold text-[#F87171] tabular-nums mt-0.5">
                        {(trn.entryCostPoints || 0) > 0
                          ? formatRupees(trn.entryCostPoints || 0)
                          : 'Free'}
                      </p>
                    </div>
                  </div>
                )}

                {/* Room Credentials Box */}
                <div className="cz-glow-inset rounded-xl p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-1.5 font-semibold text-white">
                      <KeyRound className="w-4 h-4 text-[#38BDF8]" />
                      Private Room Details
                    </span>
                    {!match.roomPublished && (
                      <span className="text-slate-400">
                        {match.roomReleaseAt
                          ? `Releases ${match.roomReleaseAt}`
                          : 'Awaiting release'}
                      </span>
                    )}
                  </div>

                  {match.roomPublished && creds ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div className="flex items-center justify-between bg-[#070E1F] border border-[#38BDF8]/22 rounded-lg px-3 py-2">
                        <div>
                          <p className="text-[10px] text-slate-400">Room ID</p>
                          <p className="font-mono text-sm font-bold text-[#7DD3FC]">
                            {creds.roomId}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => copyText('Room ID', creds.roomId)}
                          className="p-2 text-slate-400 hover:text-[#7DD3FC] cursor-pointer"
                          aria-label="Copy Room ID"
                        >
                          <Copy className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="flex items-center justify-between bg-[#070E1F] border border-[#38BDF8]/22 rounded-lg px-3 py-2">
                        <div>
                          <p className="text-[10px] text-slate-400">Password</p>
                          <p className="font-mono text-sm font-bold text-white">
                            {creds.roomPassword}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => copyText('Room Password', creds.roomPassword)}
                          className="p-2 text-slate-400 hover:text-[#7DD3FC] cursor-pointer"
                          aria-label="Copy Room Password"
                        >
                          <Copy className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 text-xs text-slate-300">
                      <Lock className="w-4 h-4 text-[#38BDF8]/70 shrink-0" />
                      <span>
                        Credentials remain sealed until published by a CLUTCHZONE administrator.
                      </span>
                    </div>
                  )}
                </div>

                {/* Result Action */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  {existingResult ? (
                    <>
                      <div className="text-xs">
                        <span className="text-slate-400">Submitted: </span>
                        <span className="font-mono font-semibold text-white tabular-nums">
                          #{existingResult.placement} · {existingResult.kills} Kills ·{' '}
                          {existingResult.totalPoints} pts
                        </span>
                        <span className="mx-2 text-[#38BDF8]/40">·</span>
                        <StatusLabel status={existingResult.status} />
                      </div>
                      <button
                        type="button"
                        onClick={() => setDisputeTarget(existingResult)}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-[#F87171] hover:text-[#FCA5A5] hover:underline cursor-pointer"
                      >
                        <AlertTriangle className="w-3.5 h-3.5" />
                        Dispute Result
                      </button>
                    </>
                  ) : (
                    reg && (
                      <button
                        type="button"
                        onClick={() => {
                          setKills(0);
                          setPlacement(1);
                          setScreenshotFile(null);
                          setSubmitTarget({ match, reg });
                        }}
                        className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[42px] rounded-xl cz-glow-btn text-white font-semibold text-xs transition-all cursor-pointer"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        Submit Match Result
                      </button>
                    )
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Result Submission Modal */}
      {submitTarget && (
        <div className="fixed inset-0 z-50 bg-[#03060E]/75 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4">
          <form
            onSubmit={handleSubmitResult}
            className="relative overflow-hidden cz-glow-card rounded-t-2xl sm:rounded-2xl max-w-md w-full p-5 sm:p-6 space-y-4"
          >
            <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[2px] cz-glow-line" />
            <div className="w-10 h-1 rounded-full bg-[#38BDF8]/30 mx-auto sm:hidden" />
            <h3 className="font-display text-xl font-bold text-white">
              Submit Scorecard · Match #{submitTarget.match.matchNumber}
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Placement Rank</label>
                <input
                  type="number"
                  min={1}
                  max={200}
                  required
                  value={placement || ''}
                  onChange={(e) => {
                    const parsed = Number(e.target.value);
                    setPlacement(Number.isFinite(parsed) ? Math.max(0, Math.trunc(parsed)) : 1);
                  }}
                  className="w-full min-h-[44px] cz-glow-input rounded-lg px-3 py-2 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Total Eliminations</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  required
                  value={kills}
                  onChange={(e) => {
                    const parsed = Number(e.target.value);
                    setKills(Number.isFinite(parsed) ? Math.max(0, Math.trunc(parsed)) : 0);
                  }}
                  className="w-full min-h-[44px] cz-glow-input rounded-lg px-3 py-2 text-sm font-mono"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Result Screenshot (PNG / JPEG / WebP, max 4MB)
              </label>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => setScreenshotFile(e.target.files?.[0] || null)}
                className="w-full text-xs text-slate-300 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border file:border-[#38BDF8]/30 file:bg-[#0B1730] file:text-[#7DD3FC] file:text-xs file:font-semibold"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSubmitTarget(null)}
                className="px-4 py-2.5 min-h-[44px] rounded-xl bg-[#0B1730] border border-[#38BDF8]/25 hover:border-[#38BDF8]/50 text-sm font-semibold text-slate-200 hover:text-white cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2.5 min-h-[44px] rounded-xl cz-glow-btn text-white text-sm font-semibold cursor-pointer transition-all"
              >
                {submitting ? 'Submitting...' : 'Submit for Review'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Dispute Modal */}
      {disputeTarget && (
        <div className="fixed inset-0 z-50 bg-[#03060E]/75 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4">
          <form
            onSubmit={handleFileDispute}
            className="relative overflow-hidden cz-glow-card-red rounded-t-2xl sm:rounded-2xl max-w-md w-full p-5 sm:p-6 space-y-4"
          >
            <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[2px] cz-glow-line-red" />
            <div className="w-10 h-1 rounded-full bg-[#F87171]/35 mx-auto sm:hidden" />
            <h3 className="font-display text-xl font-bold text-white">
              Dispute Match Result
            </h3>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Dispute Reason</label>
              <textarea
                required
                minLength={10}
                maxLength={1500}
                rows={4}
                value={disputeReason}
                onChange={(e) => setDisputeReason(e.target.value)}
                placeholder="Describe the scoring discrepancy or rule violation..."
                className="w-full cz-glow-input rounded-lg p-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Evidence Note (Optional)</label>
              <input
                type="text"
                maxLength={1000}
                value={disputeNote}
                onChange={(e) => setDisputeNote(e.target.value)}
                placeholder="Timestamp or match clip reference"
                className="w-full min-h-[44px] cz-glow-input rounded-lg px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDisputeTarget(null)}
                className="px-4 py-2.5 min-h-[44px] rounded-xl bg-[#0B1730] border border-[#38BDF8]/25 hover:border-[#38BDF8]/50 text-sm font-semibold text-slate-200 hover:text-white cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={filingDispute}
                className="px-4 py-2.5 min-h-[44px] rounded-xl cz-glow-btn-red text-white text-sm font-semibold cursor-pointer"
              >
                {filingDispute ? 'Filing...' : 'Submit Dispute'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
