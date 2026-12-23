import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  Download,
  FileImage,
  FileSpreadsheet,
  History,
  Lock,
  MapPin,
  Search,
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
import type { AnalyticsSummary, Report, ReportStatus } from '../types.ts';

interface KadisDashboardProps {
  token: string;
  reports: Report[];
}

const ALL_STATUSES: ReportStatus[] = [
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
];

export default function KadisDashboard({
  token,
  reports,
}: KadisDashboardProps) {
  const [tab, setTab] = useState<'overview' | 'history'>('overview');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [analytics, setAnalytics] = useState<AnalyticsSummary | null>(null);
  const [loading, setLoading] = useState(true);

  // History filters & selection
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [departmentFilter, setDepartmentFilter] = useState<string>('all');
  const [priorityFilter, setPriorityFilter] = useState<'all' | 'Darurat' | 'Normal'>('all');
  const [selectedReportId, setSelectedReportId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .getAnalytics(token, fromDate, toDate)
      .then((res) => {
        if (active) setAnalytics(res);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token, fromDate, toDate, reports]);

  const filteredReports = useMemo(
    () =>
      reports
        .filter((r) => {
          if (fromDate && r.createdAt.slice(0, 10) < fromDate) return false;
          if (toDate && r.createdAt.slice(0, 10) > toDate) return false;
          return true;
        })
        .sort(
          (a, b) =>
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        ),
    [reports, fromDate, toDate]
  );

  const departmentOptions = useMemo(() => {
    const map = new Map<string, string>();
    reports.forEach((r) => {
      if (r.departmentId && r.departmentName) {
        map.set(r.departmentId, r.departmentName);
      }
    });
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [reports]);

  const historyReports = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return filteredReports.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (departmentFilter !== 'all' && r.departmentId !== departmentFilter) {
        return false;
      }
      if (priorityFilter !== 'all' && r.priority !== priorityFilter) return false;
      if (q) {
        const hay = [
          r.ticketNumber,
          r.categoryName,
          r.kecamatan,
          r.kelurahan,
          r.addressDetail,
          r.reporterName,
          r.departmentName || '',
          r.assignedOfficerNames.join(' '),
          r.description,
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    filteredReports,
    searchQuery,
    statusFilter,
    departmentFilter,
    priorityFilter,
  ]);

  const selectedReport =
    historyReports.find((r) => r.id === selectedReportId) ||
    filteredReports.find((r) => r.id === selectedReportId) ||
    historyReports[0] ||
    null;

  const openReportHistory = (report: Report) => {
    setSelectedReportId(report.id);
    setTab('history');
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Executive Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500">
            <Lock className="w-3.5 h-3.5" />
            Mode Pemantauan Eksekutif (Baca-Saja / Read-Only)
          </div>
          <h1 className="text-2xl font-bold text-slate-900 mt-1">
            Dashboard Eksekutif Kepala Dinas
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Pantau kinerja bidang, wilayah rawan, dan riwayat lengkap penanganan pengaduan.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white"
            title="Periode Dari"
          />
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white"
            title="Periode Sampai"
          />
          <button
            type="button"
            disabled={!analytics}
            onClick={() =>
              exportReportsToExcel(
                filteredReports,
                'laporan-eksekutif-kadis',
                analytics || undefined
              )
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-800 cursor-pointer whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
            Unduh Excel
          </button>
          <button
            type="button"
            disabled={!analytics}
            onClick={() =>
              exportReportsToPDF(
                filteredReports,
                'Laporan Periodik Eksekutif Kepala Dinas DLHK',
                analytics || undefined
              )
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-medium cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Unduh PDF
          </button>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap gap-1 p-1 bg-slate-100 rounded-xl w-fit">
        <button
          type="button"
          onClick={() => setTab('overview')}
          className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg cursor-pointer whitespace-nowrap ${
            tab === 'overview'
              ? 'bg-white text-slate-900 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <BarChart3 className="w-3.5 h-3.5" />
          Ringkasan Eksekutif
        </button>
        <button
          type="button"
          onClick={() => setTab('history')}
          className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg cursor-pointer whitespace-nowrap ${
            tab === 'history'
              ? 'bg-white text-slate-900 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <History className="w-3.5 h-3.5" />
          Riwayat Pengaduan ({filteredReports.length})
        </button>
      </div>

      {tab === 'overview' ? (
        loading || !analytics ? (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="h-24 rounded-xl bg-white border border-slate-200 animate-pulse"
              />
            ))}
          </div>
        ) : (
          <>
            {/* KPI Strip */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white border border-slate-200 rounded-xl p-5">
                <span className="text-xs text-slate-500">Total Pengaduan</span>
                <p className="text-2xl font-bold text-slate-900 tabular-nums mt-1">
                  {analytics.totalReports}
                </p>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-5">
                <span className="text-xs text-slate-500">Laporan Selesai</span>
                <p className="text-2xl font-bold text-emerald-700 tabular-nums mt-1">
                  {analytics.completedReports}
                </p>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-5">
                <span className="text-xs text-slate-500">
                  Laporan Darurat Aktif
                </span>
                <p className="text-2xl font-bold text-red-700 tabular-nums mt-1">
                  {analytics.urgentOrEmergency}
                </p>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-5">
                <span className="text-xs text-slate-500">
                  Rata-rata Penyelesaian
                </span>
                <p className="text-2xl font-bold text-slate-900 tabular-nums mt-1">
                  {analytics.avgResolutionHours} jam
                </p>
              </div>
            </div>

            {/* Categories & Hotspot Regions */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                <h2 className="text-base font-bold text-slate-900">
                  Kategori Laporan Terbanyak
                </h2>
                <div className="space-y-3">
                  {analytics.categoryBreakdown.map((c) => {
                    const pct =
                      analytics.totalReports > 0
                        ? Math.round((c.count / analytics.totalReports) * 100)
                        : 0;
                    return (
                      <div key={c.categoryName} className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="font-medium text-slate-800 truncate pr-4">
                            {c.categoryName}
                          </span>
                          <span className="font-mono text-slate-600 tabular-nums shrink-0">
                            {c.count} ({pct}%)
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className="h-full bg-emerald-700 rounded-full"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                <h2 className="text-base font-bold text-slate-900">
                  Wilayah Rawan Pengaduan (Per Kecamatan)
                </h2>
                <div className="space-y-3">
                  {analytics.regionBreakdown.map((reg) => {
                    const maxCount = analytics.regionBreakdown[0]?.count || 1;
                    const pct = Math.round((reg.count / maxCount) * 100);
                    return (
                      <div key={reg.kecamatan} className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="font-medium text-slate-800">
                            {reg.kecamatan}
                          </span>
                          <span className="font-mono text-slate-600 tabular-nums">
                            {reg.count} laporan ({reg.urgentCount} darurat)
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className="h-full bg-amber-600 rounded-full"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Department Performance & Map */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                <h2 className="text-base font-bold text-slate-900">
                  Statistik Kinerja Per Bidang
                </h2>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500">
                        <th className="py-2.5 pr-3 font-semibold">Bidang</th>
                        <th className="py-2.5 px-3 font-semibold text-right">
                          Total
                        </th>
                        <th className="py-2.5 px-3 font-semibold text-right">
                          Selesai
                        </th>
                        <th className="py-2.5 px-3 font-semibold text-right">
                          Diproses
                        </th>
                        <th className="py-2.5 px-3 font-semibold text-right">
                          Darurat
                        </th>
                        <th className="py-2.5 pl-3 font-semibold text-right">
                          Rata2 Jam
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {analytics.departmentPerformance.map((d) => (
                        <tr key={d.departmentId}>
                          <td className="py-3 pr-3 font-medium text-slate-900">
                            {d.departmentName}
                          </td>
                          <td className="py-3 px-3 text-right tabular-nums">
                            {d.total}
                          </td>
                          <td className="py-3 px-3 text-right tabular-nums text-emerald-700 font-semibold">
                            {d.completed}
                          </td>
                          <td className="py-3 px-3 text-right tabular-nums text-sky-700 font-semibold">
                            {d.inProgress}
                          </td>
                          <td className="py-3 px-3 text-right tabular-nums text-red-700 font-semibold">
                            {d.urgentCount}
                          </td>
                          <td className="py-3 pl-3 text-right tabular-nums">
                            {d.avgHours || '-'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                <h2 className="text-base font-bold text-slate-900 px-1">
                  Peta Titik Pengaduan
                </h2>
                <LeafletMap
                  mode="distribution"
                  reports={filteredReports}
                  onSelectReport={openReportHistory}
                  heightClass="h-64"
                />
              </div>
            </div>

            {/* Emergency Watchlist */}
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-red-600" />
                  Pantauan Laporan Darurat
                </h2>
                <button
                  type="button"
                  onClick={() => setTab('history')}
                  className="text-xs font-medium text-emerald-800 hover:underline cursor-pointer"
                >
                  Lihat Semua Riwayat Pengaduan &rarr;
                </button>
              </div>
              {analytics.urgentOrOverdueReports.length === 0 ? (
                <p className="text-xs text-slate-500 py-4">
                  Tidak ada laporan berstatus Darurat yang aktif saat ini.
                </p>
              ) : (
                <div className="divide-y divide-slate-200 text-xs">
                  {analytics.urgentOrOverdueReports.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => openReportHistory(r)}
                      className="w-full text-left py-3 px-2 -mx-2 rounded-lg hover:bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-2 cursor-pointer transition-colors"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-slate-900">
                            {r.ticketNumber}
                          </span>
                          <span className={getPriorityTextClass(r.priority)}>
                            {getPriorityLabel(r.priority)}
                          </span>
                          <span className="text-slate-500">
                            · Tanpa Batas Waktu
                          </span>
                        </div>
                        <p className="text-slate-700 mt-0.5">
                          {r.categoryName} ·{' '}
                          {r.kecamatan.replace('Kecamatan ', '')}
                        </p>
                      </div>
                      <span
                        className={`px-2 py-1 rounded border text-[11px] font-medium self-start ${getStatusTextClass(
                          r.status
                        )}`}
                      >
                        {r.status}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </>
        )
      ) : (
        /* TAB: RIWAYAT PENGADUAN */
        <div className="space-y-5">
          {/* Filter Bar */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
            <div className="lg:col-span-5 relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nomor tiket, kategori, lokasi, pelapor, atau petugas..."
                className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-700"
              />
            </div>

            <div className="lg:col-span-3">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
              >
                <option value="all">
                  Semua Status ({filteredReports.length})
                </option>
                {ALL_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s} (
                    {filteredReports.filter((r) => r.status === s).length})
                  </option>
                ))}
              </select>
            </div>

            <div className="lg:col-span-2">
              <select
                value={departmentFilter}
                onChange={(e) => setDepartmentFilter(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
              >
                <option value="all">Semua Bidang</option>
                {departmentOptions.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="lg:col-span-2">
              <select
                value={priorityFilter}
                onChange={(e) =>
                  setPriorityFilter(
                    e.target.value as 'all' | 'Darurat' | 'Normal'
                  )
                }
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
              >
                <option value="all">Semua Prioritas</option>
                <option value="Darurat">Darurat</option>
                <option value="Normal">Tanpa Batas Waktu</option>
              </select>
            </div>
          </div>

          {/* Master-Detail History Split */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Report History List */}
            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between text-xs">
                <span className="font-bold text-slate-900">
                  Daftar Riwayat Pengaduan
                </span>
                <span className="text-slate-500 tabular-nums">
                  {historyReports.length} laporan
                </span>
              </div>

              {historyReports.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">
                  Tidak ada riwayat pengaduan yang sesuai filter saat ini.
                </div>
              ) : (
                <div className="divide-y divide-slate-200 max-h-[680px] overflow-y-auto">
                  {historyReports.map((r) => {
                    const isSelected = selectedReport?.id === r.id;
                    return (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => setSelectedReportId(r.id)}
                        className={`w-full text-left p-4 transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-emerald-50/70 border-l-4 border-l-emerald-800'
                            : 'hover:bg-slate-50'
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
                        <div className="text-sm font-semibold text-slate-900 mt-1">
                          {r.categoryName}
                        </div>
                        <div className="text-xs text-slate-600 mt-0.5 flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                          <span className="truncate">
                            {r.kecamatan.replace('Kecamatan ', '')},{' '}
                            {r.kelurahan}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2 mt-2 text-[11px] text-slate-500">
                          <span className={getPriorityTextClass(r.priority)}>
                            {getPriorityLabel(r.priority)}
                          </span>
                          <span className="tabular-nums">
                            {formatDateShort(r.createdAt)}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Report History Detail */}
            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-6">
              {!selectedReport ? (
                <p className="text-xs text-slate-500 text-center py-10">
                  Pilih salah satu pengaduan di sebelah kiri untuk melihat detail riwayat penanganannya.
                </p>
              ) : (
                <>
                  <div className="border-b border-slate-200 pb-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-mono font-bold text-slate-900">
                          {selectedReport.ticketNumber}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={getPriorityTextClass(
                            selectedReport.priority
                          )}
                        >
                          {selectedReport.priority === 'Darurat'
                            ? 'Darurat · Tanpa Batas Waktu'
                            : getPriorityLabel(selectedReport.priority)}
                        </span>
                      </div>
                      <h2 className="text-lg font-bold text-slate-900 mt-1">
                        {selectedReport.categoryName}
                      </h2>
                      <p className="text-xs text-slate-600 mt-0.5">
                        {selectedReport.kecamatan}, {selectedReport.kelurahan} —{' '}
                        {selectedReport.addressDetail}
                      </p>
                    </div>
                    <span
                      className={`px-3 py-1 rounded-md border text-xs font-medium self-start whitespace-nowrap ${getStatusTextClass(
                        selectedReport.status
                      )}`}
                    >
                      {selectedReport.status}
                    </span>
                  </div>

                  {/* Description */}
                  <div className="space-y-1.5">
                    <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wide">
                      Uraian Pengaduan
                    </h3>
                    <p className="text-sm text-slate-800 leading-relaxed">
                      {selectedReport.description}
                    </p>
                  </div>

                  {/* Structured Metadata */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                    <div>
                      <span className="text-slate-500 block">Pelapor</span>
                      <span className="font-semibold text-slate-900">
                        {selectedReport.reporterName}
                      </span>
                      {selectedReport.reporterContact &&
                        selectedReport.reporterContact !== 'Terlindungi' && (
                          <span className="text-slate-600 block">
                            {selectedReport.reporterContact}
                          </span>
                        )}
                    </div>
                    <div>
                      <span className="text-slate-500 block">
                        Bidang Penanganan
                      </span>
                      <span className="font-semibold text-slate-900">
                        {selectedReport.departmentName || 'Belum didisposisikan'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">
                        Tanggal Lapor / Kejadian
                      </span>
                      <span className="font-mono text-slate-900 tabular-nums">
                        {formatDateTime(selectedReport.createdAt)} (Kejadian:{' '}
                        {formatDateShort(selectedReport.incidentDate)})
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">
                        Tanggal Disposisi
                      </span>
                      <span className="font-mono text-slate-900 tabular-nums">
                        {getReportDispatchedAt(selectedReport)
                          ? formatDateTime(
                              getReportDispatchedAt(selectedReport)
                            )
                          : '-'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">
                        Petugas Lapangan
                      </span>
                      <span className="font-semibold text-slate-900">
                        {selectedReport.assignedOfficerNames.join(', ') || '-'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">
                        Terakhir Diperbarui / Selesai
                      </span>
                      <span className="font-mono text-slate-900 tabular-nums">
                        {selectedReport.completedAt
                          ? `Selesai ${formatDateTime(
                              selectedReport.completedAt
                            )}`
                          : formatDateTime(selectedReport.updatedAt)}
                      </span>
                    </div>
                  </div>

                  {/* Conditional Field Notes / Obstacles / Rejection */}
                  {selectedReport.rejectionReason && (
                    <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800">
                      <span className="font-semibold block mb-0.5">
                        Alasan Penolakan:
                      </span>
                      {selectedReport.rejectionReason}
                    </div>
                  )}
                  {selectedReport.duplicateOfTicketNumber && (
                    <div className="p-3.5 rounded-xl bg-slate-100 border border-slate-200 text-xs text-slate-700">
                      Ditandai sebagai duplikat dari tiket{' '}
                      <span className="font-mono font-semibold text-slate-900">
                        {selectedReport.duplicateOfTicketNumber}
                      </span>
                      .
                    </div>
                  )}
                  {selectedReport.fieldNotes && (
                    <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200 text-xs text-slate-800">
                      <span className="font-semibold text-emerald-900 block mb-0.5">
                        Catatan Tindak Lanjut Petugas:
                      </span>
                      {selectedReport.fieldNotes}
                    </div>
                  )}
                  {selectedReport.fieldObstacle && (
                    <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
                      <span className="font-semibold block mb-0.5">
                        Kendala Lapangan:
                      </span>
                      {selectedReport.fieldObstacle}
                    </div>
                  )}

                  {/* Evidence Gallery */}
                  <div className="space-y-2.5">
                    <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wide">
                      Dokumentasi Foto / Video ({selectedReport.evidences.length})
                    </h3>
                    {selectedReport.evidences.length === 0 ? (
                      <div className="p-4 rounded-xl border border-slate-200 text-xs text-slate-500 flex items-center gap-2">
                        <FileImage className="w-4 h-4" />
                        Tidak ada lampiran dokumentasi pada laporan ini.
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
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
                            <div className="px-2 py-1 text-[11px] text-slate-600 flex justify-between">
                              <span className="font-medium">
                                {ev.stage === 'after'
                                  ? 'Sesudah'
                                  : ev.stage === 'before'
                                  ? 'Sebelum'
                                  : 'Awal'}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Chronological Timeline */}
                  <div className="space-y-3 pt-2 border-t border-slate-200">
                    <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wide">
                      Lini Masa Kronologis Penanganan ({selectedReport.timeline.length})
                    </h3>
                    <div className="space-y-3 border-l border-slate-200 ml-2 pl-4">
                      {selectedReport.timeline.map((tl) => (
                        <div key={tl.id} className="relative">
                          <span className="w-2 h-2 rounded-full bg-emerald-700 absolute -left-[21px] top-1.5" />
                          <div className="text-[11px] text-slate-500 tabular-nums">
                            {formatDateTime(tl.timestamp)} · {tl.actorName} (
                            {tl.actorRole})
                          </div>
                          <div className="text-xs font-semibold text-slate-900 mt-0.5">
                            {tl.action}
                          </div>
                          {tl.note && (
                            <div className="text-xs text-slate-600 mt-0.5">
                              {tl.note}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
