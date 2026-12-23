import { useEffect, useState } from 'react';
import {
  Database,
  Download,
  FileText,
  KeyRound,
  Plus,
  Save,
  Shield,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import { api } from '../lib/api.ts';
import { formatDateTime, getRoleLabel } from '../lib/format.ts';
import type {
  AuditLog,
  Category,
  Department,
  Region,
  RolePermissionMatrix,
  SiteContent,
  User,
  UserRole,
} from '../types.ts';

interface SuperAdminDashboardProps {
  token: string;
  onDataChanged: () => void;
}

type AdminTab = 'users' | 'master' | 'content' | 'audit';

export default function SuperAdminDashboard({
  token,
  onDataChanged,
}: SuperAdminDashboardProps) {
  const [tab, setTab] = useState<AdminTab>('users');
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);

  // Overview state
  const [users, setUsers] = useState<User[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [regions, setRegions] = useState<Region[]>([]);
  const [siteContent, setSiteContent] = useState<SiteContent | null>(null);
  const [rolePermissions, setRolePermissions] = useState<
    RolePermissionMatrix[]
  >([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);

  // New user form
  const [newName, setNewName] = useState('');
  const [newNip, setNewNip] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newRole, setNewRole] = useState<UserRole>('petugas');
  const [newDeptId, setNewDeptId] = useState('dept-sampah');
  const [newPassword, setNewPassword] = useState('');

  // Reset password modal inline
  const [resetTargetId, setResetTargetId] = useState<string | null>(null);
  const [resetPasswordVal, setResetPasswordVal] = useState('');

  // Audit search
  const [auditQuery, setAuditQuery] = useState('');

  // New Master Data forms
  const [newCatName, setNewCatName] = useState('');
  const [newCatDept, setNewCatDept] = useState('dept-sampah');
  const [newDeptName, setNewDeptName] = useState('');
  const [newDeptShort, setNewDeptShort] = useState('');
  const [newKecName, setNewKecName] = useState('');
  const [newKelCsv, setNewKelCsv] = useState('');

  const loadOverview = async () => {
    setLoading(true);
    try {
      const data = await api.getSuperAdminOverview(token);
      setUsers(data.users);
      setCategories(data.categories);
      setDepartments(data.departments);
      setRegions(data.regions);
      setSiteContent(data.siteContent);
      setRolePermissions(data.rolePermissions);
      setAuditLogs(data.auditLogs);
    } catch (err: any) {
      setNotice({ type: 'err', text: err.message || 'Gagal memuat konsol.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOverview();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    try {
      await api.createUser(
        {
          name: newName,
          nip: newNip,
          phone: newPhone,
          role: newRole,
          departmentId:
            newRole === 'kabid' || newRole === 'petugas'
              ? newDeptId
              : undefined,
          password: newPassword,
        },
        token
      );
      setNewName('');
      setNewNip('');
      setNewPhone('');
      setNewPassword('');
      setNotice({ type: 'ok', text: 'Akun pengguna baru berhasil dibuat.' });
      await loadOverview();
    } catch (err: any) {
      setNotice({ type: 'err', text: err.message });
    }
  };

  const handleToggleActive = async (u: User) => {
    setNotice(null);
    try {
      await api.updateUser(u.id, { active: !u.active }, token);
      setNotice({
        type: 'ok',
        text: `Akun ${u.name} ${!u.active ? 'diaktifkan' : 'dinonaktifkan'}.`,
      });
      await loadOverview();
    } catch (err: any) {
      setNotice({ type: 'err', text: err.message });
    }
  };

  const handleChangeUserRole = async (u: User, role: UserRole) => {
    setNotice(null);
    try {
      await api.updateUser(
        u.id,
        { role, departmentId: u.departmentId },
        token
      );
      setNotice({ type: 'ok', text: `Peran ${u.name} diperbarui.` });
      await loadOverview();
    } catch (err: any) {
      setNotice({ type: 'err', text: err.message });
    }
  };

  const handleResetPassword = async (userId: string) => {
    if (resetPasswordVal.length < 6) {
      setNotice({ type: 'err', text: 'Kata sandi baru minimal 6 karakter.' });
      return;
    }
    try {
      await api.resetUserPassword(userId, resetPasswordVal, token);
      setResetTargetId(null);
      setResetPasswordVal('');
      setNotice({ type: 'ok', text: 'Kata sandi berhasil direset.' });
      await loadOverview();
    } catch (err: any) {
      setNotice({ type: 'err', text: err.message });
    }
  };

  const saveMasterData = async (
    nextCategories = categories,
    nextDepts = departments,
    nextRegions = regions
  ) => {
    setNotice(null);
    try {
      await api.updateMasterData(
        {
          categories: nextCategories,
          departments: nextDepts,
          regions: nextRegions,
        },
        token
      );
      setCategories(nextCategories);
      setDepartments(nextDepts);
      setRegions(nextRegions);
      setNotice({ type: 'ok', text: 'Data master berhasil disimpan.' });
      onDataChanged();
    } catch (err: any) {
      setNotice({ type: 'err', text: err.message });
    }
  };

  const saveSettings = async (msg = 'Pengaturan berhasil disimpan.') => {
    setNotice(null);
    try {
      await api.updateSettings(
        {
          siteContent,
          rolePermissions,
        },
        token
      );
      setNotice({ type: 'ok', text: msg });
      onDataChanged();
      await loadOverview();
    } catch (err: any) {
      setNotice({ type: 'err', text: err.message });
    }
  };

  const handleDownloadBackup = async () => {
    try {
      const db = await api.downloadBackup(token);
      const blob = new Blob([JSON.stringify(db, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `dlhk-care-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setNotice({ type: 'ok', text: 'File backup JSON berhasil diunduh.' });
    } catch (err: any) {
      setNotice({ type: 'err', text: err.message });
    }
  };

  const handleRestoreBackup = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setNotice(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      await api.restoreBackup(parsed, token);
      setNotice({
        type: 'ok',
        text: 'Database berhasil dipulihkan dari file backup.',
      });
      onDataChanged();
      await loadOverview();
    } catch (err: any) {
      setNotice({
        type: 'err',
        text: err.message || 'Gagal memulihkan file backup.',
      });
    }
    e.target.value = '';
  };

  const filteredLogs = auditLogs.filter((l) => {
    if (!auditQuery.trim()) return true;
    const q = auditQuery.toLowerCase();
    return `${l.actorName} ${l.action} ${l.target} ${l.detail}`
      .toLowerCase()
      .includes(q);
  });

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Konsol Super Admin & Konfigurasi Sistem
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Kelola akun pengguna, hak akses, data master, konten publik, log aktivitas, dan cadangan data.
          </p>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap gap-1 p-1 bg-slate-100 rounded-xl w-fit">
        {[
          { id: 'users', icon: Users, label: 'Pengguna & Peran' },
          { id: 'master', icon: Database, label: 'Data Master' },
          { id: 'content', icon: FileText, label: 'Konten Halaman' },
          { id: 'audit', icon: Shield, label: 'Audit & Backup' },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setTab(t.id as AdminTab);
                setNotice(null);
              }}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg cursor-pointer whitespace-nowrap ${
                tab === t.id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {notice && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-medium ${
            notice.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}
        >
          {notice.text}
        </div>
      )}

      {loading ? (
        <div className="h-48 bg-white border border-slate-200 rounded-xl animate-pulse" />
      ) : (
        <>
          {/* TAB 1: USERS & PERMISSIONS */}
          {tab === 'users' && (
            <div className="space-y-6">
              <form
                onSubmit={handleCreateUser}
                className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
              >
                <h2 className="text-sm font-bold text-slate-900">
                  Tambah Akun Pengguna Baru
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                  <input
                    type="text"
                    required
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="Nama Lengkap"
                    className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                  <input
                    type="text"
                    inputMode="numeric"
                    required
                    value={newNip}
                    onChange={(e) => setNewNip(e.target.value)}
                    placeholder="NIP (18 digit)"
                    className="px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                  />
                  <input
                    type="text"
                    value={newPhone}
                    onChange={(e) => setNewPhone(e.target.value)}
                    placeholder="No. HP / WA"
                    className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                  <select
                    value={newRole}
                    onChange={(e) => setNewRole(e.target.value as UserRole)}
                    className="px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="admin">Admin / Operator</option>
                    <option value="kabid">Kepala Bidang</option>
                    <option value="petugas">Petugas Lapangan</option>
                    <option value="kadis">Kepala Dinas</option>
                    <option value="super_admin">Super Admin</option>
                  </select>
                  {(newRole === 'kabid' || newRole === 'petugas') ? (
                    <select
                      value={newDeptId}
                      onChange={(e) => setNewDeptId(e.target.value)}
                      className="px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                    >
                      {departments.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.shortName}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <div className="text-[11px] text-slate-400 flex items-center px-2">
                      Lintas Bidang
                    </div>
                  )}
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Kata Sandi Awal"
                    className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-medium cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Tambah Akun
                </button>
              </form>

              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                        <th className="py-3 px-4 font-semibold">Nama & Kontak</th>
                        <th className="py-3 px-4 font-semibold">Peran</th>
                        <th className="py-3 px-4 font-semibold">Bidang</th>
                        <th className="py-3 px-4 font-semibold">Status</th>
                        <th className="py-3 px-4 font-semibold text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {users.map((u) => (
                        <tr key={u.id}>
                          <td className="py-3 px-4">
                            <div className="font-semibold text-slate-900">
                              {u.name}
                            </div>
                            <div className="text-slate-500">
                              <span className="font-mono">NIP: {u.nip}</span> · {u.phone}
                            </div>
                          </td>
                          <td className="py-3 px-4">
                            <select
                              value={u.role}
                              onChange={(e) =>
                                handleChangeUserRole(u, e.target.value as UserRole)
                              }
                              className="px-2 py-1 text-xs border border-slate-300 rounded bg-white"
                            >
                              <option value="admin">Admin / Operator</option>
                              <option value="kabid">Kepala Bidang</option>
                              <option value="petugas">Petugas Lapangan</option>
                              <option value="kadis">Kepala Dinas</option>
                              <option value="super_admin">Super Admin</option>
                              <option value="masyarakat">Masyarakat</option>
                            </select>
                          </td>
                          <td className="py-3 px-4 text-slate-600">
                            {departments.find((d) => d.id === u.departmentId)
                              ?.shortName || '-'}
                          </td>
                          <td className="py-3 px-4">
                            <span
                              className={`font-semibold ${
                                u.active ? 'text-emerald-700' : 'text-red-700'
                              }`}
                            >
                              {u.active ? 'Aktif' : 'Nonaktif'}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                            {resetTargetId === u.id ? (
                              <span className="inline-flex items-center gap-1.5">
                                <input
                                  type="password"
                                  value={resetPasswordVal}
                                  onChange={(e) =>
                                    setResetPasswordVal(e.target.value)
                                  }
                                  placeholder="Sandi baru"
                                  className="px-2 py-1 text-xs border border-slate-300 rounded w-28"
                                />
                                <button
                                  type="button"
                                  onClick={() => handleResetPassword(u.id)}
                                  className="px-2.5 py-1 rounded bg-emerald-800 text-white text-xs cursor-pointer"
                                >
                                  Simpan
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setResetTargetId(null)}
                                  className="text-slate-500 hover:underline cursor-pointer"
                                >
                                  Batal
                                </button>
                              </span>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setResetTargetId(u.id);
                                    setResetPasswordVal('');
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 hover:bg-slate-50 text-slate-700 cursor-pointer"
                                >
                                  <KeyRound className="w-3 h-3" />
                                  Reset Sandi
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleToggleActive(u)}
                                  className="px-2.5 py-1 rounded border border-slate-300 hover:bg-slate-50 text-slate-700 cursor-pointer"
                                >
                                  {u.active ? 'Nonaktifkan' : 'Aktifkan'}
                                </button>
                              </>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Role Permission Matrix */}
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                <h2 className="text-sm font-bold text-slate-900">
                  Matriks Peran & Hak Akses Sistem
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {rolePermissions.map((rp) => (
                    <div
                      key={rp.role}
                      className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-2"
                    >
                      <div className="text-xs font-bold text-slate-900">
                        {rp.label}
                      </div>
                      <ul className="space-y-1 text-xs text-slate-600">
                        {rp.permissions.map((perm) => (
                          <li key={perm}>· {perm}</li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: MASTER DATA */}
          {tab === 'master' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Categories */}
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                <h2 className="text-sm font-bold text-slate-900">
                  Kategori Pengaduan ({categories.length})
                </h2>
                <div className="space-y-2">
                  <input
                    type="text"
                    value={newCatName}
                    onChange={(e) => setNewCatName(e.target.value)}
                    placeholder="Nama kategori baru..."
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                  <select
                    value={newCatDept}
                    onChange={(e) => setNewCatDept(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                  >
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        Default: {d.shortName}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      if (!newCatName.trim()) return;
                      const next = [
                        ...categories,
                        {
                          id: `cat-${Date.now()}`,
                          name: newCatName.trim(),
                          description: newCatName.trim(),
                          defaultDepartmentId: newCatDept,
                          active: true,
                        },
                      ];
                      setNewCatName('');
                      saveMasterData(next, departments, regions);
                    }}
                    className="w-full py-2 rounded-lg bg-emerald-800 text-white text-xs font-medium cursor-pointer"
                  >
                    + Tambah Kategori
                  </button>
                </div>
                <div className="divide-y divide-slate-200 text-xs">
                  {categories.map((c) => (
                    <div
                      key={c.id}
                      className="py-2.5 flex items-center justify-between gap-2"
                    >
                      <div>
                        <div className="font-medium text-slate-900">{c.name}</div>
                        <div className="text-[11px] text-slate-500">
                          {departments.find((d) => d.id === c.defaultDepartmentId)
                            ?.shortName || '-'}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          saveMasterData(
                            categories.filter((x) => x.id !== c.id),
                            departments,
                            regions
                          )
                        }
                        className="p-1.5 text-slate-400 hover:text-red-700 cursor-pointer"
                        aria-label="Hapus kategori"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Departments */}
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                <h2 className="text-sm font-bold text-slate-900">
                  Bidang / Seksi ({departments.length})
                </h2>
                <div className="space-y-2">
                  <input
                    type="text"
                    value={newDeptName}
                    onChange={(e) => setNewDeptName(e.target.value)}
                    placeholder="Nama lengkap bidang..."
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                  <input
                    type="text"
                    value={newDeptShort}
                    onChange={(e) => setNewDeptShort(e.target.value)}
                    placeholder="Singkatan bidang (mis. Konservasi)"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newDeptName.trim()) return;
                      const next = [
                        ...departments,
                        {
                          id: `dept-${Date.now()}`,
                          name: newDeptName.trim(),
                          shortName: newDeptShort.trim() || newDeptName.trim(),
                          headTitle: `Kepala ${newDeptName.trim()}`,
                          description: newDeptName.trim(),
                        },
                      ];
                      setNewDeptName('');
                      setNewDeptShort('');
                      saveMasterData(categories, next, regions);
                    }}
                    className="w-full py-2 rounded-lg bg-emerald-800 text-white text-xs font-medium cursor-pointer"
                  >
                    + Tambah Bidang
                  </button>
                </div>
                <div className="divide-y divide-slate-200 text-xs">
                  {departments.map((d) => (
                    <div
                      key={d.id}
                      className="py-2.5 flex items-center justify-between gap-2"
                    >
                      <div>
                        <div className="font-medium text-slate-900">{d.name}</div>
                        <div className="text-[11px] text-slate-500">
                          {d.shortName}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          saveMasterData(
                            categories,
                            departments.filter((x) => x.id !== d.id),
                            regions
                          )
                        }
                        className="p-1.5 text-slate-400 hover:text-red-700 cursor-pointer"
                        aria-label="Hapus bidang"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Regions */}
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                <h2 className="text-sm font-bold text-slate-900">
                  Wilayah Kecamatan & Kelurahan ({regions.length})
                </h2>
                <div className="space-y-2">
                  <input
                    type="text"
                    value={newKecName}
                    onChange={(e) => setNewKecName(e.target.value)}
                    placeholder="Nama Kecamatan (mis. Kec. Dramaga)"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                  <input
                    type="text"
                    value={newKelCsv}
                    onChange={(e) => setNewKelCsv(e.target.value)}
                    placeholder="Daftar kelurahan (pisahkan koma)"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newKecName.trim()) return;
                      const kelList = newKelCsv
                        .split(',')
                        .map((s) => s.trim())
                        .filter(Boolean);
                      const next = [
                        ...regions,
                        {
                          id: `reg-${Date.now()}`,
                          kecamatan: newKecName.trim(),
                          kelurahanList:
                            kelList.length > 0 ? kelList : ['Kelurahan Pusat'],
                          lat: -7.4478,
                          lng: 112.7183,
                        },
                      ];
                      setNewKecName('');
                      setNewKelCsv('');
                      saveMasterData(categories, departments, next);
                    }}
                    className="w-full py-2 rounded-lg bg-emerald-800 text-white text-xs font-medium cursor-pointer"
                  >
                    + Tambah Kecamatan
                  </button>
                </div>
                <div className="divide-y divide-slate-200 text-xs">
                  {regions.map((r) => (
                    <div
                      key={r.id}
                      className="py-2.5 flex items-center justify-between gap-2"
                    >
                      <div>
                        <div className="font-medium text-slate-900">
                          {r.kecamatan}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {r.kelurahanList.join(', ')}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          saveMasterData(
                            categories,
                            departments,
                            regions.filter((x) => x.id !== r.id)
                          )
                        }
                        className="p-1.5 text-slate-400 hover:text-red-700 cursor-pointer"
                        aria-label="Hapus kecamatan"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: PUBLIC SITE CONTENT */}
          {tab === 'content' && siteContent && (
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-slate-900">
                  Kelola Konten Halaman Publik (Profil, Kontak, FAQ)
                </h2>
                <button
                  type="button"
                  onClick={() =>
                    saveSettings('Konten halaman publik berhasil diperbarui.')
                  }
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-medium cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  Simpan Perubahan Konten
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Nama Instansi
                  </label>
                  <input
                    type="text"
                    value={siteContent.agencyName}
                    onChange={(e) =>
                      setSiteContent({
                        ...siteContent,
                        agencyName: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Wilayah Pemerintah Daerah
                  </label>
                  <input
                    type="text"
                    value={siteContent.cityRegion}
                    onChange={(e) =>
                      setSiteContent({
                        ...siteContent,
                        cityRegion: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block font-medium text-slate-700 mb-1">
                    Profil Dinas
                  </label>
                  <textarea
                    rows={2}
                    value={siteContent.profileText}
                    onChange={(e) =>
                      setSiteContent({
                        ...siteContent,
                        profileText: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Telepon Kantor
                  </label>
                  <input
                    type="text"
                    value={siteContent.contactPhone}
                    onChange={(e) =>
                      setSiteContent({
                        ...siteContent,
                        contactPhone: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Email Resmi
                  </label>
                  <input
                    type="text"
                    value={siteContent.contactEmail}
                    onChange={(e) =>
                      setSiteContent({
                        ...siteContent,
                        contactEmail: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Alamat Kantor
                  </label>
                  <input
                    type="text"
                    value={siteContent.officeAddress}
                    onChange={(e) =>
                      setSiteContent({
                        ...siteContent,
                        officeAddress: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              {/* FAQ Editor */}
              <div className="pt-4 border-t border-slate-200 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-900">
                    Daftar Pertanyaan FAQ
                  </h3>
                  <button
                    type="button"
                    onClick={() =>
                      setSiteContent({
                        ...siteContent,
                        faqs: [
                          ...siteContent.faqs,
                          {
                            id: `faq-${Date.now()}`,
                            question: 'Pertanyaan baru...',
                            answer: 'Jawaban...',
                          },
                        ],
                      })
                    }
                    className="text-xs font-semibold text-emerald-800 hover:underline cursor-pointer"
                  >
                    + Tambah Item FAQ
                  </button>
                </div>
                <div className="space-y-3">
                  {siteContent.faqs.map((f, idx) => (
                    <div
                      key={f.id}
                      className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 space-y-2 text-xs"
                    >
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={f.question}
                          onChange={(e) => {
                            const next = [...siteContent.faqs];
                            next[idx] = { ...f, question: e.target.value };
                            setSiteContent({ ...siteContent, faqs: next });
                          }}
                          className="flex-1 px-2.5 py-1.5 border border-slate-300 rounded bg-white font-medium"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setSiteContent({
                              ...siteContent,
                              faqs: siteContent.faqs.filter(
                                (item) => item.id !== f.id
                              ),
                            })
                          }
                          className="p-1.5 text-slate-400 hover:text-red-700 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                      <textarea
                        rows={2}
                        value={f.answer}
                        onChange={(e) => {
                          const next = [...siteContent.faqs];
                          next[idx] = { ...f, answer: e.target.value };
                          setSiteContent({ ...siteContent, faqs: next });
                        }}
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white"
                      />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB 5: AUDIT LOGS & BACKUP/RESTORE */}
          {tab === 'audit' && (
            <div className="space-y-6">
              <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    Backup & Pemulihan Database Sistem
                  </h2>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Unduh cadangan penuh seluruh data laporan, pengguna, dan konfigurasi atau pulihkan dari file JSON.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleDownloadBackup}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-medium cursor-pointer whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Unduh Backup JSON
                  </button>
                  <label className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-800 cursor-pointer whitespace-nowrap">
                    <Upload className="w-3.5 h-3.5" />
                    Pulihkan dari JSON
                    <input
                      type="file"
                      accept="application/json,.json"
                      onChange={handleRestoreBackup}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <h2 className="text-sm font-bold text-slate-900">
                    Log Aktivitas Sistem ({filteredLogs.length})
                  </h2>
                  <input
                    type="text"
                    value={auditQuery}
                    onChange={(e) => setAuditQuery(e.target.value)}
                    placeholder="Cari aktor, aksi, atau tiket..."
                    className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg w-full sm:w-64"
                  />
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500">
                        <th className="py-2.5 pr-3 font-semibold">Waktu</th>
                        <th className="py-2.5 px-3 font-semibold">Aktor</th>
                        <th className="py-2.5 px-3 font-semibold">Aksi</th>
                        <th className="py-2.5 px-3 font-semibold">Target</th>
                        <th className="py-2.5 pl-3 font-semibold">Keterangan</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {filteredLogs.slice(0, 50).map((log) => (
                        <tr key={log.id}>
                          <td className="py-2.5 pr-3 font-mono text-slate-500 tabular-nums whitespace-nowrap">
                            {formatDateTime(log.timestamp)}
                          </td>
                          <td className="py-2.5 px-3">
                            <span className="font-medium text-slate-900">
                              {log.actorName}
                            </span>{' '}
                            <span className="text-slate-500">
                              ({getRoleLabel(log.actorRole as UserRole)})
                            </span>
                          </td>
                          <td className="py-2.5 px-3 font-mono text-emerald-800">
                            {log.action}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-slate-800">
                            {log.target}
                          </td>
                          <td className="py-2.5 pl-3 text-slate-600">
                            {log.detail}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
