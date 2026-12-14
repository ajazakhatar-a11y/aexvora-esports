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
            className="inline-flex px-5 py-2.5 rounded-lg bg-[#A3FF12] text-[#0B0C0E] font-bold text-sm"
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
    <div className="space-y-8">
      <div>
        <h2 className="font-display text-3xl font-bold text-[#F5F7FA]">
          My Matches
        </h2>
        <p className="text-xs text-[#8E95A5] mt-1">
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
              className="inline-flex px-5 py-2.5 rounded-lg bg-[#A3FF12] text-[#0B0C0E] font-bold text-sm"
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
              className="bg-[#13151A] border border-white/8 rounded-xl p-5 space-y-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="font-display text-lg font-bold text-[#F5F7FA]">
                    {reg.tournamentName}
                  </h3>
                  <p className="text-xs font-mono text-[#8E95A5] mt-0.5">
                    Slot #{reg.slotNumber} · {reg.teamFormat.toUpperCase()}
                    {reg.freeFireUid ? ` · UID: ${reg.freeFireUid}` : ''}
                    {reg.freeFireIgn ? ` · ${reg.freeFireIgn}` : ''}
                  </p>
                </div>
                <StatusLabel status={reg.approvalStatus || reg.status} />
              </div>
              <div className="bg-[#0B0C0E] border border-white/8 rounded-lg p-3 flex items-center gap-2 text-xs text-[#8E95A5]">
                <Lock className="w-4 h-4 text-[#A3FF12] shrink-0" />
                <span>Room ID &amp; Password will appear here once published by host.</span>
              </div>
              <Link
                to={`/tournaments/${reg.tournamentId}`}
                className="inline-flex text-xs font-semibold text-[#A3FF12] hover:underline"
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
                className="bg-[#13151A] border border-white/8 rounded-xl p-5 space-y-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs text-[#8E95A5]">{match.tournamentName}</p>
                    <h3 className="font-display text-2xl font-bold text-[#F5F7FA]">
                      Match #{match.matchNumber} · {match.roundName}
                    </h3>
                    <p className="text-xs font-mono text-[#8E95A5] mt-0.5 tabular-nums">
                      {match.map} · {match.scheduledDate} {match.scheduledTime}
                    </p>
                  </div>
                  <StatusLabel status={match.status} />
                </div>

                {/* Room Credentials Box */}
                <div className="bg-[#0B0C0E] border border-white/8 rounded-lg p-4 space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-1.5 font-semibold text-[#F5F7FA]">
                      <KeyRound className="w-4 h-4 text-[#A3FF12]" />
                      Private Room Details
                    </span>
                    {!match.roomPublished && (
                      <span className="text-[#8E95A5]">
                        {match.roomReleaseAt
                          ? `Releases ${match.roomReleaseAt}`
                          : 'Awaiting release'}
                      </span>
                    )}
                  </div>

                  {match.roomPublished && creds ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="flex items-center justify-between bg-[#13151A] rounded-lg px-3 py-2">
                        <div>
                          <p className="text-[10px] text-[#8E95A5]">Room ID</p>
                          <p className="font-mono text-sm font-bold text-[#A3FF12]">
                            {creds.roomId}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => copyText('Room ID', creds.roomId)}
                          className="p-2 text-[#8E95A5] hover:text-white cursor-pointer"
                          aria-label="Copy Room ID"
                        >
                          <Copy className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="flex items-center justify-between bg-[#13151A] rounded-lg px-3 py-2">
                        <div>
                          <p className="text-[10px] text-[#8E95A5]">Password</p>
                          <p className="font-mono text-sm font-bold text-[#F5F7FA]">
                            {creds.roomPassword}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => copyText('Room Password', creds.roomPassword)}
                          className="p-2 text-[#8E95A5] hover:text-white cursor-pointer"
                          aria-label="Copy Room Password"
                        >
                          <Copy className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 text-xs text-[#8E95A5]">
                      <Lock className="w-4 h-4 shrink-0" />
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
                        <span className="text-[#8E95A5]">Submitted: </span>
                        <span className="font-mono text-[#F5F7FA] tabular-nums">
                          #{existingResult.placement} · {existingResult.kills} Kills ·{' '}
                          {existingResult.totalPoints} pts
                        </span>
                        <span className="mx-2 text-[#8E95A5]">·</span>
                        <StatusLabel status={existingResult.status} />
                      </div>
                      <button
                        type="button"
                        onClick={() => setDisputeTarget(existingResult)}
                        className="inline-flex items-center gap-1.5 text-xs text-amber-400 hover:underline cursor-pointer"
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
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#A3FF12] text-[#0B0C0E] font-bold text-xs hover:bg-[#B8FF47] cursor-pointer"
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
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmitResult}
            className="bg-[#13151A] border border-white/10 rounded-xl max-w-md w-full p-6 space-y-4"
          >
            <h3 className="font-display text-2xl font-bold text-[#F5F7FA]">
              Submit Scorecard · Match #{submitTarget.match.matchNumber}
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-[#8E95A5] mb-1">Placement Rank</label>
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
                  className="w-full bg-[#0B0C0E] border border-white/10 rounded-lg px-3 py-2 text-sm font-mono text-[#F5F7FA]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#8E95A5] mb-1">Total Eliminations</label>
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
                  className="w-full bg-[#0B0C0E] border border-white/10 rounded-lg px-3 py-2 text-sm font-mono text-[#F5F7FA]"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs text-[#8E95A5] mb-1">
                Result Screenshot (PNG / JPEG / WebP, max 4MB)
              </label>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => setScreenshotFile(e.target.files?.[0] || null)}
                className="w-full text-xs text-[#8E95A5]"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSubmitTarget(null)}
                className="px-4 py-2 rounded-lg bg-[#1A1D24] text-sm text-[#F5F7FA] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 rounded-lg bg-[#A3FF12] text-[#0B0C0E] text-sm font-bold cursor-pointer"
              >
                {submitting ? 'Submitting...' : 'Submit for Review'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Dispute Modal */}
      {disputeTarget && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleFileDispute}
            className="bg-[#13151A] border border-white/10 rounded-xl max-w-md w-full p-6 space-y-4"
          >
            <h3 className="font-display text-2xl font-bold text-[#F5F7FA]">
              Dispute Match Result
            </h3>
            <div>
              <label className="block text-xs text-[#8E95A5] mb-1">Dispute Reason</label>
              <textarea
                required
                minLength={10}
                maxLength={1500}
                rows={4}
                value={disputeReason}
                onChange={(e) => setDisputeReason(e.target.value)}
                placeholder="Describe the scoring discrepancy or rule violation..."
                className="w-full bg-[#0B0C0E] border border-white/10 rounded-lg p-3 text-sm text-[#F5F7FA]"
              />
            </div>
            <div>
              <label className="block text-xs text-[#8E95A5] mb-1">Evidence Note (Optional)</label>
              <input
                type="text"
                maxLength={1000}
                value={disputeNote}
                onChange={(e) => setDisputeNote(e.target.value)}
                placeholder="Timestamp or match clip reference"
                className="w-full bg-[#0B0C0E] border border-white/10 rounded-lg px-3 py-2 text-sm text-[#F5F7FA]"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDisputeTarget(null)}
                className="px-4 py-2 rounded-lg bg-[#1A1D24] text-sm text-[#F5F7FA] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={filingDispute}
                className="px-4 py-2 rounded-lg bg-amber-400 text-[#0B0C0E] text-sm font-bold cursor-pointer"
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
