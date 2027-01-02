import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Send } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import {
  listMyDisputes,
  listMyReports,
  submitSupportReport,
} from '../services/supportService';
import { ResultDispute, SupportReport } from '../types';
import { formatDateTime, getErrorMessage } from '../utils/format';
import { EmptyState, SkeletonRows, StatusLabel } from '../components/common/UIPrimitives';

export const SupportPage: React.FC = () => {
  const { firebaseUser, profile, isVerified } = useAuth();
  const { showToast } = useToast();

  const [category, setCategory] = useState<SupportReport['category']>('complaint');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [reports, setReports] = useState<SupportReport[]>([]);
  const [disputes, setDisputes] = useState<ResultDispute[]>([]);
  const [loading, setLoading] = useState(true);

  const loadSupport = async () => {
    if (!firebaseUser) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [reps, dsps] = await Promise.all([
        listMyReports(firebaseUser.uid),
        listMyDisputes(firebaseUser.uid),
      ]);
      setReports(reps);
      setDisputes(dsps);
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to load support tickets.'), 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadSupport();
  }, [firebaseUser?.uid]);

  if (!firebaseUser || !profile) {
    return (
      <EmptyState
        title="Sign In to Contact Support"
        description="Submit player complaints, report technical bugs or suspicious play, and track ticket resolutions."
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isVerified) {
      showToast('Please verify your email address before submitting a support ticket.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      await submitSupportReport({
        userId: profile.uid,
        username: profile.username,
        category,
        subject,
        description,
      });
      setSubject('');
      setDescription('');
      showToast('Support ticket submitted.', 'success');
      await loadSupport();
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to submit ticket.'), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold text-white">
          Support Center
        </h2>
        <p className="text-xs text-slate-400 mt-0.5">
          Submit complaints, report suspicious activity, or get technical help
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <form
          onSubmit={handleSubmit}
          className="relative overflow-hidden lg:col-span-5 cz-glow-card rounded-2xl p-5 space-y-4 h-fit"
        >
          <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[2px] cz-glow-line" />
          <h3 className="font-display text-lg font-bold text-white">New Support Request</h3>
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">Category</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as SupportReport['category'])}
              className="w-full min-h-[44px] cz-glow-input rounded-lg px-3.5 py-2.5 text-sm"
            >
              <option value="complaint">Tournament Complaint</option>
              <option value="suspicious_activity">Report Suspicious Activity / Cheating</option>
              <option value="technical">Technical Issue</option>
              <option value="general">General Inquiry</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">Subject</label>
            <input
              type="text"
              required
              minLength={3}
              maxLength={140}
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Summary of the issue"
              className="w-full min-h-[44px] cz-glow-input rounded-lg px-3.5 py-2.5 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">Details</label>
            <textarea
              required
              minLength={10}
              maxLength={2000}
              rows={5}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Include match ID, player username/UID, and relevant context..."
              className="w-full cz-glow-input rounded-lg p-3.5 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 min-h-[44px] rounded-xl cz-glow-btn text-white font-semibold text-sm disabled:opacity-50 cursor-pointer transition-all"
          >
            <Send className="w-4 h-4" />
            {submitting ? 'Submitting...' : 'Submit Ticket'}
          </button>
        </form>

        <div className="lg:col-span-7 space-y-6">
          <section className="space-y-3">
            <h3 className="font-display text-lg font-bold text-white">My Support Tickets</h3>
            {loading ? (
              <SkeletonRows rows={3} />
            ) : reports.length === 0 ? (
              <EmptyState
                title="No Support Tickets"
                description="Your submitted support requests and admin responses will appear here."
              />
            ) : (
              <div className="relative cz-glow-card rounded-2xl overflow-hidden divide-y divide-[#38BDF8]/12">
                <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[2px] cz-glow-line" />
                {reports.map((rep) => (
                  <div key={rep.id} className="p-5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-white">{rep.subject}</p>
                      <StatusLabel status={rep.status} />
                    </div>
                    <p className="text-xs text-slate-400">
                      {rep.category.replace(/_/g, ' ')} · {formatDateTime(rep.createdAt)}
                    </p>
                    <p className="text-sm text-slate-300 leading-relaxed">{rep.description}</p>
                    {rep.adminResponse && (
                      <div className="cz-glow-inset rounded-lg p-3 text-xs text-slate-200 mt-2">
                        <span className="text-[#7DD3FC] font-semibold">Admin Response: </span>
                        {rep.adminResponse}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="space-y-3">
            <h3 className="font-display text-lg font-bold text-white">
              My Result Disputes
            </h3>
            {disputes.length === 0 ? (
              <p className="text-xs text-slate-400">
                No result disputes filed. Disputes can be initiated from My Matches.
              </p>
            ) : (
              <div className="relative cz-glow-card-red rounded-2xl overflow-hidden divide-y divide-[#F87171]/16">
                <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[2px] cz-glow-line-red" />
                {disputes.map((dsp) => (
                  <div key={dsp.id} className="p-4 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs text-slate-400">
                        Result {dsp.resultId}
                      </span>
                      <StatusLabel status={dsp.status} />
                    </div>
                    <p className="text-sm text-white">{dsp.reason}</p>
                    {dsp.resolutionNote && (
                      <p className="text-xs text-[#7DD3FC]">
                        Resolution: {dsp.resolutionNote}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
