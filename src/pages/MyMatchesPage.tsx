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
import { getErrorMessage } from '../utils/format';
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
            className="inline-flex px-5 py-2.5 rounded-xl cz-grad-brand text-white font-bold text-sm hover:opacity-95 transition-all"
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
      <div className="cz-hero-navy relative overflow-hidden rounded-2xl p-5 sm:p-6 text-white">
        <div className="absolute inset-x-0 top-0 h-[3px] cz-rainbow-bar" />
        <p className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#7DD3FC]">
          Active Lobbies &amp; Rooms
        </p>
        <h2 className="font-display text-3xl font-bold text-white mt-0.5">
          My Matches
        </h2>
        <p className="text-xs text-sky-100/85 mt-1">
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
              className="inline-flex px-5 py-2.5 rounded-xl cz-grad-brand text-white font-bold text-sm hover:opacity-95 transition-all"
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
              className="cz-glass relative overflow-hidden rounded-2xl p-5 space-y-3"
            >
              <div className="absolute inset-x-0 top-0 h-1 cz-rainbow-bar" />
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="font-display text-lg font-bold text-[#0F1D35]">
                    {reg.tournamentName}
                  </h3>
                  <p className="text-xs font-mono text-[#475569] mt-0.5">
                    Slot #{reg.slotNumber} · {reg.teamFormat.toUpperCase()}
                    {reg.freeFireUid ? ` · UID: ${reg.freeFireUid}` : ''}
                    {reg.freeFireIgn ? ` · ${reg.freeFireIgn}` : ''}
                  </p>
                </div>
                <StatusLabel status={reg.approvalStatus || reg.status} />
              </div>
              <div className="bg-[#EEF4FF] border border-[#4F46E5]/18 rounded-xl p-3 flex items-center gap-2 text-xs text-[#1E3A5F]">
                <Lock className="w-4 h-4 text-[#4F46E5] shrink-0" />
                <span>Room ID &amp; Password will appear here once published by host.</span>
              </div>
              <Link
                to={`/tournaments/${reg.tournamentId}`}
                className="inline-flex text-xs font-bold text-[#2563EB] hover:text-[#4F46E5] transition-colors"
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

            return (
              <div
                key={match.id}
                className="cz-glass relative overflow-hidden rounded-2xl p-5 space-y-4"
              >
                <div className="absolute inset-x-0 top-0 h-1 cz-rainbow-bar" />
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs text-[#5A7184]">{match.tournamentName}</p>
                    <h3 className="font-display text-2xl font-bold text-[#0F1D35]">
                      Match #{match.matchNumber} · {match.roundName}
                    </h3>
                    <p className="text-xs font-mono text-[#5A7184] mt-0.5 tabular-nums">
                      {match.map} · {match.scheduledDate} {match.scheduledTime}
                    </p>
                  </div>
                  <StatusLabel status={match.status} />
                </div>

                {/* Room Credentials Box */}
                <div className="cz-hero-navy text-white rounded-xl p-4 space-y-3 shadow-inner">
                  <div className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-1.5 font-bold text-[#7DD3FC]">
                      <KeyRound className="w-4 h-4 text-[#38BDF8]" />
                      Private Room Details
                    </span>
                    {!match.roomPublished && (
                      <span className="text-sky-200/85">
                        {match.roomReleaseAt
                          ? `Releases ${match.roomReleaseAt}`
                          : 'Awaiting release'}
                      </span>
                    )}
                  </div>

                  {match.roomPublished && creds ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="flex items-center justify-between bg-white rounded-lg px-3 py-2">
                        <div>
                          <p className="text-[10px] text-[#5A7184]">Room ID</p>
                          <p className="font-mono text-sm font-bold text-[#168BFF]">
                            {creds.roomId}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => copyText('Room ID', creds.roomId)}
                          className="p-2 text-[#5A7184] hover:text-[#102A43] cursor-pointer"
                          aria-label="Copy Room ID"
                        >
                          <Copy className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="flex items-center justify-between bg-white rounded-lg px-3 py-2">
                        <div>
                          <p className="text-[10px] text-[#5A7184]">Password</p>
                          <p className="font-mono text-sm font-bold text-[#102A43]">
                            {creds.roomPassword}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => copyText('Room Password', creds.roomPassword)}
                          className="p-2 text-[#5A7184] hover:text-[#102A43] cursor-pointer"
                          aria-label="Copy Room Password"
                        >
                          <Copy className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 text-xs text-sky-100/85">
                      <Lock className="w-4 h-4 text-[#7DD3FC] shrink-0" />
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
                        <span className="text-[#5A7184]">Submitted: </span>
                        <span className="font-mono text-[#102A43] tabular-nums">
                          #{existingResult.placement} · {existingResult.kills} Kills ·{' '}
                          {existingResult.totalPoints} pts
                        </span>
                        <span className="mx-2 text-[#5A7184]">·</span>
                        <StatusLabel status={existingResult.status} />
                      </div>
                      <button
                        type="button"
                        onClick={() => setDisputeTarget(existingResult)}
                        className="inline-flex items-center gap-1.5 text-xs text-amber-700 hover:underline cursor-pointer"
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
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-xl cz-grad-brand text-white font-bold text-xs hover:opacity-95 shadow-sm cursor-pointer"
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
        <div className="fixed inset-0 z-50 bg-[#102A43]/50 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmitResult}
            className="bg-white border border-[#CFE2F7] rounded-xl max-w-md w-full p-6 space-y-4"
          >
            <h3 className="font-display text-2xl font-bold text-[#102A43]">
              Submit Scorecard · Match #{submitTarget.match.matchNumber}
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-[#5A7184] mb-1">Placement Rank</label>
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
                  className="w-full bg-[#F4F9FF] border border-[#CFE2F7] rounded-lg px-3 py-2 text-sm font-mono text-[#102A43]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#5A7184] mb-1">Total Eliminations</label>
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
                  className="w-full bg-[#F4F9FF] border border-[#CFE2F7] rounded-lg px-3 py-2 text-sm font-mono text-[#102A43]"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs text-[#5A7184] mb-1">
                Result Screenshot (PNG / JPEG / WebP, max 4MB)
              </label>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => setScreenshotFile(e.target.files?.[0] || null)}
                className="w-full text-xs text-[#5A7184]"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSubmitTarget(null)}
                className="px-4 py-2 rounded-lg bg-[#F0F7FF] text-sm text-[#102A43] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 rounded-xl cz-grad-brand text-white text-sm font-bold cursor-pointer hover:opacity-95"
              >
                {submitting ? 'Submitting...' : 'Submit for Review'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Dispute Modal */}
      {disputeTarget && (
        <div className="fixed inset-0 z-50 bg-[#102A43]/50 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleFileDispute}
            className="bg-white border border-[#CFE2F7] rounded-xl max-w-md w-full p-6 space-y-4"
          >
            <h3 className="font-display text-2xl font-bold text-[#102A43]">
              Dispute Match Result
            </h3>
            <div>
              <label className="block text-xs text-[#5A7184] mb-1">Dispute Reason</label>
              <textarea
                required
                minLength={10}
                maxLength={1500}
                rows={4}
                value={disputeReason}
                onChange={(e) => setDisputeReason(e.target.value)}
                placeholder="Describe the scoring discrepancy or rule violation..."
                className="w-full bg-[#F4F9FF] border border-[#CFE2F7] rounded-lg p-3 text-sm text-[#102A43]"
              />
            </div>
            <div>
              <label className="block text-xs text-[#5A7184] mb-1">Evidence Note (Optional)</label>
              <input
                type="text"
                maxLength={1000}
                value={disputeNote}
                onChange={(e) => setDisputeNote(e.target.value)}
                placeholder="Timestamp or match clip reference"
                className="w-full bg-[#F4F9FF] border border-[#CFE2F7] rounded-lg px-3 py-2 text-sm text-[#102A43]"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDisputeTarget(null)}
                className="px-4 py-2 rounded-lg bg-[#F0F7FF] text-sm text-[#102A43] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={filingDispute}
                className="px-4 py-2 rounded-lg bg-amber-500 text-white text-sm font-bold cursor-pointer"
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
