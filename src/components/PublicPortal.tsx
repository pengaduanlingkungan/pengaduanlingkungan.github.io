import { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  FileImage,
  Mail,
  MapPin,
  Phone,
  Search,
  Send,
  Shield,
  Trash2,
  Upload,
} from 'lucide-react';
import LeafletMap from './LeafletMap.tsx';
import { api } from '../lib/api.ts';
import {
  fileToDataUrl,
  formatDateShort,
  formatDateTime,
  getPriorityLabel,
  getPriorityTextClass,
  getReportDispatchedAt,
  getStatusTextClass,
} from '../lib/format.ts';
import type {
  AnonymityMode,
  BootstrapData,
  Report,
} from '../types.ts';

export type PublicSection =
  | 'home'
  | 'submit'
  | 'track'
  | 'map'
  | 'faq';

interface PublicPortalProps {
  section: PublicSection;
  onNavigate: (sec: PublicSection) => void;
  bootstrap: BootstrapData;
  token?: string | null;
  onReportSubmitted: (report: Report) => void;
  onRefreshBootstrap: () => void;
}

export default function PublicPortal({
  section,
  onNavigate,
  bootstrap,
  token,
  onReportSubmitted,
  onRefreshBootstrap,
}: PublicPortalProps) {
  // Ticket tracking state
  const [ticketQuery, setTicketQuery] = useState('DLHK-2026-0001');
  const [trackedReport, setTrackedReport] = useState<Report | null>(null);
  const [trackLoading, setTrackLoading] = useState(false);
  const [trackError, setTrackError] = useState<string | null>(null);

  // FAQ state
  const [openFaqId, setOpenFaqId] = useState<string | null>(
    bootstrap.siteContent.faqs[0]?.id || null
  );

  // Public map state
  const [mapStatusFilter, setMapStatusFilter] = useState('all');
  const [mapSelectedReport, setMapSelectedReport] = useState<Report | null>(null);

  // Complaint Form state
  const defaultRegion = bootstrap.regions[0];
  const [anonymityMode, setAnonymityMode] = useState<AnonymityMode>('public');
  const [reporterName, setReporterName] = useState('');
  const [reporterPhone, setReporterPhone] = useState('');
  const [reporterEmail, setReporterEmail] = useState('');
  const [categoryId, setCategoryId] = useState(
    bootstrap.categories[0]?.id || ''
  );
  const [regionId, setRegionId] = useState(defaultRegion?.id || '');
  const [kelurahan, setKelurahan] = useState(
    defaultRegion?.kelurahanList[0] || ''
  );
  const [addressDetail, setAddressDetail] = useState('');
  const [incidentDate, setIncidentDate] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [description, setDescription] = useState('');
  const [coords, setCoords] = useState<{ lat: number; lng: number }>({
    lat: defaultRegion?.lat || -7.4478,
    lng: defaultRegion?.lng || 112.7183,
  });
  const [evidences, setEvidences] = useState<
    { type: 'image' | 'video'; url: string; name: string }[]
  >([]);
  const [submitLoading, setSubmitLoading] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [createdTicket, setCreatedTicket] = useState<Report | null>(null);
  const [copiedTicket, setCopiedTicket] = useState(false);

  const selectedRegion = bootstrap.regions.find((r) => r.id === regionId);

  const handleRegionChange = (newRegId: string) => {
    setRegionId(newRegId);
    const reg = bootstrap.regions.find((r) => r.id === newRegId);
    if (reg) {
      setKelurahan(reg.kelurahanList[0] || '');
      setCoords({ lat: reg.lat, lng: reg.lng });
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setSubmitError(null);
    const next: { type: 'image' | 'video'; url: string; name: string }[] = [];
    for (let i = 0; i < Math.min(files.length, 3); i++) {
      const file = files[i];
      if (file.size > 6 * 1024 * 1024) {
        setSubmitError('Ukuran tiap file bukti maksimal 6 MB.');
        continue;
      }
      const dataUrl = await fileToDataUrl(file);
      next.push({
        type: file.type.startsWith('video/') ? 'video' : 'image',
        url: dataUrl,
        name: file.name,
      });
    }
    setEvidences((prev) => [...prev, ...next].slice(0, 4));
    e.target.value = '';
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    setSubmitLoading(true);
    try {
      const res = await api.createReport(
        {
          anonymityMode,
          reporterName: anonymityMode === 'anonymous' ? 'Anonim' : reporterName,
          reporterPhone: anonymityMode === 'anonymous' ? '' : reporterPhone,
          reporterEmail: anonymityMode === 'anonymous' ? '' : reporterEmail,
          categoryId,
          regionId,
          kelurahan,
          addressDetail,
          incidentDate,
          description,
          lat: coords.lat,
          lng: coords.lng,
          evidences,
        },
        token
      );
      setCreatedTicket(res.report);
      setDescription('');
      setAddressDetail('');
      setEvidences([]);
      onReportSubmitted(res.report);
      onRefreshBootstrap();
    } catch (err: any) {
      setSubmitError(err.message || 'Gagal mengirim pengaduan.');
    } finally {
      setSubmitLoading(false);
    }
  };

  const handleTrackSearch = async (ticketToSearch?: string) => {
    const query = (ticketToSearch ?? ticketQuery).trim();
    if (!query) return;
    setTicketQuery(query);
    setTrackLoading(true);
    setTrackError(null);
    try {
      const res = await api.trackReport(query);
      setTrackedReport(res.report);
    } catch (err: any) {
      setTrackedReport(null);
      setTrackError(err.message || 'Tiket tidak ditemukan.');
    } finally {
      setTrackLoading(false);
    }
  };

  const filteredPublicReports = bootstrap.publicReports.filter((r) =>
    mapStatusFilter === 'all' ? true : r.status === mapStatusFilter
  );

  return (
    <div className="space-y-12 pb-16">
      {/* SECTION: HOME */}
      {section === 'home' && (
        <>
          {/* Hero Split */}
          <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-6 sm:pt-10">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
              <div className="lg:col-span-7 flex flex-col justify-between bg-white border border-slate-200 rounded-2xl p-6 sm:p-10">
                <div className="space-y-5">
                  <div className="text-xs font-medium text-emerald-800 tracking-wide">
                    {bootstrap.siteContent.cityRegion} ·{' '}
                    {bootstrap.siteContent.agencyName}
                  </div>
                  <h1
                    className="font-display font-bold text-slate-900 tracking-tight leading-[1.12] text-balance"
                    style={{ fontSize: 'clamp(2rem, 3.6vw, 3.15rem)' }}
                  >
                    {bootstrap.siteContent.heroTitle}
                  </h1>
                  <p className="text-base text-slate-600 leading-relaxed max-w-2xl">
                    {bootstrap.siteContent.heroSubtitle}
                  </p>
                </div>

                <div className="pt-8 space-y-5">
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => onNavigate('submit')}
                      className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-emerald-800 hover:bg-emerald-900 text-white text-sm font-medium transition-colors cursor-pointer whitespace-nowrap"
                    >
                      Buat Pengaduan Sekarang
                      <ArrowRight className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate('map')}
                      className="inline-flex items-center gap-2 px-4 py-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-sm font-medium transition-colors cursor-pointer whitespace-nowrap"
                    >
                      Lihat Peta Sebaran
                    </button>
                  </div>

                  {/* Quick Track Inline */}
                  <div className="pt-4 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center gap-2.5">
                    <span className="text-xs font-medium text-slate-600 whitespace-nowrap">
                      Lacak Tiket Cepat:
                    </span>
                    <div className="flex flex-1 gap-2">
                      <input
                        type="text"
                        value={ticketQuery}
                        onChange={(e) => setTicketQuery(e.target.value)}
                        placeholder="Masukkan nomor tiket (mis. DLHK-2026-0001)"
                        className="flex-1 px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-700"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          onNavigate('track');
                          handleTrackSearch(ticketQuery);
                        }}
                        className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium cursor-pointer whitespace-nowrap"
                      >
                        Cek Status
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-5 relative rounded-2xl overflow-hidden border border-slate-200 bg-emerald-950 min-h-[280px]">
                <img
                  src="/assets/alun_alun_sidoarjo.jpg"
                  alt="Alun-Alun Kabupaten Sidoarjo dan Monumen Jayandaru sebagai ruang terbuka hijau publik"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-slate-950/20 to-transparent flex flex-col justify-end p-6">
                  <p className="text-xs font-medium text-emerald-300">
                    Layanan Publik Terintegrasi
                  </p>
                  <p className="text-sm text-white/95 mt-1 leading-relaxed">
                    Pelaporan tanpa wajib login, mendukung foto/video bukti, titik koordinat GPS, serta opsi anonim.
                  </p>
                </div>
              </div>
            </div>

            {/* 3-column KPI strip directly below hero */}
            <div className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="bg-white border border-slate-200 rounded-xl p-5">
                <p className="text-xs text-slate-500">Total Laporan Valid</p>
                <p className="text-2xl font-bold text-slate-900 tabular-nums mt-1">
                  {bootstrap.publicStats.total}
                </p>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-5">
                <p className="text-xs text-slate-500">Selesai Ditangani</p>
                <p className="text-2xl font-bold text-emerald-700 tabular-nums mt-1">
                  {bootstrap.publicStats.completed}
                </p>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-5">
                <p className="text-xs text-slate-500">Dalam Penanganan</p>
                <p className="text-2xl font-bold text-sky-700 tabular-nums mt-1">
                  {bootstrap.publicStats.inProgress}
                </p>
              </div>
            </div>
          </section>

          {/* Alur Pengaduan */}
          <section className="max-w-7xl mx-auto px-4 sm:px-6">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
              <div>
                <h2 className="text-2xl font-bold text-slate-900 tracking-tight">
                  Alur Penanganan Pengaduan
                </h2>
                <p className="text-sm text-slate-600 mt-1">
                  Setiap laporan memiliki nomor tiket unik yang dapat dipantau secara langsung oleh masyarakat.
                </p>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {bootstrap.siteContent.workflowSteps.map((ws) => (
                <div
                  key={ws.step}
                  className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between"
                >
                  <div>
                    <span className="font-mono text-xs font-semibold text-emerald-800">
                      {ws.step}
                    </span>
                    <h3 className="text-base font-bold text-slate-900 mt-2">
                      {ws.title}
                    </h3>
                    <p className="text-sm text-slate-600 mt-2 leading-relaxed">
                      {ws.description}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* FAQ & Kontak Dinas */}
          <section className="max-w-7xl mx-auto px-4 sm:px-6">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
              <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 sm:p-8">
                <h2 className="text-xl font-bold text-slate-900 mb-5">
                  Pertanyaan yang Sering Diajukan (FAQ)
                </h2>
                <div className="divide-y divide-slate-200">
                  {bootstrap.siteContent.faqs.map((faq) => {
                    const isOpen = openFaqId === faq.id;
                    return (
                      <div key={faq.id} className="py-4 first:pt-0 last:pb-0">
                        <button
                          type="button"
                          onClick={() => setOpenFaqId(isOpen ? null : faq.id)}
                          className="w-full flex items-center justify-between gap-4 text-left cursor-pointer"
                        >
                          <span className="text-sm font-semibold text-slate-900">
                            {faq.question}
                          </span>
                          {isOpen ? (
                            <ChevronUp className="w-4 h-4 text-slate-500 shrink-0" />
                          ) : (
                            <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
                          )}
                        </button>
                        {isOpen && (
                          <p className="text-sm text-slate-600 mt-2.5 leading-relaxed">
                            {faq.answer}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-5">
                <h2 className="text-xl font-bold text-slate-900">
                  Kontak & Profil Dinas
                </h2>
                <p className="text-sm text-slate-600 leading-relaxed">
                  {bootstrap.siteContent.profileText}
                </p>
                <div className="pt-4 border-t border-slate-200 space-y-3 text-sm">
                  <div className="flex items-start gap-3">
                    <Phone className="w-4 h-4 text-emerald-700 mt-0.5 shrink-0" />
                    <div>
                      <span className="text-slate-500 block text-xs">Telepon Kantor</span>
                      <span className="font-medium text-slate-900 tabular-nums">
                        {bootstrap.siteContent.contactPhone}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <Mail className="w-4 h-4 text-emerald-700 mt-0.5 shrink-0" />
                    <div>
                      <span className="text-slate-500 block text-xs">Email Resmi</span>
                      <span className="font-medium text-slate-900">
                        {bootstrap.siteContent.contactEmail}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <MapPin className="w-4 h-4 text-emerald-700 mt-0.5 shrink-0" />
                    <div>
                      <span className="text-slate-500 block text-xs">Alamat Kantor</span>
                      <span className="text-slate-800">
                        {bootstrap.siteContent.officeAddress}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </section>
        </>
      )}

      {/* SECTION: SUBMIT REPORT */}
      {section === 'submit' && (
        <section className="max-w-5xl mx-auto px-4 sm:px-6 pt-6">
          {createdTicket ? (
            <div className="bg-white border border-emerald-200 rounded-2xl p-6 sm:p-10 space-y-6">
              <div className="flex items-start gap-4">
                <div className="w-11 h-11 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <div>
                  <h2 className="text-2xl font-bold text-slate-900">
                    Pengaduan Berhasil Dikirim
                  </h2>
                  <p className="text-sm text-slate-600 mt-1">
                    Simpan nomor tiket di bawah ini untuk memantau status verifikasi, disposisi, dan bukti penanganan petugas.
                  </p>
                </div>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <span className="text-xs text-slate-500 block">
                    Nomor Tiket Pengaduan Anda
                  </span>
                  <span className="text-2xl font-mono font-bold text-emerald-800 tracking-tight">
                    {createdTicket.ticketNumber}
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(createdTicket.ticketNumber);
                      setCopiedTicket(true);
                      setTimeout(() => setCopiedTicket(false), 2000);
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-800 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    {copiedTicket ? 'Tersalin' : 'Salin Nomor Tiket'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTicketQuery(createdTicket.ticketNumber);
                      onNavigate('track');
                      handleTrackSearch(createdTicket.ticketNumber);
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-medium cursor-pointer"
                  >
                    Pantau Tiket Ini
                  </button>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setCreatedTicket(null)}
                className="text-sm font-medium text-emerald-800 hover:underline cursor-pointer"
              >
                + Buat Laporan Pengaduan Lainnya
              </button>
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8">
              <div className="border-b border-slate-200 pb-5 mb-6">
                <h1 className="text-2xl font-bold text-slate-900">
                  Formulir Pengaduan Masalah Lingkungan
                </h1>
                <p className="text-sm text-slate-600 mt-1">
                  Tidak perlu mendaftar akun. Cukup masukkan identitas Anda (atau pilih anonim/dirahasiakan), lengkapi lokasi peta/GPS, dan gunakan Nomor Tiket untuk memantau progres.
                </p>
              </div>

              {submitError && (
                <div className="mb-5 p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
                  {submitError}
                </div>
              )}

              <form onSubmit={handleSubmitReport} className="space-y-6">
                {/* Privasi Pelapor */}
                <div className="space-y-2">
                  <label className="block text-sm font-semibold text-slate-800">
                    Opsi Privasi Identitas Pelapor
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {[
                      {
                        value: 'public',
                        title: 'Identitas Publik',
                        desc: 'Nama dapat tampil di daftar laporan.',
                      },
                      {
                        value: 'confidential',
                        title: 'Identitas Dirahasiakan',
                        desc: 'Disembunyikan dari publik, petugas tetap bisa menghubungi.',
                      },
                      {
                        value: 'anonymous',
                        title: 'Anonim Penuh',
                        desc: 'Tanpa nama & kontak pelapor.',
                      },
                    ].map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() =>
                          setAnonymityMode(opt.value as AnonymityMode)
                        }
                        className={`text-left p-3.5 rounded-xl border transition-colors cursor-pointer ${
                          anonymityMode === opt.value
                            ? 'bg-emerald-50 border-emerald-700 text-slate-900'
                            : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <div className="text-xs font-bold flex items-center gap-1.5">
                          <Shield className="w-3.5 h-3.5 text-emerald-700" />
                          {opt.title}
                        </div>
                        <p className="text-xs text-slate-500 mt-1">{opt.desc}</p>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Reporter Identity */}
                {anonymityMode !== 'anonymous' && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Nama Pelapor *
                      </label>
                      <input
                        type="text"
                        required
                        value={reporterName}
                        onChange={(e) => setReporterName(e.target.value)}
                        placeholder="Nama lengkap Anda"
                        className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-700"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Nomor WhatsApp
                      </label>
                      <input
                        type="text"
                        value={reporterPhone}
                        onChange={(e) => setReporterPhone(e.target.value)}
                        placeholder="0812-xxxx-xxxx"
                        className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-700"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Email
                      </label>
                      <input
                        type="email"
                        value={reporterEmail}
                        onChange={(e) => setReporterEmail(e.target.value)}
                        placeholder="nama@email.id"
                        className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-700"
                      />
                    </div>
                  </div>
                )}

                {/* Category & Incident Date */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Kategori Permasalahan *
                    </label>
                    <select
                      value={categoryId}
                      onChange={(e) => setCategoryId(e.target.value)}
                      className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-emerald-700"
                    >
                      {bootstrap.categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Tanggal Kejadian *
                    </label>
                    <input
                      type="date"
                      required
                      value={incidentDate}
                      onChange={(e) => setIncidentDate(e.target.value)}
                      className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-700"
                    />
                  </div>
                </div>

                {/* Description */}
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Uraian Lengkap Kejadian *
                  </label>
                  <textarea
                    required
                    minLength={10}
                    rows={4}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Jelaskan kondisi di lapangan, perkiraan volume/dampak, serta waktu kejadian..."
                    className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-700"
                  />
                </div>

                {/* Region & Address */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Kecamatan *
                    </label>
                    <select
                      value={regionId}
                      onChange={(e) => handleRegionChange(e.target.value)}
                      className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-emerald-700"
                    >
                      {bootstrap.regions.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.kecamatan}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Kelurahan *
                    </label>
                    <select
                      value={kelurahan}
                      onChange={(e) => setKelurahan(e.target.value)}
                      className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-emerald-700"
                    >
                      {(selectedRegion?.kelurahanList || []).map((kel) => (
                        <option key={kel} value={kel}>
                          {kel}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Patokan / Alamat Detail *
                    </label>
                    <input
                      type="text"
                      required
                      value={addressDetail}
                      onChange={(e) => setAddressDetail(e.target.value)}
                      placeholder="Nama jalan, RT/RW, atau patokan"
                      className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-700"
                    />
                  </div>
                </div>

                {/* Map / GPS Picker */}
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="text-xs font-medium text-slate-700">
                      Tentukan Titik Lokasi (Klik Peta atau Gunakan GPS)
                    </label>
                    <span className="text-xs font-mono text-slate-500 tabular-nums">
                      Lat: {coords.lat.toFixed(5)} · Lng: {coords.lng.toFixed(5)}
                    </span>
                  </div>
                  <LeafletMap
                    mode="picker"
                    selectedPosition={coords}
                    onPickPosition={(lat, lng) => setCoords({ lat, lng })}
                    heightClass="h-72"
                  />
                </div>

                {/* Photo / Video Evidence Upload */}
                <div className="space-y-3">
                  <label className="block text-xs font-medium text-slate-700">
                    Unggah Foto atau Video Bukti (Maks. 4 file)
                  </label>
                  <label className="flex items-center justify-center gap-2.5 border border-dashed border-slate-300 hover:border-emerald-700 rounded-xl p-5 bg-slate-50 hover:bg-emerald-50/40 transition-colors cursor-pointer">
                    <Upload className="w-4 h-4 text-emerald-700" />
                    <span className="text-sm font-medium text-slate-700">
                      Pilih Foto (JPG/PNG) atau Video (MP4/WebM)
                    </span>
                    <input
                      type="file"
                      multiple
                      accept="image/*,video/*"
                      onChange={handleFileUpload}
                      className="hidden"
                    />
                  </label>

                  {evidences.length > 0 && (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      {evidences.map((ev, idx) => (
                        <div
                          key={idx}
                          className="relative border border-slate-200 rounded-lg overflow-hidden bg-slate-100"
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
                              className="w-full h-28 object-cover"
                            />
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              setEvidences((prev) =>
                                prev.filter((_, i) => i !== idx)
                              )
                            }
                            className="absolute top-1.5 right-1.5 p-1 rounded bg-slate-900/75 text-white hover:bg-red-700 cursor-pointer"
                            aria-label="Hapus bukti"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                          <div className="px-2 py-1 text-[11px] text-slate-600 truncate bg-white">
                            {ev.name}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="pt-2 flex justify-end">
                  <button
                    type="submit"
                    disabled={submitLoading}
                    className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-emerald-800 hover:bg-emerald-900 text-white text-sm font-medium transition-colors disabled:opacity-60 cursor-pointer"
                  >
                    <Send className="w-4 h-4" />
                    {submitLoading ? 'Mengirim Pengaduan...' : 'Kirim Pengaduan'}
                  </button>
                </div>
              </form>
            </div>
          )}
        </section>
      )}

      {/* SECTION: TRACK TICKET */}
      {section === 'track' && (
        <section className="max-w-5xl mx-auto px-4 sm:px-6 pt-6 space-y-6">
          <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-4">
            <h1 className="text-2xl font-bold text-slate-900">
              Cek Status & Riwayat Penanganan Tiket
            </h1>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleTrackSearch();
              }}
              className="flex flex-col sm:flex-row gap-3"
            >
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={ticketQuery}
                  onChange={(e) => setTicketQuery(e.target.value)}
                  placeholder="Masukkan nomor tiket (mis. DLHK-2026-0001)"
                  className="w-full pl-10 pr-4 py-2.5 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-emerald-700"
                />
              </div>
              <button
                type="submit"
                disabled={trackLoading}
                className="px-5 py-2.5 rounded-lg bg-emerald-800 hover:bg-emerald-900 text-white text-sm font-medium cursor-pointer whitespace-nowrap"
              >
                {trackLoading ? 'Mencari...' : 'Lacak Tiket'}
              </button>
            </form>

            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span>Contoh tiket:</span>
              {['DLHK-2026-0001', 'DLHK-2026-0002', 'DLHK-2026-0003', 'DLHK-2026-0005'].map(
                (t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => handleTrackSearch(t)}
                    className="font-mono text-emerald-800 hover:underline cursor-pointer"
                  >
                    {t}
                  </button>
                )
              )}
            </div>

            {trackError && (
              <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
                {trackError}
              </div>
            )}
          </div>

          {trackedReport && (
            <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-slate-200 pb-5">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span className="font-mono font-semibold text-slate-900">
                      {trackedReport.ticketNumber}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{formatDateTime(trackedReport.createdAt)}</span>
                    <span aria-hidden="true">·</span>
                    <span className={getPriorityTextClass(trackedReport.priority)}>
                      {getPriorityLabel(trackedReport.priority)}
                    </span>
                  </div>
                  <h2 className="text-xl font-bold text-slate-900">
                    {trackedReport.categoryName}
                  </h2>
                  <p className="text-sm text-slate-600">
                    {trackedReport.kecamatan} · {trackedReport.kelurahan} —{' '}
                    {trackedReport.addressDetail}
                  </p>
                </div>
                <div
                  className={`px-3 py-1.5 rounded-lg border text-xs font-semibold whitespace-nowrap self-start ${getStatusTextClass(
                    trackedReport.status
                  )}`}
                >
                  {trackedReport.status}
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-7 space-y-5">
                  <div>
                    <h3 className="text-xs font-semibold text-slate-500 mb-1.5">
                      Uraian Laporan
                    </h3>
                    <p className="text-sm text-slate-800 leading-relaxed">
                      {trackedReport.description}
                    </p>
                  </div>

                  {trackedReport.rejectionReason && (
                    <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800">
                      <span className="font-semibold block">Alasan Penolakan:</span>
                      {trackedReport.rejectionReason}
                    </div>
                  )}

                  {trackedReport.fieldNotes && (
                    <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-800">
                      <span className="font-semibold block text-xs text-slate-500 mb-1">
                        Catatan Tindak Lanjut Petugas
                      </span>
                      {trackedReport.fieldNotes}
                    </div>
                  )}

                  {/* Chronological Timeline */}
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 mb-3">
                      Riwayat Penanganan
                    </h3>
                    <div className="space-y-3 border-l border-slate-200 ml-2 pl-4">
                      {trackedReport.timeline.map((tl) => (
                        <div key={tl.id} className="relative">
                          <span className="w-2 h-2 rounded-full bg-emerald-700 absolute -left-[21px] top-1.5" />
                          <div className="text-xs text-slate-500 tabular-nums">
                            {formatDateTime(tl.timestamp)} · {tl.actorName} ({tl.actorRole})
                          </div>
                          <div className="text-sm font-medium text-slate-900 mt-0.5">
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
                </div>

                <div className="lg:col-span-5 space-y-5">
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2 text-xs">
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">Pelapor</span>
                      <span className="font-medium text-slate-900">
                        {trackedReport.reporterName}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">Bidang Penanganan</span>
                      <span className="font-medium text-slate-900 text-right">
                        {trackedReport.departmentName || 'Belum didisposisikan'}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">Tanggal Disposisi</span>
                      <span className="font-mono text-slate-900 tabular-nums text-right">
                        {getReportDispatchedAt(trackedReport)
                          ? formatDateTime(getReportDispatchedAt(trackedReport))
                          : '-'}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">Petugas Lapangan</span>
                      <span className="font-medium text-slate-900 text-right">
                        {trackedReport.assignedOfficerNames.join(', ') || '-'}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">Batas Waktu Penanganan</span>
                      <span className="font-medium text-slate-900">
                        Tanpa Batas Waktu
                      </span>
                    </div>
                  </div>

                  {/* Evidence Gallery */}
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 mb-2">
                      Dokumentasi Foto / Video ({trackedReport.evidences.length})
                    </h3>
                    {trackedReport.evidences.length === 0 ? (
                      <div className="p-4 rounded-xl border border-slate-200 text-xs text-slate-500 flex items-center gap-2">
                        <FileImage className="w-4 h-4" />
                        Tidak ada lampiran bukti.
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 gap-2.5">
                        {trackedReport.evidences.map((ev) => (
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
                                  : 'Laporan Awal'}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>

            </div>
          )}
        </section>
      )}

      {/* SECTION: PUBLIC MAP */}
      {section === 'map' && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold text-slate-900">
                Peta Sebaran Laporan Publik
              </h1>
              <p className="text-sm text-slate-600 mt-1">
                Transparansi lokasi pengaduan lingkungan yang sedang diproses dan telah diselesaikan (identitas pelapor dirahasiakan sesuai pilihan privasi).
              </p>
            </div>
            <select
              value={mapStatusFilter}
              onChange={(e) => setMapStatusFilter(e.target.value)}
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              <option value="all">Semua Status ({bootstrap.publicReports.length})</option>
              <option value="Menunggu Verifikasi">Menunggu Verifikasi</option>
              <option value="Didisposisikan">Didisposisikan</option>
              <option value="Sedang Ditangani">Sedang Ditangani</option>
              <option value="Selesai">Selesai</option>
            </select>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-8">
              <LeafletMap
                mode="distribution"
                reports={filteredPublicReports}
                onSelectReport={(r) => setMapSelectedReport(r)}
                heightClass="h-[460px]"
              />
            </div>
            <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-4 space-y-3 max-h-[460px] overflow-y-auto">
              <h2 className="text-sm font-bold text-slate-900">
                {mapSelectedReport
                  ? `Detail ${mapSelectedReport.ticketNumber}`
                  : `Daftar Laporan (${filteredPublicReports.length})`}
              </h2>

              {mapSelectedReport && (
                <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 space-y-2 text-xs">
                  <div className="flex justify-between">
                    <span className="font-mono font-bold text-slate-900">
                      {mapSelectedReport.ticketNumber}
                    </span>
                    <span className="font-semibold text-emerald-800">
                      {mapSelectedReport.status}
                    </span>
                  </div>
                  <p className="font-semibold text-slate-900">
                    {mapSelectedReport.categoryName}
                  </p>
                  <p className="text-slate-700">{mapSelectedReport.description}</p>
                  <p className="text-slate-500">
                    {mapSelectedReport.kecamatan} · {mapSelectedReport.kelurahan}
                  </p>
                  <div className="flex gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        onNavigate('track');
                        handleTrackSearch(mapSelectedReport.ticketNumber);
                      }}
                      className="text-emerald-800 font-semibold hover:underline cursor-pointer"
                    >
                      Lihat Lini Masa →
                    </button>
                    <button
                      type="button"
                      onClick={() => setMapSelectedReport(null)}
                      className="text-slate-500 hover:underline cursor-pointer"
                    >
                      Tutup
                    </button>
                  </div>
                </div>
              )}

              <div className="divide-y divide-slate-200">
                {filteredPublicReports.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setMapSelectedReport(r)}
                    className="w-full text-left py-3 hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-mono font-semibold text-slate-900">
                        {r.ticketNumber}
                      </span>
                      <span className="text-slate-600">{r.status}</span>
                    </div>
                    <p className="text-xs font-medium text-slate-800 mt-1 truncate">
                      {r.categoryName}
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                      {r.kecamatan} · {r.kelurahan}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* SECTION: FAQ & KONTAK */}
      {section === 'faq' && (
        <section className="max-w-5xl mx-auto px-4 sm:px-6 pt-6 space-y-6">
          <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-4">
            <h1 className="text-2xl font-bold text-slate-900">
              Pusat Bantuan, Alur Layanan & Kontak Resmi
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              {bootstrap.siteContent.profileText}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-slate-200 text-sm">
              <div>
                <span className="text-xs text-slate-500 block">Telepon Kantor</span>
                <span className="font-semibold text-slate-900">
                  {bootstrap.siteContent.contactPhone}
                </span>
              </div>
              <div>
                <span className="text-xs text-slate-500 block">Email & Alamat</span>
                <span className="font-semibold text-slate-900">
                  {bootstrap.siteContent.contactEmail} · {bootstrap.siteContent.officeAddress}
                </span>
              </div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8">
            <h2 className="text-lg font-bold text-slate-900 mb-4">
              Daftar Pertanyaan Umum (FAQ)
            </h2>
            <div className="divide-y divide-slate-200">
              {bootstrap.siteContent.faqs.map((faq) => (
                <div key={faq.id} className="py-4 first:pt-0 last:pb-0">
                  <h3 className="text-sm font-semibold text-slate-900">
                    {faq.question}
                  </h3>
                  <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
                    {faq.answer}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
