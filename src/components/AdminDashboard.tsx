import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CopyCheck,
  Download,
  FileSpreadsheet,
  Lock,
  Map as MapIcon,
  Search,
  Send,
  XCircle,
} from 'lucide-react';
import LeafletMap from './LeafletMap.tsx';
import { api } from '../lib/api.ts';
import { exportReportsToExcel, exportReportsToPDF } from '../lib/exportUtils.ts';
import {
  formatDateShort,
  formatDateTime,
  getPriorityLabel,
  getPriorityTextClass,
  getReportDispatchedAt,
  getStatusTextClass,
} from '../lib/format.ts';
import type {
  Category,
  Department,
  PriorityLevel,
  Region,
  Report,
} from '../types.ts';

interface AdminDashboardProps {
  token: string;
  reports: Report[];
  categories: Category[];
  departments: Department[];
  regions: Region[];
  onUpdatedReport: (updated: Report) => void;
}

export default function AdminDashboard({
  token,
  reports,
  categories,
  departments,
  regions,
  onUpdatedReport,
}: AdminDashboardProps) {
  const [viewMode, setViewMode] = useState<'table' | 'map'>('table');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [regionFilter, setRegionFilter] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const [pageSize, setPageSize] = useState<10 | 20>(10);
  const [currentPage, setCurrentPage] = useState(1);

  const [selectedId, setSelectedId] = useState<string | null>(
    reports[0]?.id || null
  );
  const [priorityDraft, setPriorityDraft] = useState<PriorityLevel>('Normal');
  const [deptDraft, setDeptDraft] = useState<string>(departments[0]?.id || '');
  const [rejectReason, setRejectReason] = useState('');
  const [duplicateTicket, setDuplicateTicket] = useState('');
  const [actionBusy, setActionBusy] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<{
    title: string;
    description: string;
    warning: string;
    tone: 'emerald' | 'amber' | 'red';
    confirmLabel: string;
    payload: Record<string, unknown>;
    okText: string;
  } | null>(null);

  const filteredReports = useMemo(() => {
    return reports.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (categoryFilter !== 'all' && r.categoryId !== categoryFilter)
        return false;
      if (regionFilter !== 'all' && r.regionId !== regionFilter) return false;
      if (dateFrom && r.createdAt.slice(0, 10) < dateFrom) return false;
      if (dateTo && r.createdAt.slice(0, 10) > dateTo) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        const hay = `${r.ticketNumber} ${r.reporterName} ${r.categoryName} ${r.kecamatan} ${r.addressDetail} ${r.description}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [reports, statusFilter, categoryFilter, regionFilter, dateFrom, dateTo, search]);

  useEffect(() => {
    setCurrentPage(1);
  }, [statusFilter, categoryFilter, regionFilter, dateFrom, dateTo, search, pageSize]);

  const totalPages = Math.max(1, Math.ceil(filteredReports.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const startIdx = (safePage - 1) * pageSize;
  const paginatedReports = useMemo(
    () => filteredReports.slice(startIdx, startIdx + pageSize),
    [filteredReports, startIdx, pageSize]
  );

  const selectedReport =
    reports.find((r) => r.id === selectedId) ||
    paginatedReports[0] ||
    filteredReports[0] ||
    null;

  useEffect(() => {
    if (!selectedReport) return;
    setPriorityDraft(selectedReport.priority);
    const matchedCat = categories.find((c) => c.id === selectedReport.categoryId);
    setDeptDraft(
      selectedReport.departmentId ||
        matchedCat?.defaultDepartmentId ||
        departments[0]?.id ||
        ''
    );
  }, [selectedReport?.id, categories, departments]);

  const handleSelectRow = (r: Report) => {
    setSelectedId(r.id);
    setPriorityDraft(r.priority);
    const matchedCat = categories.find((c) => c.id === r.categoryId);
    setDeptDraft(
      r.departmentId || matchedCat?.defaultDepartmentId || departments[0]?.id || ''
    );
    setRejectReason('');
    setDuplicateTicket('');
    setFeedback(null);
    setPendingConfirm(null);
  };

  const runAction = async (payload: Record<string, unknown>, okText: string) => {
    if (!selectedReport) return;
    setActionBusy(true);
    setFeedback(null);
    try {
      const res = await api.adminAction(selectedReport.id, payload, token);
      onUpdatedReport(res.report);
      setFeedback({ type: 'ok', text: okText });
      setPendingConfirm(null);
      if (payload.actionType === 'reject') setRejectReason('');
      if (payload.actionType === 'duplicate') setDuplicateTicket('');
    } catch (err: any) {
      setFeedback({ type: 'err', text: err.message || 'Gagal memproses aksi.' });
      setPendingConfirm(null);
    } finally {
      setActionBusy(false);
    }
  };

  const canVerify = selectedReport?.status === 'Menunggu Verifikasi';
  const canPreDispatchRejectOrDup =
    selectedReport?.status === 'Menunggu Verifikasi' ||
    selectedReport?.status === 'Terverifikasi';
  const canDispatch =
    canPreDispatchRejectOrDup || selectedReport?.status === 'Didisposisikan';
  const isRedispatch = selectedReport?.status === 'Didisposisikan';

  const pendingCount = reports.filter(
    (r) => r.status === 'Menunggu Verifikasi'
  ).length;
  const urgentCount = reports.filter(
    (r) =>
      r.priority === 'Darurat' &&
      r.status !== 'Selesai' &&
      r.status !== 'Ditolak' &&
      r.status !== 'Duplikat'
  ).length;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Header & Exports */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Meja Operator & Verifikasi Pengaduan
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Saring laporan masuk, validasi kelengkapan, tetapkan prioritas, dan disposisikan ke bidang terkait.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex p-1 bg-slate-100 rounded-lg mr-1">
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
                viewMode === 'table'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600'
              }`}
            >
              Daftar Tabel
            </button>
            <button
              type="button"
              onClick={() => setViewMode('map')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
                viewMode === 'map'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600'
              }`}
            >
              <MapIcon className="w-3.5 h-3.5" />
              Peta Sebaran
            </button>
          </div>
          <button
            type="button"
            onClick={() =>
              exportReportsToExcel(filteredReports, 'rekap-operator-dlhk')
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-800 cursor-pointer whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
            Ekspor Excel
          </button>
          <button
            type="button"
            onClick={() =>
              exportReportsToPDF(
                filteredReports,
                'Rekap Laporan Masuk Operator DLHK'
              )
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Ekspor PDF
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <span className="text-xs text-slate-500">Total Laporan Masuk</span>
          <p className="text-2xl font-bold text-slate-900 tabular-nums mt-1">
            {reports.length}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <span className="text-xs text-slate-500">Menunggu Verifikasi</span>
          <p className="text-2xl font-bold text-amber-700 tabular-nums mt-1">
            {pendingCount}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <span className="text-xs text-slate-500">Laporan Darurat Aktif</span>
          <p className="text-2xl font-bold text-red-700 tabular-nums mt-1">
            {urgentCount}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <span className="text-xs text-slate-500">Hasil Filter Saat Ini</span>
          <p className="text-2xl font-bold text-emerald-800 tabular-nums mt-1">
            {filteredReports.length}
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
        <div className="lg:col-span-2 relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari tiket, nama, jalan..."
            className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-700"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white"
        >
          <option value="all">Semua Status</option>
          {[
            'Menunggu Verifikasi',
            'Terverifikasi',
            'Didisposisikan',
            'Dalam Perjalanan',
            'Sedang Ditangani',
            'Kendala',
            'Menunggu Persetujuan',
            'Selesai',
            'Ditolak',
            'Duplikat',
          ].map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white"
        >
          <option value="all">Semua Kategori</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <select
          value={regionFilter}
          onChange={(e) => setRegionFilter(e.target.value)}
          className="px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white"
        >
          <option value="all">Semua Kecamatan</option>
          {regions.map((reg) => (
            <option key={reg.id} value={reg.id}>
              {reg.kecamatan}
            </option>
          ))}
        </select>
        <div className="flex gap-1.5">
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            title="Dari tanggal"
            className="w-1/2 px-2 py-2 text-[11px] border border-slate-300 rounded-lg"
          />
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            title="Sampai tanggal"
            className="w-1/2 px-2 py-2 text-[11px] border border-slate-300 rounded-lg"
          />
        </div>
      </div>

      {viewMode === 'map' && (
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <LeafletMap
            mode="distribution"
            reports={filteredReports}
            onSelectReport={(r) => {
              handleSelectRow(r);
              setViewMode('table');
            }}
            heightClass="h-[460px]"
          />
        </div>
      )}

      {/* Split Workspace: Table + Verification/Disposition Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Table */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                  <th className="py-3 px-4">Tiket & Tanggal</th>
                  <th className="py-3 px-4">Kategori & Wilayah</th>
                  <th className="py-3 px-4">Prioritas</th>
                  <th className="py-3 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {paginatedReports.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-10 text-center text-slate-500">
                      Tidak ada laporan yang cocok dengan filter saat ini.
                    </td>
                  </tr>
                ) : (
                  paginatedReports.map((r) => {
                    const active = selectedReport?.id === r.id;
                    const dispatchedAt = getReportDispatchedAt(r);
                    return (
                      <tr
                        key={r.id}
                        onClick={() => handleSelectRow(r)}
                        className={`cursor-pointer transition-colors ${
                          active ? 'bg-emerald-50/70' : 'hover:bg-slate-50'
                        }`}
                      >
                        <td className="py-3 px-4 align-top">
                          <div className="font-mono font-semibold text-slate-900">
                            {r.ticketNumber}
                          </div>
                          <div className="text-[11px] text-slate-500 tabular-nums mt-0.5">
                            Masuk: {formatDateShort(r.createdAt)}
                          </div>
                          {dispatchedAt && (
                            <div className="text-[11px] text-indigo-700 tabular-nums mt-0.5">
                              Disposisi: {formatDateShort(dispatchedAt)}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 align-top">
                          <div className="font-medium text-slate-900">
                            {r.categoryName}
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            {r.kecamatan.replace('Kecamatan ', '')} ·{' '}
                            {r.kelurahan}
                          </div>
                        </td>
                        <td className="py-3 px-4 align-top">
                          {r.priority === 'Darurat' && (
                            <span className="inline-block px-2 py-0.5 rounded bg-red-50 border border-red-200 text-red-700 text-[11px] font-semibold mb-1">
                              Darurat
                            </span>
                          )}
                          <div className="text-[11px] text-slate-600 font-medium">
                            Tanpa Batas Waktu
                          </div>
                        </td>
                        <td className="py-3 px-4 align-top">
                          <span
                            className={`inline-block px-2 py-1 rounded border text-[11px] font-medium whitespace-nowrap ${getStatusTextClass(
                              r.status
                            )}`}
                          >
                            {r.status}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination Controls */}
          <div className="px-4 py-3 border-t border-slate-200 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-600">
            <div className="flex flex-wrap items-center gap-3">
              <span className="tabular-nums">
                {filteredReports.length === 0
                  ? '0 laporan'
                  : `Menampilkan ${startIdx + 1}–${Math.min(
                      startIdx + pageSize,
                      filteredReports.length
                    )} dari ${filteredReports.length} laporan`}
              </span>
              <div className="flex items-center gap-1.5">
                <label htmlFor="operator-page-size" className="text-slate-500">
                  Per halaman:
                </label>
                <select
                  id="operator-page-size"
                  value={pageSize}
                  onChange={(e) => setPageSize(Number(e.target.value) as 10 | 20)}
                  className="px-2 py-1 text-xs border border-slate-300 rounded-md bg-white text-slate-800"
                >
                  <option value={10}>10</option>
                  <option value={20}>20</option>
                </select>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-medium text-slate-700 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                Sebelumnya
              </button>
              <span className="px-2.5 py-1 text-xs font-medium text-slate-700 tabular-nums whitespace-nowrap">
                Hal {safePage} / {totalPages}
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-medium text-slate-700 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap"
              >
                Next Page
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Right: Detail & Operator Actions */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-5">
          {!selectedReport ? (
            <p className="text-sm text-slate-500 py-8 text-center">
              Pilih salah satu laporan di tabel untuk memverifikasi atau mendisposisikan.
            </p>
          ) : (
            <>
              <div className="border-b border-slate-200 pb-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-sm font-bold text-slate-900">
                    {selectedReport.ticketNumber}
                  </span>
                  <span
                    className={`px-2.5 py-1 rounded border text-xs font-medium ${getStatusTextClass(
                      selectedReport.status
                    )}`}
                  >
                    {selectedReport.status}
                  </span>
                </div>
                <h2 className="text-base font-bold text-slate-900 mt-2">
                  {selectedReport.categoryName}
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  Pelapor: {selectedReport.reporterName} ·{' '}
                  {selectedReport.reporterContact}
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  Lokasi: {selectedReport.kecamatan}, {selectedReport.kelurahan}{' '}
                  — {selectedReport.addressDetail}
                </p>
                <div className="mt-2 pt-2 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px] text-slate-600 tabular-nums">
                  <div>
                    Tanggal Masuk:{' '}
                    <span className="font-medium text-slate-800">
                      {formatDateTime(selectedReport.createdAt)}
                    </span>
                  </div>
                  <div>
                    Tanggal Disposisi:{' '}
                    <span className="font-medium text-slate-800">
                      {getReportDispatchedAt(selectedReport)
                        ? formatDateTime(getReportDispatchedAt(selectedReport))
                        : 'Belum didisposisikan'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="text-xs text-slate-700 leading-relaxed">
                {selectedReport.description}
              </div>

              {selectedReport.evidences.length > 0 && (
                <div className="grid grid-cols-2 gap-2">
                  {selectedReport.evidences.map((ev) => (
                    <div
                      key={ev.id}
                      className="rounded-lg overflow-hidden border border-slate-200"
                    >
                      {ev.type === 'video' ? (
                        <video
                          src={ev.url}
                          controls
                          className="w-full h-24 object-cover"
                        />
                      ) : (
                        <img
                          src={ev.url}
                          alt={ev.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-24 object-cover"
                        />
                      )}
                    </div>
                  ))}
                </div>
              )}

              <LeafletMap
                mode="navigate"
                focusReport={selectedReport}
                heightClass="h-44"
              />

              {feedback && (
                <div
                  className={`p-3 rounded-lg border text-xs ${
                    feedback.type === 'ok'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-red-50 border-red-200 text-red-700'
                  }`}
                >
                  {feedback.text}
                </div>
              )}

              {/* Operator Status Lock Notice or Action Panels */}
              {!canDispatch ? (
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex items-start gap-2.5 text-xs text-slate-700">
                  <Lock className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold text-slate-900">
                      Status Laporan Terkunci ({selectedReport.status})
                    </p>
                    <p className="text-slate-600 mt-0.5 leading-relaxed">
                      Laporan ini sudah ditindaklanjuti atau berada pada status akhir, sehingga tidak dapat diubah, diverifikasi, ditolak, maupun didisposisikan lagi oleh Operator.
                    </p>
                  </div>
                </div>
              ) : (
                <>
                  {/* Priority & Dispatch */}
                  <div className="space-y-3 pt-2 border-t border-slate-200">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-xs font-bold text-slate-900">
                        {isRedispatch
                          ? 'Disposisi Ulang ke Bidang Terkait'
                          : 'Verifikasi, Prioritas & Disposisi Bidang'}
                      </h3>
                      {isRedispatch && (
                        <span className="text-[11px] font-medium text-amber-800">
                          Hanya bisa disposisi ulang
                        </span>
                      )}
                    </div>

                    {selectedReport.status === 'Terverifikasi' && (
                      <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-[11px] text-emerald-900">
                        Laporan sudah berstatus Terverifikasi. Silakan lanjutkan disposisi ke bidang terkait.
                      </div>
                    )}

                    {isRedispatch && (
                      <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-900">
                        Didisposisikan ke{' '}
                        <strong>{selectedReport.departmentName || '-'}</strong>
                        {getReportDispatchedAt(selectedReport)
                          ? ` pada ${formatDateTime(getReportDispatchedAt(selectedReport))}`
                          : ''}
                        . Status tidak bisa dikembalikan ke verifikasi awal, ditolak, atau digabung—Anda hanya dapat melakukan disposisi ulang jika salah bidang.
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-end">
                      <div>
                        <label className="block text-[11px] text-slate-500 mb-1">
                          Status Darurat (Tanpa Batas Waktu)
                        </label>
                        <label
                          className={`flex items-center justify-between gap-2 px-3 py-2 rounded-lg border text-xs cursor-pointer transition-colors ${
                            priorityDraft === 'Darurat'
                              ? 'bg-red-50 border-red-300 text-red-800 font-semibold'
                              : 'bg-slate-50 border-slate-300 text-slate-700'
                          }`}
                        >
                          <span className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={priorityDraft === 'Darurat'}
                              onChange={(e) =>
                                setPriorityDraft(
                                  e.target.checked ? 'Darurat' : 'Normal'
                                )
                              }
                              className="accent-red-700"
                            />
                            Darurat
                          </span>
                          <span className="text-[10px] font-normal text-slate-500 whitespace-nowrap">
                            Tanpa Batas Waktu
                          </span>
                        </label>
                      </div>
                      <div>
                        <label className="block text-[11px] text-slate-500 mb-1">
                          Bidang Tujuan
                        </label>
                        <select
                          value={deptDraft}
                          onChange={(e) => setDeptDraft(e.target.value)}
                          className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                        >
                          {departments.map((d) => (
                            <option key={d.id} value={d.id}>
                              {d.shortName}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {canVerify && (
                        <button
                          type="button"
                          disabled={actionBusy}
                          onClick={() =>
                            setPendingConfirm({
                              title: 'Konfirmasi Verifikasi Awal',
                              description: `Apakah Anda yakin ingin memverifikasi kelengkapan laporan ${
                                selectedReport.ticketNumber
                              } (${getPriorityLabel(priorityDraft)})?`,
                              warning:
                                'Setelah diverifikasi, laporan tidak dapat dikembalikan ke status Menunggu Verifikasi.',
                              tone: 'emerald',
                              confirmLabel: 'Ya, Verifikasi Laporan',
                              payload: {
                                actionType: 'verify',
                                priority: priorityDraft,
                              },
                              okText: 'Kelengkapan laporan berhasil diverifikasi.',
                            })
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-800 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
                          Verifikasi Awal
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={actionBusy}
                        onClick={() => {
                          const targetDeptName =
                            departments.find((d) => d.id === deptDraft)?.name ||
                            'bidang tujuan';
                          const prioText =
                            priorityDraft === 'Darurat'
                              ? 'Darurat · Tanpa Batas Waktu'
                              : 'Tanpa Batas Waktu';
                          setPendingConfirm({
                            title: isRedispatch
                              ? 'Konfirmasi Disposisi Ulang'
                              : 'Konfirmasi Disposisi ke Bidang',
                            description: isRedispatch
                              ? `Apakah Anda yakin ingin mendisposisikan ulang tiket ${selectedReport.ticketNumber} ke ${targetDeptName} (${prioText})?`
                              : `Apakah Anda yakin ingin mendisposisikan tiket ${selectedReport.ticketNumber} ke ${targetDeptName} (${prioText})?`,
                            warning:
                              'Setelah didisposisikan, laporan tidak dapat ditolak, digabung duplikat, atau dikembalikan ke Menunggu Verifikasi (hanya dapat didisposisikan ulang selama belum ditangani petugas).',
                            tone: isRedispatch ? 'amber' : 'emerald',
                            confirmLabel: isRedispatch
                              ? 'Ya, Disposisi Ulang'
                              : 'Ya, Disposisikan',
                            payload: {
                              actionType: 'dispatch',
                              priority: priorityDraft,
                              departmentId: deptDraft,
                            },
                            okText: isRedispatch
                              ? 'Laporan berhasil didisposisikan ulang ke bidang terkait.'
                              : 'Laporan berhasil didisposisikan ke bidang terkait.',
                          });
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-medium cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5" />
                        {isRedispatch
                          ? 'Disposisi Ulang ke Bidang'
                          : 'Disposisi ke Bidang'}
                      </button>
                    </div>
                  </div>

                  {/* Duplicate Merge & Reject (Only before dispatch) */}
                  {canPreDispatchRejectOrDup && (
                    <>
                      <div className="space-y-2 pt-3 border-t border-slate-200">
                        <label className="block text-xs font-semibold text-slate-800">
                          Tandai Duplikat & Gabungkan ke Tiket Induk
                        </label>
                        <div className="flex gap-2">
                          <select
                            value={duplicateTicket}
                            onChange={(e) => setDuplicateTicket(e.target.value)}
                            className="flex-1 px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                          >
                            <option value="">Pilih tiket induk...</option>
                            {reports
                              .filter(
                                (r) =>
                                  r.id !== selectedReport.id &&
                                  r.status !== 'Duplikat'
                              )
                              .map((r) => (
                                <option key={r.id} value={r.ticketNumber}>
                                  {r.ticketNumber} · {r.categoryName.slice(0, 28)}
                                </option>
                              ))}
                          </select>
                          <button
                            type="button"
                            disabled={actionBusy || !duplicateTicket}
                            onClick={() =>
                              setPendingConfirm({
                                title: 'Konfirmasi Gabung Duplikat',
                                description: `Apakah Anda yakin ingin menandai tiket ${selectedReport.ticketNumber} sebagai duplikat dan menggabungkannya ke tiket induk ${duplicateTicket}?`,
                                warning:
                                  'Peringatan: Status Duplikat bersifat permanen. Setelah digabung, laporan ini tidak dapat diubah atau didisposisikan lagi.',
                                tone: 'amber',
                                confirmLabel: 'Ya, Tandai Duplikat',
                                payload: {
                                  actionType: 'duplicate',
                                  duplicateOfTicketNumber: duplicateTicket,
                                },
                                okText: `Tiket ditandai duplikat & digabungkan ke ${duplicateTicket}.`,
                              })
                            }
                            className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium cursor-pointer disabled:opacity-50"
                          >
                            <CopyCheck className="w-3.5 h-3.5" />
                            Gabung
                          </button>
                        </div>
                      </div>

                      <div className="space-y-2 pt-3 border-t border-slate-200">
                        <label className="block text-xs font-semibold text-slate-800">
                          Tolak Laporan Tidak Relevan
                        </label>
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={rejectReason}
                            onChange={(e) => setRejectReason(e.target.value)}
                            placeholder="Alasan penolakan (mis. di luar kewenangan DLHK)"
                            className="flex-1 px-2.5 py-2 text-xs border border-slate-300 rounded-lg"
                          />
                          <button
                            type="button"
                            disabled={actionBusy || !rejectReason.trim()}
                            onClick={() =>
                              setPendingConfirm({
                                title: 'Konfirmasi Penolakan Laporan',
                                description: `Apakah Anda yakin ingin menolak tiket ${selectedReport.ticketNumber} dengan alasan: "${rejectReason.trim()}"?`,
                                warning:
                                  'Peringatan: Status Ditolak bersifat final. Setelah ditolak, laporan ini tidak dapat diubah, diverifikasi, atau didisposisikan lagi.',
                                tone: 'red',
                                confirmLabel: 'Ya, Tolak Laporan',
                                payload: {
                                  actionType: 'reject',
                                  rejectionReason: rejectReason,
                                },
                                okText: 'Laporan ditolak beserta alasan penolakan.',
                              })
                            }
                            className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-red-700 hover:bg-red-800 text-white text-xs font-medium cursor-pointer disabled:opacity-50"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            Tolak
                          </button>
                        </div>
                      </div>
                    </>
                  )}
                </>
              )}

              <div className="pt-2 border-t border-slate-200 text-[11px] text-slate-500">
                Pembaruan terakhir: {formatDateTime(selectedReport.updatedAt)}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Confirmation Warning Modal (Prevents Miss Click) */}
      {pendingConfirm && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="operator-confirm-title"
        >
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-xl p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                  pendingConfirm.tone === 'red'
                    ? 'bg-red-50 text-red-700'
                    : pendingConfirm.tone === 'amber'
                    ? 'bg-amber-50 text-amber-700'
                    : 'bg-emerald-50 text-emerald-800'
                }`}
              >
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3
                  id="operator-confirm-title"
                  className="text-base font-bold text-slate-900"
                >
                  {pendingConfirm.title}
                </h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  {pendingConfirm.description}
                </p>
              </div>
            </div>

            <div
              className={`p-3 rounded-xl border text-xs leading-relaxed ${
                pendingConfirm.tone === 'red'
                  ? 'bg-red-50 border-red-200 text-red-900'
                  : 'bg-amber-50 border-amber-200 text-amber-900'
              }`}
            >
              {pendingConfirm.warning}
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={actionBusy}
                onClick={() => setPendingConfirm(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer disabled:opacity-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={actionBusy}
                onClick={() =>
                  runAction(pendingConfirm.payload, pendingConfirm.okText)
                }
                className={`px-4 py-2 rounded-lg text-xs font-semibold text-white cursor-pointer disabled:opacity-50 ${
                  pendingConfirm.tone === 'red'
                    ? 'bg-red-700 hover:bg-red-800'
                    : pendingConfirm.tone === 'amber'
                    ? 'bg-amber-700 hover:bg-amber-800'
                    : 'bg-emerald-800 hover:bg-emerald-900'
                }`}
              >
                {actionBusy ? 'Memproses...' : pendingConfirm.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
