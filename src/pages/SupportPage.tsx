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
            className="inline-flex px-5 py-2.5 rounded-lg bg-[#168BFF] text-white font-bold text-sm"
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
      <div className="cz-hero-navy relative overflow-hidden rounded-2xl p-5 sm:p-6 text-white">
        <div className="absolute inset-x-0 top-0 h-[3px] cz-rainbow-bar" />
        <p className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#7DD3FC]">
          Help Desk &amp; Disputes
        </p>
        <h2 className="font-display text-3xl font-extrabold text-white mt-0.5">
          Player Support Center
        </h2>
        <p className="text-xs text-sky-100/85 mt-1">
          Submit complaints, report suspicious activity, or get technical help
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-5 cz-glass relative overflow-hidden rounded-2xl p-5 space-y-4 h-fit"
        >
          <div className="absolute inset-x-0 top-0 h-1 cz-rainbow-bar" />
          <h3 className="font-display text-xl font-bold text-[#0F1D35]">New Support Request</h3>
          <div>
            <label className="block text-xs text-[#5A7184] mb-1.5">Category</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as SupportReport['category'])}
              className="w-full bg-[#F4F9FF] border border-[#CFE2F7] rounded-lg px-3.5 py-2.5 text-sm text-[#102A43]"
            >
              <option value="complaint">Tournament Complaint</option>
              <option value="suspicious_activity">Report Suspicious Activity / Cheating</option>
              <option value="technical">Technical Issue</option>
              <option value="general">General Inquiry</option>
            </select>
          </div>
          <div>
            <label className="block text-xs text-[#5A7184] mb-1.5">Subject</label>
            <input
              type="text"
              required
              minLength={3}
              maxLength={140}
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Summary of the issue"
              className="w-full bg-[#F4F9FF] border border-[#CFE2F7] rounded-lg px-3.5 py-2.5 text-sm text-[#102A43]"
            />
          </div>
          <div>
            <label className="block text-xs text-[#5A7184] mb-1.5">Details</label>
            <textarea
              required
              minLength={10}
              maxLength={2000}
              rows={5}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Include match ID, player username/UID, and relevant context..."
              className="w-full bg-[#F4F9FF] border border-[#CFE2F7] rounded-lg p-3.5 text-sm text-[#102A43]"
            />
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl cz-grad-brand text-white font-extrabold text-sm hover:opacity-95 shadow-sm disabled:opacity-50 cursor-pointer"
          >
            <Send className="w-4 h-4" />
            {submitting ? 'Submitting...' : 'Submit Ticket'}
          </button>
        </form>

        <div className="lg:col-span-7 space-y-6">
          <section className="space-y-3">
            <h3 className="font-display text-xl font-bold text-[#0F1D35]">My Support Tickets</h3>
            {loading ? (
              <SkeletonRows rows={3} />
            ) : reports.length === 0 ? (
              <EmptyState
                title="No Support Tickets"
                description="Your submitted support requests and admin responses will appear here."
              />
            ) : (
              <div className="cz-glass relative overflow-hidden rounded-2xl divide-y divide-[#DCE9F8]/70">
                <div className="h-1 w-full cz-rainbow-bar" />
                {reports.map((rep) => (
                  <div key={rep.id} className="p-5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-[#102A43]">{rep.subject}</p>
                      <StatusLabel status={rep.status} />
                    </div>
                    <p className="text-xs text-[#5A7184]">
                      {rep.category.replace(/_/g, ' ')} · {formatDateTime(rep.createdAt)}
                    </p>
                    <p className="text-sm text-[#5A7184] leading-relaxed">{rep.description}</p>
                    {rep.adminResponse && (
                      <div className="bg-[#F4F9FF] border border-[#DCE9F8] rounded-lg p-3 text-xs text-[#102A43] mt-2">
                        <span className="text-[#168BFF] font-semibold">Admin Response: </span>
                        {rep.adminResponse}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="space-y-3">
            <h3 className="font-display text-xl font-bold text-[#102A43]">
              My Result Disputes
            </h3>
            {disputes.length === 0 ? (
              <p className="text-xs text-[#5A7184]">
                No result disputes filed. Disputes can be initiated from My Matches.
              </p>
            ) : (
              <div className="bg-white border border-[#DCE9F8] rounded-xl divide-y divide-[#EBF2FA]">
                {disputes.map((dsp) => (
                  <div key={dsp.id} className="p-4 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs text-[#5A7184]">
                        Result {dsp.resultId}
                      </span>
                      <StatusLabel status={dsp.status} />
                    </div>
                    <p className="text-sm text-[#102A43]">{dsp.reason}</p>
                    {dsp.resolutionNote && (
                      <p className="text-xs text-[#168BFF]">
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
