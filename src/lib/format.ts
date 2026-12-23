import type { PriorityLevel, Report, ReportStatus, UserRole } from '../types.ts';

export function formatDateTime(iso?: string): string {
  if (!iso) return '-';
  try {
    return new Intl.DateTimeFormat('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function formatDateShort(iso?: string): string {
  if (!iso) return '-';
  try {
    return new Intl.DateTimeFormat('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function getReportDispatchedAt(report: Report): string | undefined {
  if (report.dispatchedAt) return report.dispatchedAt;
  const dispatchEvents = report.timeline.filter(
    (tl) => tl.statusTo === 'Didisposisikan'
  );
  if (dispatchEvents.length > 0) {
    return dispatchEvents[dispatchEvents.length - 1].timestamp;
  }
  return undefined;
}

export function getStatusTextClass(status: ReportStatus): string {
  switch (status) {
    case 'Selesai':
      return 'text-emerald-700 bg-emerald-50 border-emerald-200';
    case 'Menunggu Persetujuan':
      return 'text-teal-700 bg-teal-50 border-teal-200';
    case 'Sedang Ditangani':
    case 'Dalam Perjalanan':
      return 'text-sky-700 bg-sky-50 border-sky-200';
    case 'Didisposisikan':
    case 'Terverifikasi':
      return 'text-indigo-700 bg-indigo-50 border-indigo-200';
    case 'Kendala':
    case 'Ditolak':
      return 'text-red-700 bg-red-50 border-red-200';
    case 'Duplikat':
      return 'text-slate-600 bg-slate-100 border-slate-200';
    default:
      return 'text-amber-700 bg-amber-50 border-amber-200';
  }
}

export function getPriorityLabel(priority: PriorityLevel | string): string {
  return priority === 'Darurat' ? 'Darurat' : 'Tanpa Batas Waktu';
}

export function getPriorityTextClass(priority: PriorityLevel | string): string {
  if (priority === 'Darurat') {
    return 'text-red-700 font-semibold';
  }
  return 'text-slate-600 font-medium';
}

export function getRoleLabel(role: UserRole): string {
  switch (role) {
    case 'admin':
      return 'Admin / Operator';
    case 'kabid':
      return 'Kepala Bidang';
    case 'petugas':
      return 'Petugas Lapangan';
    case 'kadis':
      return 'Kepala Dinas';
    case 'super_admin':
      return 'Super Admin';
    default:
      return 'Masyarakat';
  }
}

export function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Gagal membaca file.'));
    reader.readAsDataURL(file);
  });
}
