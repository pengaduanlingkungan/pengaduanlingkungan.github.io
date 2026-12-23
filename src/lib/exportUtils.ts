import ExcelJS from 'exceljs';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { AnalyticsSummary, Report } from '../types.ts';
import {
  formatDateShort,
  getPriorityLabel,
  getReportDispatchedAt,
} from './format.ts';

export async function exportReportsToExcel(
  reports: Report[],
  filenamePrefix = 'rekap-pengaduan-dlhk',
  analytics?: AnalyticsSummary
) {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'DLHK Care';
  wb.created = new Date();

  const detailSheet = wb.addWorksheet('Daftar Laporan');
  detailSheet.columns = [
    { header: 'No', key: 'no', width: 6 },
    { header: 'Nomor Tiket', key: 'ticket', width: 18 },
    { header: 'Tanggal Lapor', key: 'created', width: 15 },
    { header: 'Tanggal Kejadian', key: 'incident', width: 15 },
    { header: 'Pelapor', key: 'reporter', width: 22 },
    { header: 'Kategori', key: 'category', width: 32 },
    { header: 'Kecamatan', key: 'kecamatan', width: 24 },
    { header: 'Kelurahan', key: 'kelurahan', width: 18 },
    { header: 'Alamat Detail', key: 'address', width: 34 },
    { header: 'Bidang', key: 'department', width: 32 },
    { header: 'Tanggal Disposisi', key: 'dispatched', width: 16 },
    { header: 'Prioritas', key: 'priority', width: 18 },
    { header: 'Batas Waktu', key: 'deadline', width: 20 },
    { header: 'Status', key: 'status', width: 20 },
    { header: 'Petugas Lapangan', key: 'officers', width: 26 },
  ];

  reports.forEach((r, idx) => {
    const dispatchedAt = getReportDispatchedAt(r);
    detailSheet.addRow({
      no: idx + 1,
      ticket: r.ticketNumber,
      created: formatDateShort(r.createdAt),
      incident: r.incidentDate,
      reporter: r.reporterName,
      category: r.categoryName,
      kecamatan: r.kecamatan,
      kelurahan: r.kelurahan,
      address: r.addressDetail,
      department: r.departmentName || '-',
      dispatched: dispatchedAt ? formatDateShort(dispatchedAt) : '-',
      priority: getPriorityLabel(r.priority),
      deadline: 'Tanpa Batas Waktu',
      status: r.status,
      officers: r.assignedOfficerNames.join(', ') || '-',
    });
  });

  if (analytics) {
    const summarySheet = wb.addWorksheet('Ringkasan Eksekutif');
    summarySheet.columns = [
      { header: 'Indikator', key: 'label', width: 34 },
      { header: 'Nilai', key: 'value', width: 20 },
    ];
    summarySheet.addRows([
      { label: 'Total Laporan', value: analytics.totalReports },
      { label: 'Laporan Selesai', value: analytics.completedReports },
      { label: 'Dalam Penanganan', value: analytics.inProgressReports },
      { label: 'Menunggu Verifikasi', value: analytics.pendingVerification },
      { label: 'Laporan Darurat Aktif', value: analytics.urgentOrEmergency },
      { label: 'Rata-rata Penyelesaian (Jam)', value: analytics.avgResolutionHours },
    ]);

    const deptSheet = wb.addWorksheet('Kinerja Bidang');
    deptSheet.columns = [
      { header: 'Bidang', key: 'dept', width: 26 },
      { header: 'Total Disposisi', key: 'total', width: 16 },
      { header: 'Selesai', key: 'completed', width: 12 },
      { header: 'Dalam Proses', key: 'inProgress', width: 14 },
      { header: 'Laporan Darurat', key: 'urgentCount', width: 16 },
      { header: 'Rata-rata Jam', key: 'avgHours', width: 16 },
    ];
    analytics.departmentPerformance.forEach((d) => {
      deptSheet.addRow({
        dept: d.departmentName,
        total: d.total,
        completed: d.completed,
        inProgress: d.inProgress,
        urgentCount: d.urgentCount,
        avgHours: d.avgHours,
      });
    });
  }

  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const stamp = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `${filenamePrefix}-${stamp}.xlsx`;
  a.click();
  URL.revokeObjectURL(url);
}

export function exportReportsToPDF(
  reports: Report[],
  title = 'Rekapitulasi Laporan Pengaduan DLHK',
  analytics?: AnalyticsSummary
) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });

  doc.setFontSize(14);
  doc.text('DINAS LINGKUNGAN HIDUP DAN KEBERSIHAN KAB. SIDOARJO', 14, 15);
  doc.setFontSize(11);
  doc.text(title, 14, 21);
  doc.setFontSize(9);
  doc.setTextColor(100);
  doc.text(
    `Dicetak pada: ${formatDateShort(new Date().toISOString())} · Total Data: ${reports.length} laporan`,
    14,
    26
  );

  let startY = 32;

  if (analytics) {
    autoTable(doc, {
      startY,
      head: [
        [
          'Total',
          'Selesai',
          'Diproses',
          'Laporan Darurat',
          'Rata2 Jam',
        ],
      ],
      body: [
        [
          String(analytics.totalReports),
          String(analytics.completedReports),
          String(analytics.inProgressReports),
          String(analytics.urgentOrEmergency),
          `${analytics.avgResolutionHours} jam`,
        ],
      ],
      styles: { fontSize: 8 },
      headStyles: { fillColor: [20, 83, 45] },
    });
    startY = (doc as any).lastAutoTable.finalY + 8;
  }

  autoTable(doc, {
    startY,
    head: [
      [
        'No Tiket',
        'Tgl Lapor',
        'Tgl Disposisi',
        'Kategori',
        'Wilayah',
        'Bidang',
        'Prioritas',
        'Status',
        'Petugas',
      ],
    ],
    body: reports.map((r) => {
      const dispatchedAt = getReportDispatchedAt(r);
      return [
        r.ticketNumber,
        formatDateShort(r.createdAt),
        dispatchedAt ? formatDateShort(dispatchedAt) : '-',
        r.categoryName,
        `${r.kecamatan.replace('Kecamatan ', '')}, ${r.kelurahan}`,
        r.departmentName ? r.departmentName.replace('Bidang ', '') : '-',
        getPriorityLabel(r.priority),
        r.status,
        r.assignedOfficerNames.join(', ') || '-',
      ];
    }),
    styles: { fontSize: 7.5, cellPadding: 2 },
    headStyles: { fillColor: [20, 83, 45] },
  });

  const stamp = new Date().toISOString().slice(0, 10);
  doc.save(`laporan-dlhk-${stamp}.pdf`);
}
