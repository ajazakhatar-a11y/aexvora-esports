import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Coins, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { listWalletTransactions } from '../services/walletService';
import { WalletTransaction } from '../types';
import { formatDateTime } from '../utils/format';
import { EmptyState, SkeletonRows } from '../components/common/UIPrimitives';

export const WalletPage: React.FC = () => {
  const { firebaseUser, wallet } = useAuth();
  const [transactions, setTransactions] = useState<WalletTransaction[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!firebaseUser) {
      setLoading(false);
      return;
    }
    setLoading(true);
    listWalletTransactions(firebaseUser.uid)
      .then(setTransactions)
      .finally(() => setLoading(false));
  }, [firebaseUser?.uid]);

  if (!firebaseUser) {
    return (
      <EmptyState
        title="Sign In to View Your Virtual Wallet"
        description="Track your non-cash tournament reward points and complete transaction audit ledger."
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

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-3xl font-bold text-[#F5F7FA]">
          Virtual Points Wallet
        </h2>
        <p className="text-xs text-[#8E95A5] mt-1">
          Non-cash community achievement and tournament reward ledger
        </p>
      </div>

      {/* Policy Notice */}
      <div className="bg-[#13151A] border border-white/8 rounded-xl p-4 flex items-start gap-3 text-xs text-[#8E95A5]">
        <ShieldCheck className="w-5 h-5 text-[#A3FF12] shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          All AEXVORA ESPORTS tournaments are 100% free to enter. Virtual Points have zero cash
          value, cannot be purchased or withdrawn, and cannot be exchanged for real-world currency.
          Every adjustment is permanently logged below.
        </p>
      </div>

      {/* Wallet Balances */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-[#13151A] border border-white/10 rounded-xl p-5 space-y-1">
          <p className="text-xs text-[#8E95A5] flex items-center gap-1.5">
            <Coins className="w-4 h-4 text-[#A3FF12]" />
            Available Points
          </p>
          <p className="font-mono text-3xl font-bold text-[#A3FF12] tabular-nums">
            {wallet?.availablePoints ?? 0} VP
          </p>
        </div>
        <div className="bg-[#13151A] border border-white/8 rounded-xl p-5 space-y-1">
          <p className="text-xs text-[#8E95A5]">Lifetime Earned</p>
          <p className="font-mono text-3xl font-bold text-[#F5F7FA] tabular-nums">
            {wallet?.earnedPoints ?? 0} VP
          </p>
        </div>
        <div className="bg-[#13151A] border border-white/8 rounded-xl p-5 space-y-1">
          <p className="text-xs text-[#8E95A5]">Tournament Activity / Adjustments</p>
          <p className="font-mono text-3xl font-bold text-[#F5F7FA] tabular-nums">
            {wallet?.spentPoints ?? 0} VP
          </p>
        </div>
      </div>

      {/* Transaction History */}
      <section className="space-y-3">
        <h3 className="font-display text-xl font-bold text-[#F5F7FA]">
          Transaction Audit History
        </h3>
        {loading ? (
          <SkeletonRows rows={4} />
        ) : transactions.length === 0 ? (
          <EmptyState
            title="No Transactions Yet"
            description="Virtual points awarded from tournaments or admin distributions will appear in this audit log."
          />
        ) : (
          <div className="bg-[#13151A] border border-white/8 rounded-xl overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-[#8E95A5] border-b border-white/8">
                <tr>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4">Description</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                  <th className="py-3 px-4 text-right">Balance After</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/6">
                {transactions.map((tx) => (
                  <tr key={tx.id}>
                    <td className="py-3 px-4 font-mono text-[#8E95A5] whitespace-nowrap">
                      {formatDateTime(tx.createdAt)}
                    </td>
                    <td className="py-3 px-4 capitalize text-[#F5F7FA]">
                      {tx.type.replace(/_/g, ' ')}
                    </td>
                    <td className="py-3 px-4 text-[#8E95A5]">{tx.description}</td>
                    <td
                      className={`py-3 px-4 text-right font-mono font-bold tabular-nums ${
                        tx.amount >= 0 ? 'text-[#A3FF12]' : 'text-rose-400'
                      }`}
                    >
                      {tx.amount >= 0 ? `+${tx.amount}` : tx.amount} VP
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-[#F5F7FA] tabular-nums">
                      {tx.balanceAfter} VP
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
