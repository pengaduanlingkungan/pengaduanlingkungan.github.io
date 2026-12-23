import { useState } from 'react';
import {
  CheckCircle2,
  CornerUpLeft,
  RotateCcw,
  Users,
} from 'lucide-react';
import { api } from '../lib/api.ts';
import {
  formatDateShort,
  formatDateTime,
  getPriorityLabel,
  getPriorityTextClass,
  getReportDispatchedAt,
  getStatusTextClass,
} from '../lib/format.ts';
import type { Department, Report, User } from '../types.ts';

interface KabidDashboardProps {
  token: string;
  currentUser: User;
  reports: Report[];
  officers: User[];
  departments: Department[];
  onUpdatedReport: (updated: Report) => void;
}

export default function KabidDashboard({
  token,
  currentUser,
  reports,
  officers,
  departments,
  onUpdatedReport,
}: KabidDashboardProps) {
  const [selectedId, setSelectedId] = useState<string | null>(
    reports[0]?.id || null
  );
  const [statusTab, setStatusTab] = useState<
    'all' | 'need_assign' | 'in_field' | 'need_approval' | 'done'
  >('all');
  const [selectedOfficerIds, setSelectedOfficerIds] = useState<string[]>([]);
  const [assignNote, setAssignNote] = useState('');
  const [reviewNote, setReviewNote] = useState('');
  const [reassignDeptId, setReassignDeptId] = useState('');
  const [reassignNote, setReassignNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const myDept = departments.find((d) => d.id === currentUser.departmentId);
  const deptOfficers = officers.filter(
    (o) => !currentUser.departmentId || o.departmentId === currentUser.departmentId
  );
  const selectableOfficers = deptOfficers.length > 0 ? deptOfficers : officers;

  const filtered = reports.filter((r) => {
    if (statusTab === 'need_assign')
      return r.status === 'Didisposisikan' && r.assignedOfficerIds.length === 0;
    if (statusTab === 'in_field')
      return ['Dalam Perjalanan', 'Sedang Ditangani', 'Kendala'].includes(
        r.status
      );
    if (statusTab === 'need_approval') return r.status === 'Menunggu Persetujuan';
    if (statusTab === 'done') return r.status === 'Selesai';
    return true;
  });

  const selectedReport =
    reports.find((r) => r.id === selectedId) || filtered[0] || null;

  const handleSelect = (r: Report) => {
    setSelectedId(r.id);
    setSelectedOfficerIds(r.assignedOfficerIds);
    setAssignNote('');
    setReviewNote('');
    setReassignDeptId('');
    setReassignNote('');
    setFeedback(null);
  };

  const toggleOfficer = (id: string) => {
    setSelectedOfficerIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const runKabidAction = async (
    payload: Record<string, unknown>,
    successMsg: string
  ) => {
    if (!selectedReport) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await api.kabidAction(selectedReport.id, payload, token);
      onUpdatedReport(res.report);
      setFeedback(successMsg);
    } catch (err: any) {
      setFeedback(err.message || 'Gagal memperbarui laporan.');
    } finally {
      setBusy(false);
    }
  };

  const totalDone = reports.filter((r) => r.status === 'Selesai').length;
  const needApprovalCount = reports.filter(
    (r) => r.status === 'Menunggu Persetujuan'
  ).length;
  const needAssignCount = reports.filter(
    (r) => r.status === 'Didisposisikan' && r.assignedOfficerIds.length === 0
  ).length;
  const emergencyCount = reports.filter(
    (r) =>
      r.priority === 'Darurat' &&
      r.status !== 'Selesai' &&
      r.status !== 'Ditolak' &&
      r.status !== 'Duplikat'
  ).length;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      <div>
        <span className="text-xs font-semibold text-emerald-800">
          {myDept?.name || 'Kepala Bidang'}
        </span>
        <h1 className="text-2xl font-bold text-slate-900 mt-0.5">
          Dashboard Penanganan Bidang & Penugasan Petugas
        </h1>
        <p className="text-sm text-slate-600 mt-0.5">
          Kelola disposisi masuk, tugaskan petugas lapangan, dan verifikasi hasil tindak lanjut.
        </p>
      </div>

      {/* Division KPI & Performance Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <span className="text-xs text-slate-500">Perlu Penugasan Petugas</span>
          <p className="text-2xl font-bold text-amber-700 tabular-nums mt-1">
            {needAssignCount}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <span className="text-xs text-slate-500">Menunggu Persetujuan</span>
          <p className="text-2xl font-bold text-teal-700 tabular-nums mt-1">
            {needApprovalCount}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <span className="text-xs text-slate-500">Selesai Bidang Ini</span>
          <p className="text-2xl font-bold text-emerald-700 tabular-nums mt-1">
            {totalDone} / {reports.length}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <span className="text-xs text-slate-500">Laporan Darurat Aktif</span>
          <p className="text-2xl font-bold text-red-700 tabular-nums mt-1">
            {emergencyCount}
          </p>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex flex-wrap gap-1 p-1 bg-slate-100 rounded-xl w-fit">
        {[
          { id: 'all', label: `Semua (${reports.length})` },
          { id: 'need_assign', label: `Belum Ditugaskan (${needAssignCount})` },
          { id: 'in_field', label: 'Sedang di Lapangan' },
          {
            id: 'need_approval',
            label: `Perlu Persetujuan (${needApprovalCount})`,
          },
          { id: 'done', label: `Selesai (${totalDone})` },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setStatusTab(t.id as any)}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg cursor-pointer whitespace-nowrap ${
              statusTab === t.id
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left List */}
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
          {filtered.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              Tidak ada disposisi laporan pada kategori ini.
            </div>
          ) : (
            filtered.map((r) => {
              const active = selectedReport?.id === r.id;
              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => handleSelect(r)}
                  className={`w-full text-left p-4 transition-colors cursor-pointer ${
                    active ? 'bg-emerald-50/70' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-mono font-bold text-slate-900">
                      {r.ticketNumber}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded border text-[11px] font-medium ${getStatusTextClass(
                        r.status
                      )}`}
                    >
                      {r.status}
                    </span>
                  </div>
                  <h3 className="text-sm font-semibold text-slate-900 mt-1.5">
                    {r.categoryName}
                  </h3>
                  <p className="text-xs text-slate-600 mt-0.5 line-clamp-2">
                    {r.description}
                  </p>
                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 mt-2">
                    <span className={getPriorityTextClass(r.priority)}>
                      {getPriorityLabel(r.priority)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{r.kecamatan.replace('Kecamatan ', '')}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      Petugas:{' '}
                      {r.assignedOfficerNames.length > 0
                        ? r.assignedOfficerNames.join(', ')
                        : 'Belum ditugaskan'}
                    </span>
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Right Detail & Actions */}
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5 space-y-5">
          {!selectedReport ? (
            <p className="text-sm text-slate-500 text-center py-8">
              Pilih disposisi laporan untuk mengelola penugasan.
            </p>
          ) : (
            <>
              <div className="border-b border-slate-200 pb-4">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-sm font-bold text-slate-900">
                    {selectedReport.ticketNumber}
                  </span>
                  <div className="text-xs text-slate-500 tabular-nums text-right">
                    <span>Masuk {formatDateShort(selectedReport.createdAt)}</span>
                    {getReportDispatchedAt(selectedReport) && (
                      <span className="block text-[11px] text-indigo-700 mt-0.5">
                        Disposisi {formatDateTime(getReportDispatchedAt(selectedReport))}
                      </span>
                    )}
                  </div>
                </div>
                <h2 className="text-lg font-bold text-slate-900 mt-1">
                  {selectedReport.categoryName}
                </h2>
                <p className="text-xs text-slate-600 mt-1">
                  {selectedReport.kecamatan}, {selectedReport.kelurahan} —{' '}
                  {selectedReport.addressDetail}
                </p>
                <p className="text-xs text-slate-700 mt-2 leading-relaxed">
                  {selectedReport.description}
                </p>
              </div>

              {feedback && (
                <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
                  {feedback}
                </div>
              )}

              {/* Before / After Evidence Comparison */}
              {selectedReport.evidences.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-xs font-bold text-slate-800">
                    Bukti Foto Awal / Sebelum / Sesudah Penanganan
                  </h3>
                  <div className="grid grid-cols-2 gap-3">
                    {selectedReport.evidences.map((ev) => (
                      <div
                        key={ev.id}
                        className="border border-slate-200 rounded-lg overflow-hidden bg-slate-50"
                      >
                        {ev.type === 'video' ? (
                          <video
                            src={ev.url}
                            controls
                            className="w-full h-28 object-cover"
                          />
                        ) : (
                          <img
                            src={ev.url}
                            alt={ev.name}
                            referrerPolicy="no-referrer"
                            className="w-full h-28 object-cover"
                          />
                        )}
                        <div className="px-2 py-1 text-[11px] font-medium text-slate-700">
                          {ev.stage === 'after'
                            ? 'Foto Sesudah Penanganan'
                            : ev.stage === 'before'
                            ? 'Foto Sebelum Penanganan'
                            : 'Foto Laporan Awal'}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Field notes & obstacles if any */}
              {(selectedReport.fieldNotes || selectedReport.fieldObstacle) && (
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1.5">
                  {selectedReport.fieldNotes && (
                    <p>
                      <span className="font-semibold text-slate-900">
                        Catatan Petugas:
                      </span>{' '}
                      {selectedReport.fieldNotes}
                    </p>
                  )}
                  {selectedReport.fieldObstacle && (
                    <p className="text-red-700">
                      <span className="font-semibold">Kendala Lapangan:</span>{' '}
                      {selectedReport.fieldObstacle}
                    </p>
                  )}
                </div>
              )}

              {/* Approval Controls when Menunggu Persetujuan */}
              {selectedReport.status === 'Menunggu Persetujuan' && (
                <div className="p-4 rounded-xl bg-teal-50 border border-teal-200 space-y-3">
                  <h3 className="text-xs font-bold text-teal-900">
                    Pemeriksaan Hasil Tindak Lanjut Petugas
                  </h3>
                  <input
                    type="text"
                    value={reviewNote}
                    onChange={(e) => setReviewNote(e.target.value)}
                    placeholder="Catatan persetujuan atau revisi untuk petugas..."
                    className="w-full px-3 py-2 text-xs border border-teal-300 rounded-lg bg-white"
                  />
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        runKabidAction(
                          { actionType: 'approve', note: reviewNote },
                          'Hasil tindak lanjut disetujui. Laporan dinyatakan Selesai.'
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-medium cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Setujui & Selesaikan Laporan
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        runKabidAction(
                          { actionType: 'rework', note: reviewNote },
                          'Laporan dikembalikan ke petugas untuk perbaikan ulang.'
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-amber-400 bg-white hover:bg-amber-50 text-amber-800 text-xs font-medium cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Minta Perbaikan Ulang
                    </button>
                  </div>
                </div>
              )}

              {/* Assign Officers */}
              <div className="space-y-3 pt-2 border-t border-slate-200">
                <h3 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-emerald-700" />
                  Tugaskan Petugas Lapangan
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {selectableOfficers.map((off) => {
                    const checked = selectedOfficerIds.includes(off.id);
                    return (
                      <label
                        key={off.id}
                        className={`flex items-center gap-2.5 p-2.5 rounded-lg border text-xs cursor-pointer ${
                          checked
                            ? 'bg-emerald-50 border-emerald-700 text-emerald-950 font-medium'
                            : 'bg-white border-slate-200 text-slate-700'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleOfficer(off.id)}
                          className="accent-emerald-700"
                        />
                        <span className="truncate">{off.name}</span>
                      </label>
                    );
                  })}
                </div>

                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">
                    Instruksi untuk Petugas
                  </label>
                  <input
                    type="text"
                    value={assignNote}
                    onChange={(e) => setAssignNote(e.target.value)}
                    placeholder="Mis. Bawa armada truk / alat uji"
                    className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                </div>

                <button
                  type="button"
                  disabled={busy || selectedOfficerIds.length === 0}
                  onClick={() =>
                    runKabidAction(
                      {
                        actionType: 'assign',
                        officerIds: selectedOfficerIds,
                        note: assignNote,
                      },
                      'Petugas lapangan berhasil ditugaskan.'
                    )
                  }
                  className="px-4 py-2 rounded-lg bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-medium cursor-pointer disabled:opacity-50"
                >
                  Simpan Penugasan Petugas
                </button>
              </div>

              {/* Return or Reassign Department */}
              <div className="space-y-2 pt-3 border-t border-slate-200">
                <h3 className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <CornerUpLeft className="w-3.5 h-3.5 text-slate-600" />
                  Kembalikan / Disposisi Ulang (Bila Salah Bidang)
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <select
                    value={reassignDeptId}
                    onChange={(e) => setReassignDeptId(e.target.value)}
                    className="px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="">Kembalikan ke Admin Operator</option>
                    {departments
                      .filter((d) => d.id !== currentUser.departmentId)
                      .map((d) => (
                        <option key={d.id} value={d.id}>
                          Alihkan ke {d.shortName}
                        </option>
                      ))}
                  </select>
                  <input
                    type="text"
                    value={reassignNote}
                    onChange={(e) => setReassignNote(e.target.value)}
                    placeholder="Alasan pengalihan bidang..."
                    className="px-2.5 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    runKabidAction(
                      {
                        actionType: 'reassign_department',
                        targetDepartmentId: reassignDeptId || undefined,
                        note: reassignNote,
                      },
                      reassignDeptId
                        ? 'Laporan berhasil didisposisikan ulang ke bidang lain.'
                        : 'Laporan dikembalikan ke Admin Operator.'
                    )
                  }
                  className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-800 cursor-pointer"
                >
                  {reassignDeptId ? 'Disposisi Ulang ke Bidang' : 'Kembalikan ke Operator'}
                </button>
              </div>

              <div className="text-[11px] text-slate-500 pt-2 border-t border-slate-200 flex items-center justify-between">
                <span>Batas Waktu Penanganan:</span>
                <span className="font-medium text-slate-700">
                  Tanpa Batas Waktu
                </span>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
