import { useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  ClipboardList,
  History,
  Mail,
  MapPin,
  MessageCircle,
  Navigation,
  Phone,
  Truck,
  UserCheck,
  Wrench,
} from 'lucide-react';
import LeafletMap from './LeafletMap.tsx';
import { api } from '../lib/api.ts';
import {
  fileToDataUrl,
  formatDateTime,
  getPriorityLabel,
  getPriorityTextClass,
  getStatusTextClass,
} from '../lib/format.ts';
import type { Report, ReportStatus, User } from '../types.ts';

interface PetugasMobileViewProps {
  token: string;
  currentUser: User;
  reports: Report[];
  onUpdatedReport: (updated: Report) => void;
}

function toWaNumber(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  if (digits.startsWith('8')) return `62${digits}`;
  return digits;
}

export default function PetugasMobileView({
  token,
  currentUser,
  reports,
  onUpdatedReport,
}: PetugasMobileViewProps) {
  const [tab, setTab] = useState<'active' | 'history'>('active');
  const activeTasks = reports.filter(
    (r) =>
      r.status !== 'Selesai' && r.status !== 'Ditolak' && r.status !== 'Duplikat'
  );
  const completedTasks = reports.filter((r) => r.status === 'Selesai');

  const [selectedId, setSelectedId] = useState<string | null>(
    activeTasks[0]?.id || reports[0]?.id || null
  );
  const [fieldStatus, setFieldStatus] =
    useState<ReportStatus>('Sedang Ditangani');
  const [fieldNotes, setFieldNotes] = useState('');
  const [fieldObstacle, setFieldObstacle] = useState('');
  const [beforePhoto, setBeforePhoto] = useState<{
    url: string;
    name: string;
  } | null>(null);
  const [afterPhoto, setAfterPhoto] = useState<{
    url: string;
    name: string;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const visibleList = tab === 'active' ? activeTasks : completedTasks;
  const selectedTask =
    reports.find((r) => r.id === selectedId) || visibleList[0] || null;

  const handleSelectTask = (task: Report) => {
    setSelectedId(task.id);
    setFieldNotes(task.fieldNotes || '');
    setFieldObstacle(task.fieldObstacle || '');
    setBeforePhoto(null);
    setAfterPhoto(null);
    setMessage(null);
    if (
      task.status === 'Dalam Perjalanan' ||
      task.status === 'Sedang Ditangani' ||
      task.status === 'Kendala'
    ) {
      setFieldStatus(task.status);
    } else {
      setFieldStatus('Sedang Ditangani');
    }
  };

  const handlePhotoUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    stage: 'before' | 'after'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 6 * 1024 * 1024) {
      setMessage('Ukuran foto maksimal 6 MB.');
      return;
    }
    const url = await fileToDataUrl(file);
    if (stage === 'before') setBeforePhoto({ url, name: file.name });
    else setAfterPhoto({ url, name: file.name });
    e.target.value = '';
  };

  const handleAcceptTask = async () => {
    if (!selectedTask) return;
    setBusy(true);
    setMessage(null);
    try {
      const res = await api.petugasAction(
        selectedTask.id,
        { actionType: 'accept' },
        token
      );
      onUpdatedReport(res.report);
      setMessage('Tugas lapangan berhasil dikonfirmasi diterima.');
    } catch (err: any) {
      setMessage(err.message || 'Gagal menerima tugas.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveProgress = async (targetStatus?: ReportStatus) => {
    if (!selectedTask) return;
    const statusToSend = targetStatus || fieldStatus;
    if (statusToSend === 'Kendala' && !fieldObstacle.trim()) {
      setMessage('Tuliskan kendala di lapangan sebelum menyimpan status Kendala.');
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      const res = await api.petugasAction(
        selectedTask.id,
        {
          actionType: 'update_progress',
          status: statusToSend,
          fieldNotes,
          fieldObstacle,
          beforePhoto: beforePhoto || undefined,
          afterPhoto: afterPhoto || undefined,
        },
        token
      );
      onUpdatedReport(res.report);
      setBeforePhoto(null);
      setAfterPhoto(null);
      setMessage(
        statusToSend === 'Menunggu Persetujuan'
          ? 'Laporan penyelesaian dikirim untuk persetujuan Kepala Bidang.'
          : `Status lapangan diperbarui menjadi ${statusToSend}.`
      );
    } catch (err: any) {
      setMessage(err.message || 'Gagal memperbarui status.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 pb-24 lg:pb-10 space-y-5">
      {/* Officer Banner */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <img
            src={
              currentUser.avatarUrl ||
              '/src/assets/images/avatar_petugas_dlhk_1796037011493.jpg'
            }
            alt={currentUser.name}
            referrerPolicy="no-referrer"
            className="w-12 h-12 rounded-xl object-cover border border-slate-200 shrink-0"
          />
          <div>
            <h1 className="text-lg font-bold text-slate-900">
              Tugas Lapangan — {currentUser.name}
            </h1>
            <p className="text-xs text-slate-500">
              {activeTasks.length} tugas aktif · {completedTasks.length} riwayat selesai
            </p>
          </div>
        </div>

        {/* Desktop Switcher */}
        <div className="hidden lg:flex gap-1 p-1 bg-slate-100 rounded-xl">
          <button
            type="button"
            onClick={() => setTab('active')}
            className={`px-4 py-2 text-xs font-medium rounded-lg cursor-pointer whitespace-nowrap ${
              tab === 'active'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600'
            }`}
          >
            Tugas Aktif ({activeTasks.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('history')}
            className={`px-4 py-2 text-xs font-medium rounded-lg cursor-pointer whitespace-nowrap ${
              tab === 'history'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600'
            }`}
          >
            Riwayat Selesai ({completedTasks.length})
          </button>
        </div>
      </div>

      {/* Main Split: Mobile stacks naturally, Desktop expands 2 columns */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Task List */}
        <div className="lg:col-span-5 space-y-3">
          {visibleList.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-sm text-slate-500">
              {tab === 'active'
                ? 'Tidak ada tugas lapangan aktif saat ini.'
                : 'Belum ada riwayat tugas yang selesai.'}
            </div>
          ) : (
            visibleList.map((task) => {
              const active = selectedTask?.id === task.id;
              return (
                <button
                  key={task.id}
                  type="button"
                  onClick={() => handleSelectTask(task)}
                  className={`w-full text-left p-4 rounded-2xl border transition-colors cursor-pointer min-h-[64px] ${
                    active
                      ? 'bg-emerald-50/70 border-emerald-700'
                      : 'bg-white border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-mono font-bold text-slate-900">
                      {task.ticketNumber}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded border text-[11px] font-medium ${getStatusTextClass(
                        task.status
                      )}`}
                    >
                      {task.status}
                    </span>
                  </div>
                  <h2 className="text-sm font-bold text-slate-900 mt-1.5">
                    {task.categoryName}
                  </h2>
                  <p className="text-xs text-slate-600 mt-0.5 flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                    <span className="truncate">
                      {task.kelurahan}, {task.addressDetail}
                    </span>
                  </p>
                  <div className="flex items-center gap-2 text-[11px] text-slate-500 mt-2">
                    {task.priority === 'Darurat' && (
                      <>
                        <span className={getPriorityTextClass(task.priority)}>
                          Darurat
                        </span>
                        <span aria-hidden="true">·</span>
                      </>
                    )}
                    <span>Tanpa Batas Waktu</span>
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Task Execution Panel */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5">
          {!selectedTask ? (
            <p className="text-sm text-slate-500 text-center py-8">
              Pilih tugas dari daftar untuk melihat lokasi dan memperbarui tindak lanjut.
            </p>
          ) : (
            <>
              <div className="border-b border-slate-200 pb-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <span className="font-mono font-bold text-slate-900">
                      {selectedTask.ticketNumber}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className={getPriorityTextClass(selectedTask.priority)}>
                      {selectedTask.priority === 'Darurat'
                        ? 'Darurat · Tanpa Batas Waktu'
                        : getPriorityLabel(selectedTask.priority)}
                    </span>
                  </div>
                  <h2 className="text-lg font-bold text-slate-900 mt-1">
                    {selectedTask.categoryName}
                  </h2>
                  <p className="text-xs text-slate-600 mt-1">
                    {selectedTask.kecamatan}, {selectedTask.kelurahan} —{' '}
                    {selectedTask.addressDetail}
                  </p>
                </div>

                <a
                  href={`https://www.google.com/maps/dir/?api=1&destination=${selectedTask.lat},${selectedTask.lng}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 px-4 py-3 min-h-[44px] rounded-xl bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 whitespace-nowrap shrink-0"
                >
                  <Navigation className="w-4 h-4" />
                  Navigasi ke Lokasi
                </a>
              </div>

              <p className="text-sm text-slate-700 leading-relaxed">
                {selectedTask.description}
              </p>

              {/* Reporter Identity & Direct Contact Info */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                    <UserCheck className="w-4 h-4 text-emerald-700" />
                    Identitas & Kontak Pelapor
                  </div>
                  {selectedTask.anonymityMode === 'confidential' && (
                    <span className="text-[11px] font-medium text-amber-800">
                      Dirahasiakan dari publik
                    </span>
                  )}
                </div>

                {selectedTask.anonymityMode === 'anonymous' ? (
                  <p className="text-xs text-slate-500">
                    Pelapor memilih mode Anonim Penuh (tidak mencantumkan nama maupun kontak).
                  </p>
                ) : (
                  <div className="space-y-2">
                    <div className="text-xs text-slate-700">
                      <span className="font-semibold text-slate-900">
                        {selectedTask.reporterName}
                      </span>
                      <span className="text-slate-500">
                        {' '}
                        ·{' '}
                        {[selectedTask.reporterPhone, selectedTask.reporterEmail]
                          .filter(Boolean)
                          .join(' · ') ||
                          selectedTask.reporterContact ||
                          'Kontak tidak dicantumkan'}
                      </span>
                    </div>

                    {(selectedTask.reporterPhone || selectedTask.reporterEmail) && (
                      <div className="flex flex-wrap gap-2 pt-0.5">
                        {selectedTask.reporterPhone && (
                          <>
                            <a
                              href={`https://wa.me/${toWaNumber(selectedTask.reporterPhone)}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-lg bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-medium whitespace-nowrap"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                              WhatsApp Pelapor
                            </a>
                            <a
                              href={`tel:${selectedTask.reporterPhone.replace(/\s+/g, '')}`}
                              className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 text-xs font-medium whitespace-nowrap"
                            >
                              <Phone className="w-3.5 h-3.5 text-emerald-700" />
                              Telepon
                            </a>
                          </>
                        )}
                        {selectedTask.reporterEmail && (
                          <a
                            href={`mailto:${selectedTask.reporterEmail}`}
                            className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 text-xs font-medium whitespace-nowrap"
                          >
                            <Mail className="w-3.5 h-3.5 text-emerald-700" />
                            Email Pelapor
                          </a>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>

              <LeafletMap
                mode="navigate"
                focusReport={selectedTask}
                heightClass="h-52"
              />

              {message && (
                <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 font-medium">
                  {message}
                </div>
              )}

              {/* Step 1: Confirm Accept Task */}
              {selectedTask.status !== 'Selesai' && !selectedTask.officerAccepted && (
                <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold text-amber-900">
                      Konfirmasi Penerimaan Tugas
                    </p>
                    <p className="text-xs text-amber-800 mt-0.5">
                      Konfirmasikan bahwa Anda siap menangani laporan ini di lapangan.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleAcceptTask}
                    className="px-4 py-3 min-h-[44px] rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                  >
                    Terima Tugas Sekarang
                  </button>
                </div>
              )}

              {selectedTask.officerAccepted && (
                <div className="text-xs text-emerald-800 font-medium flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" />
                  Tugas diterima pada{' '}
                  {formatDateTime(selectedTask.officerAcceptedAt)}
                </div>
              )}

              {/* Active Execution Controls */}
              {selectedTask.status !== 'Selesai' && (
                <div className="space-y-4 pt-2 border-t border-slate-200">
                  <div>
                    <label className="block text-xs font-bold text-slate-800 mb-2">
                      Perbarui Status Lapangan
                    </label>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {[
                        {
                          status: 'Dalam Perjalanan' as ReportStatus,
                          icon: Truck,
                          label: 'Dalam Perjalanan',
                        },
                        {
                          status: 'Sedang Ditangani' as ReportStatus,
                          icon: Wrench,
                          label: 'Sedang Ditangani',
                        },
                        {
                          status: 'Kendala' as ReportStatus,
                          icon: AlertTriangle,
                          label: 'Kendala',
                        },
                        {
                          status: 'Menunggu Persetujuan' as ReportStatus,
                          icon: CheckCircle2,
                          label: 'Selesai',
                        },
                      ].map((item) => {
                        const Icon = item.icon;
                        const active = fieldStatus === item.status;
                        return (
                          <button
                            key={item.status}
                            type="button"
                            onClick={() => setFieldStatus(item.status)}
                            className={`flex flex-col items-center justify-center gap-1.5 p-3 min-h-[56px] rounded-xl border text-xs font-medium transition-colors cursor-pointer ${
                              active
                                ? 'bg-emerald-800 border-emerald-800 text-white'
                                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            <Icon className="w-4 h-4" />
                            <span>{item.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Before / After Photo Uploads */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="flex flex-col items-center justify-center gap-1.5 p-4 min-h-[88px] rounded-xl border border-dashed border-slate-300 hover:border-emerald-700 bg-slate-50 cursor-pointer text-center">
                      <Camera className="w-5 h-5 text-emerald-700" />
                      <span className="text-xs font-semibold text-slate-800">
                        {beforePhoto
                          ? `Siap: ${beforePhoto.name}`
                          : 'Unggah Foto Kondisi Sebelum'}
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => handlePhotoUpload(e, 'before')}
                        className="hidden"
                      />
                    </label>
                    <label className="flex flex-col items-center justify-center gap-1.5 p-4 min-h-[88px] rounded-xl border border-dashed border-slate-300 hover:border-emerald-700 bg-slate-50 cursor-pointer text-center">
                      <Camera className="w-5 h-5 text-emerald-700" />
                      <span className="text-xs font-semibold text-slate-800">
                        {afterPhoto
                          ? `Siap: ${afterPhoto.name}`
                          : 'Unggah Foto Kondisi Sesudah'}
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => handlePhotoUpload(e, 'after')}
                        className="hidden"
                      />
                    </label>
                  </div>

                  {(beforePhoto || afterPhoto) && (
                    <div className="grid grid-cols-2 gap-3">
                      {beforePhoto && (
                        <img
                          src={beforePhoto.url}
                          alt="Preview Sebelum"
                          className="w-full h-28 object-cover rounded-xl border border-slate-200"
                        />
                      )}
                      {afterPhoto && (
                        <img
                          src={afterPhoto.url}
                          alt="Preview Sesudah"
                          className="w-full h-28 object-cover rounded-xl border border-slate-200"
                        />
                      )}
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Catatan Tindak Lanjut Lapangan
                    </label>
                    <textarea
                      rows={3}
                      value={fieldNotes}
                      onChange={(e) => setFieldNotes(e.target.value)}
                      placeholder="Tuliskan tindakan yang dilakukan, volume/material, atau koordinasi tim..."
                      className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-emerald-700"
                    />
                  </div>

                  {fieldStatus === 'Kendala' && (
                    <div>
                      <label className="block text-xs font-medium text-red-700 mb-1">
                        Uraian Kendala di Lapangan *
                      </label>
                      <textarea
                        rows={2}
                        value={fieldObstacle}
                        onChange={(e) => setFieldObstacle(e.target.value)}
                        placeholder="Jelaskan hambatan akses, cuaca, atau kebutuhan alat tambahan..."
                        className="w-full px-3 py-2.5 text-sm border border-red-300 rounded-xl bg-red-50/40 focus:outline-none focus:border-red-600"
                      />
                    </div>
                  )}

                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleSaveProgress()}
                      className="flex-1 h-12 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white text-sm font-semibold cursor-pointer disabled:opacity-60"
                    >
                      {busy
                        ? 'Menyimpan...'
                        : fieldStatus === 'Menunggu Persetujuan'
                        ? 'Kirim Hasil Selesai ke Kabid'
                        : `Simpan Status: ${fieldStatus}`}
                    </button>
                  </div>
                </div>
              )}

              {/* Existing Documentation */}
              {selectedTask.evidences.length > 0 && (
                <div className="pt-3 border-t border-slate-200 space-y-2">
                  <h3 className="text-xs font-bold text-slate-800">
                    Dokumentasi Tersimpan ({selectedTask.evidences.length})
                  </h3>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    {selectedTask.evidences.map((ev) => (
                      <div
                        key={ev.id}
                        className="border border-slate-200 rounded-lg overflow-hidden bg-slate-50"
                      >
                        <img
                          src={ev.url}
                          alt={ev.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-24 object-cover"
                        />
                        <div className="px-2 py-1 text-[11px] text-slate-600">
                          {ev.stage === 'after'
                            ? 'Sesudah'
                            : ev.stage === 'before'
                            ? 'Sebelum'
                            : 'Awal'}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Mobile Fixed Bottom Thumb-Zone Navigation (<=15% mobile viewport cap) */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 grid grid-cols-2 h-14">
        <button
          type="button"
          onClick={() => setTab('active')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium cursor-pointer ${
            tab === 'active' ? 'text-emerald-800 font-semibold' : 'text-slate-500'
          }`}
        >
          <ClipboardList className="w-5 h-5" />
          <span>Tugas Aktif ({activeTasks.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('history')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium cursor-pointer ${
            tab === 'history' ? 'text-emerald-800 font-semibold' : 'text-slate-500'
          }`}
        >
          <History className="w-5 h-5" />
          <span>Riwayat ({completedTasks.length})</span>
        </button>
      </nav>
    </div>
  );
}
