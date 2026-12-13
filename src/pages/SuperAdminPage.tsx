import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Crown, Save, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import {
  getPlatformSettings,
  listAdminAuditLogs,
  listAdminRoles,
  listAllPlayersForAdmin,
  superAdminAssignRole,
  updatePlatformSettings,
  writeAdminAuditLog,
} from '../services/adminService';
import {
  AdminAuditLog,
  AdminRoleDoc,
  UserProfile,
  UserRole,
} from '../types';
import { formatDateTime } from '../utils/format';
import { EmptyState, SkeletonRows } from '../components/common/UIPrimitives';

export const SuperAdminPage: React.FC = () => {
  const { isSuperAdmin, profile, privateAccount } = useAuth();
  const { showToast, confirm } = useToast();

  const [admins, setAdmins] = useState<AdminRoleDoc[]>([]);
  const [players, setPlayers] = useState<UserProfile[]>([]);
  const [logs, setLogs] = useState<AdminAuditLog[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedUid, setSelectedUid] = useState('');
  const [selectedEmail, setSelectedEmail] = useState('');
  const [selectedRole, setSelectedRole] = useState<UserRole>('admin');

  // Platform settings
  const [platformName, setPlatformName] = useState('AEXVORA ESPORTS');
  const [maintenanceMode, setMaintenanceMode] = useState(false);
  const [allowRegistrations, setAllowRegistrations] = useState(true);
  const [defaultKillPoints, setDefaultKillPoints] = useState(10);
  const [defaultBonusPoints, setDefaultBonusPoints] = useState(25);
  const [supportedGamesText, setSupportedGamesText] = useState('Free Fire');

  const loadSuperAdmin = async () => {
    setLoading(true);
    try {
      const [aList, pList, lList, settings] = await Promise.all([
        listAdminRoles(),
        listAllPlayersForAdmin(80),
        listAdminAuditLogs(60),
        getPlatformSettings(),
      ]);
      setAdmins(aList);
      setPlayers(pList);
      setLogs(lList);
      if (pList.length > 0 && !selectedUid) {
        setSelectedUid(pList[0].uid);
      }
      if (settings) {
        setPlatformName(settings.platformName);
        setMaintenanceMode(settings.maintenanceMode);
        setAllowRegistrations(settings.allowRegistrations);
        setDefaultKillPoints(settings.defaultKillPoints);
        setDefaultBonusPoints(settings.defaultBonusPoints);
        setSupportedGamesText((settings.supportedGames || ['Free Fire']).join(', '));
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isSuperAdmin) {
      void loadSuperAdmin();
    }
  }, [isSuperAdmin]);

  if (!isSuperAdmin || !profile) {
    return (
      <EmptyState
        title="Super Admin Authorization Required"
        description="Only verified Super Administrators can manage administrator privileges, global platform configuration, and security audit logs."
        action={
          <Link
            to="/"
            className="inline-flex px-5 py-2.5 rounded-lg bg-[#A3FF12] text-[#0B0C0E] font-bold text-sm"
          >
            Return to Home
          </Link>
        }
      />
    );
  }

  const handleAssignRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUid) return;
    const ok = await confirm({
      title: 'Update Administrator Privileges',
      message: `Assign role "${selectedRole}" to user ${selectedUid}?`,
      confirmLabel: 'Apply Role',
    });
    if (!ok) return;

    try {
      await superAdminAssignRole({
        targetUid: selectedUid,
        targetEmail: selectedEmail || 'assigned-by-super-admin@aexvora.gg',
        role: selectedRole,
        superAdminUid: profile.uid,
      });
      await writeAdminAuditLog({
        actorId: profile.uid,
        actorEmail: privateAccount?.email || 'super_admin',
        actorRole: 'super_admin',
        action: 'assign_role',
        targetType: 'user',
        targetId: selectedUid,
        details: `Assigned role=${selectedRole}`,
      });
      showToast(`Role updated to ${selectedRole}.`, 'success');
      await loadSuperAdmin();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to assign role.', 'error');
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const games = supportedGamesText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      await updatePlatformSettings(profile.uid, {
        platformName,
        maintenanceMode,
        allowRegistrations,
        defaultKillPoints,
        defaultBonusPoints,
        supportedGames: games.length ? games : ['Free Fire'],
      });
      await writeAdminAuditLog({
        actorId: profile.uid,
        actorEmail: privateAccount?.email || 'super_admin',
        actorRole: 'super_admin',
        action: 'update_platform_settings',
        targetType: 'platformSettings',
        targetId: 'global',
        details: `maintenance=${maintenanceMode}, allowReg=${allowRegistrations}`,
      });
      showToast('Global platform settings saved.', 'success');
      await loadSuperAdmin();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update settings.', 'error');
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex items-center gap-3">
        <Crown className="w-7 h-7 text-[#A3FF12]" />
        <div>
          <h2 className="font-display text-3xl font-bold text-[#F5F7FA]">
            Super Admin Control Panel
          </h2>
          <p className="text-xs text-[#8E95A5]">
            Role governance, global configuration, and immutable administrative audit logs
          </p>
        </div>
      </div>

      {loading ? (
        <SkeletonRows rows={6} />
      ) : (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Assign / Revoke Admin Role */}
            <form
              onSubmit={handleAssignRole}
              className="lg:col-span-6 bg-[#13151A] border border-white/8 rounded-xl p-5 space-y-4"
            >
              <h3 className="font-display text-xl font-bold text-[#F5F7FA] flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#A3FF12]" />
                Assign / Revoke Admin Roles
              </h3>
              <div>
                <label className="block text-xs text-[#8E95A5] mb-1">Select User</label>
                <select
                  value={selectedUid}
                  onChange={(e) => setSelectedUid(e.target.value)}
                  className="w-full bg-[#0B0C0E] border border-white/10 rounded-lg px-3 py-2 text-sm"
                >
                  {players.map((p) => (
                    <option key={p.uid} value={p.uid}>
                      @{p.username} · {p.fullName} (current: {p.role})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-[#8E95A5] mb-1">
                    Reference Email (Audit)
                  </label>
                  <input
                    type="email"
                    value={selectedEmail}
                    onChange={(e) => setSelectedEmail(e.target.value)}
                    placeholder="admin@aexvora.gg"
                    className="w-full bg-[#0B0C0E] border border-white/10 rounded-lg px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#8E95A5] mb-1">Target Role</label>
                  <select
                    value={selectedRole}
                    onChange={(e) => setSelectedRole(e.target.value as UserRole)}
                    className="w-full bg-[#0B0C0E] border border-white/10 rounded-lg px-3 py-2 text-sm"
                  >
                    <option value="admin">Admin</option>
                    <option value="super_admin">Super Admin</option>
                    <option value="player">Player (Revoke Admin)</option>
                  </select>
                </div>
              </div>
              <button
                type="submit"
                className="px-5 py-2.5 rounded-lg bg-[#A3FF12] text-[#0B0C0E] font-bold text-sm cursor-pointer"
              >
                Update Role Authorization
              </button>

              <div className="pt-4 border-t border-white/8 space-y-2">
                <p className="text-xs font-semibold text-[#8E95A5]">
                  Authorized Administrators ({admins.length})
                </p>
                <div className="divide-y divide-white/6">
                  {admins.map((a) => (
                    <div
                      key={a.uid}
                      className="py-2 flex items-center justify-between text-xs"
                    >
                      <span className="font-mono text-[#F5F7FA]">{a.email || a.uid}</span>
                      <span className="text-[#A3FF12] font-semibold uppercase">{a.role}</span>
                    </div>
                  ))}
                </div>
              </div>
            </form>

            {/* Platform Settings */}
            <form
              onSubmit={handleSaveSettings}
              className="lg:col-span-6 bg-[#13151A] border border-white/8 rounded-xl p-5 space-y-4"
            >
              <h3 className="font-display text-xl font-bold text-[#F5F7FA]">
                Global Platform Settings
              </h3>
              <div>
                <label className="block text-xs text-[#8E95A5] mb-1">Platform Title</label>
                <input
                  type="text"
                  required
                  value={platformName}
                  onChange={(e) => setPlatformName(e.target.value)}
                  className="w-full bg-[#0B0C0E] border border-white/10 rounded-lg px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-[#8E95A5] mb-1">
                  Supported Esports Titles (comma-separated)
                </label>
                <input
                  type="text"
                  required
                  value={supportedGamesText}
                  onChange={(e) => setSupportedGamesText(e.target.value)}
                  className="w-full bg-[#0B0C0E] border border-white/10 rounded-lg px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-[#8E95A5] mb-1">Default Kill Pts</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={defaultKillPoints}
                    onChange={(e) => setDefaultKillPoints(Number(e.target.value))}
                    className="w-full bg-[#0B0C0E] border border-white/10 rounded-lg px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#8E95A5] mb-1">Default Bonus Pts</label>
                  <input
                    type="number"
                    min={0}
                    max={500}
                    value={defaultBonusPoints}
                    onChange={(e) => setDefaultBonusPoints(Number(e.target.value))}
                    className="w-full bg-[#0B0C0E] border border-white/10 rounded-lg px-3 py-2 text-sm font-mono"
                  />
                </div>
              </div>
              <div className="space-y-2 pt-1">
                <label className="flex items-center gap-2 text-xs text-[#F5F7FA] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={allowRegistrations}
                    onChange={(e) => setAllowRegistrations(e.target.checked)}
                    className="accent-[#A3FF12]"
                  />
                  Allow new tournament registrations globally
                </label>
                <label className="flex items-center gap-2 text-xs text-amber-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={maintenanceMode}
                    onChange={(e) => setMaintenanceMode(e.target.checked)}
                    className="accent-amber-400"
                  />
                  Maintenance Mode Flag
                </label>
              </div>
              <button
                type="submit"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#A3FF12] text-[#0B0C0E] font-bold text-sm cursor-pointer"
              >
                <Save className="w-4 h-4" />
                Save Global Settings
              </button>
            </form>
          </div>

          {/* Immutable Admin Audit Logs */}
          <section className="space-y-3">
            <h3 className="font-display text-2xl font-bold text-[#F5F7FA]">
              Immutable Administrator Audit Logs
            </h3>
            <div className="bg-[#13151A] border border-white/8 rounded-xl overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="text-[#8E95A5] border-b border-white/8">
                  <tr>
                    <th className="py-3 px-4">Time</th>
                    <th className="py-3 px-4">Actor</th>
                    <th className="py-3 px-4">Action</th>
                    <th className="py-3 px-4">Target</th>
                    <th className="py-3 px-4">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/6">
                  {logs.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-6 px-4 text-center text-[#8E95A5]">
                        No administrative actions recorded yet.
                      </td>
                    </tr>
                  ) : (
                    logs.map((log) => (
                      <tr key={log.id}>
                        <td className="py-3 px-4 font-mono text-[#8E95A5] whitespace-nowrap">
                          {formatDateTime(log.createdAt)}
                        </td>
                        <td className="py-3 px-4 text-[#F5F7FA]">
                          {log.actorEmail}{' '}
                          <span className="text-[#A3FF12] uppercase text-[10px]">
                            ({log.actorRole})
                          </span>
                        </td>
                        <td className="py-3 px-4 font-mono text-[#F5F7FA]">{log.action}</td>
                        <td className="py-3 px-4 font-mono text-[#8E95A5]">
                          {log.targetType}:{log.targetId}
                        </td>
                        <td className="py-3 px-4 text-[#8E95A5]">{log.details}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
};
