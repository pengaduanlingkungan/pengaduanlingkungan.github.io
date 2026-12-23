import { Router, type Request, type Response, type NextFunction } from 'express';
import {
  appendAudit,
  getDb,
  hashPassword,
  replaceDb,
  sanitizeUser,
  saveDb,
  signToken,
  verifyPassword,
  verifyToken,
  type DatabaseState,
  type StoredUser,
} from './db.ts';
import type {
  AnalyticsSummary,
  AnonymityMode,
  EvidenceItem,
  PriorityLevel,
  Report,
  ReportStatus,
  UserRole,
} from '../src/types.ts';

interface AuthedRequest extends Request {
  authUser?: StoredUser;
}

function getBearerUser(req: Request): StoredUser | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  const payload = verifyToken(token);
  if (!payload) return null;
  const db = getDb();
  const user = db.users.find((u) => u.id === payload.userId && u.active);
  return user || null;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const user = getBearerUser(req);
  if (!user) {
    res.status(401).json({ error: 'Sesi tidak valid atau telah berakhir. Silakan login kembali.' });
    return;
  }
  req.authUser = user;
  next();
}

function requireRole(...roles: UserRole[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction): void => {
    if (!req.authUser) {
      res.status(401).json({ error: 'Autentikasi diperlukan.' });
      return;
    }
    if (!roles.includes(req.authUser.role)) {
      res.status(403).json({ error: 'Anda tidak memiliki hak akses untuk tindakan ini.' });
      return;
    }
    next();
  };
}

function maskReportForPublic(report: Report): Report {
  const isHidden =
    report.anonymityMode === 'anonymous' || report.anonymityMode === 'confidential';
  return {
    ...report,
    reporterName:
      report.anonymityMode === 'anonymous'
        ? 'Anonim'
        : report.anonymityMode === 'confidential'
        ? 'Identitas Dirahasiakan'
        : report.reporterName,
    reporterContact: isHidden ? 'Terlindungi' : report.reporterContact,
    reporterEmail: isHidden ? undefined : report.reporterEmail,
    reporterPhone: isHidden ? undefined : report.reporterPhone,
  };
}

export function createApiRouter(): Router {
  const router = Router();

  // 1. Public Bootstrap (no auth required)
  router.get('/bootstrap', (_req, res) => {
    const db = getDb();
    const validReports = db.reports.filter(
      (r) => r.status !== 'Ditolak' && r.status !== 'Duplikat'
    );
    const completed = validReports.filter((r) => r.status === 'Selesai');

    res.json({
      needsSetup: !db.staffClaimed,
      categories: db.categories.filter((c) => c.active),
      departments: db.departments,
      regions: db.regions,
      siteContent: db.siteContent,
      publicReports: db.reports
        .filter((r) => r.status !== 'Ditolak')
        .map(maskReportForPublic),
      publicStats: {
        total: validReports.length,
        completed: completed.length,
        inProgress: validReports.length - completed.length,
      },
    });
  });

  // 2. First-run Staff Portal Activation (locks once claimed)
  router.post('/auth/setup-staff', (req, res) => {
    const db = getDb();
    if (db.staffClaimed) {
      res.status(409).json({ error: 'Portal staf sudah diaktifkan sebelumnya.' });
      return;
    }
    const password = String(req.body?.password || '').trim();
    const initialNip = String(req.body?.nip || '198804152014032001')
      .replace(/\s+/g, '')
      .trim();
    if (password.length < 6) {
      res.status(400).json({ error: 'Kata sandi minimal 6 karakter.' });
      return;
    }

    for (const u of db.users) {
      if (!u.passwordHash) {
        u.passwordHash = hashPassword(password);
      }
    }
    db.staffClaimed = true;

    const targetUser =
      db.users.find((u) => u.nip === initialNip && u.active) ||
      db.users.find((u) => u.role === 'admin' && u.active) ||
      db.users[0];

    appendAudit(
      db,
      { id: targetUser.id, name: targetUser.name, role: targetUser.role },
      'AKTIVASI_PORTAL_STAF',
      'Sistem Autentikasi',
      'Kata sandi awal akun staf berhasil diaktifkan.'
    );
    saveDb(db);

    const token = signToken(targetUser.id, targetUser.role);
    res.json({ token, user: sanitizeUser(targetUser), needsSetup: false });
  });

  // 3. Staff Login (NIP + Password)
  router.post('/auth/login', (req, res) => {
    const db = getDb();
    const nip = String(req.body?.nip || '').replace(/\s+/g, '').trim();
    const password = String(req.body?.password || '');
    const user = db.users.find((u) => u.nip === nip);

    if (!user || user.role === 'masyarakat') {
      res.status(401).json({ error: 'NIP atau kata sandi salah.' });
      return;
    }
    if (!user.active) {
      res.status(403).json({ error: 'Akun Anda dinonaktifkan. Hubungi Super Admin.' });
      return;
    }
    if (!user.passwordHash) {
      res.status(403).json({ error: 'Akun staf belum diaktifkan. Silakan buat sandi awal terlebih dahulu.' });
      return;
    }
    if (!verifyPassword(password, user.passwordHash)) {
      res.status(401).json({ error: 'NIP atau kata sandi salah.' });
      return;
    }

    const token = signToken(user.id, user.role);
    res.json({ token, user: sanitizeUser(user) });
  });

  router.get('/auth/me', requireAuth, (req: AuthedRequest, res) => {
    res.json({ user: sanitizeUser(req.authUser!) });
  });

  // 5. Public Submit Report (optional auth)
  router.post('/reports', (req, res) => {
    const db = getDb();
    const actorUser = getBearerUser(req);
    const body = req.body || {};

    const anonymityMode: AnonymityMode = ['public', 'confidential', 'anonymous'].includes(
      body.anonymityMode
    )
      ? body.anonymityMode
      : 'public';

    const category = db.categories.find((c) => c.id === body.categoryId);
    const region = db.regions.find((r) => r.id === body.regionId);
    const description = String(body.description || '').trim();
    const incidentDate = String(body.incidentDate || new Date().toISOString().slice(0, 10));
    const addressDetail = String(body.addressDetail || '').trim();

    if (!category || !region || description.length < 10) {
      res.status(400).json({
        error: 'Kategori, wilayah, dan uraian laporan (min. 10 karakter) wajib diisi.',
      });
      return;
    }

    const rawName = String(body.reporterName || '').trim();
    const rawEmail = String(body.reporterEmail || '').trim();
    const rawPhone = String(body.reporterPhone || '').trim();

    if (anonymityMode !== 'anonymous' && !rawName) {
      res.status(400).json({ error: 'Nama pelapor wajib diisi kecuali memilih Anonim.' });
      return;
    }

    db.ticketSequence += 1;
    const seqStr = String(db.ticketSequence).padStart(4, '0');
    const ticketNumber = `DLHK-2026-${seqStr}`;
    const now = new Date().toISOString();

    const evidencesInput = Array.isArray(body.evidences) ? body.evidences.slice(0, 4) : [];
    const evidences: EvidenceItem[] = evidencesInput
      .filter((e: any) => e && typeof e.url === 'string' && e.url.length > 0)
      .map((e: any, idx: number) => ({
        id: `ev-${Date.now()}-${idx}`,
        type: e.type === 'video' ? 'video' : 'image',
        url: String(e.url),
        name: String(e.name || `bukti_${idx + 1}`).slice(0, 80),
        stage: 'initial',
        uploadedAt: now,
        uploadedBy: anonymityMode === 'anonymous' ? 'Anonim' : rawName,
      }));

    const lat = Number.isFinite(Number(body.lat)) ? Number(body.lat) : region.lat;
    const lng = Number.isFinite(Number(body.lng)) ? Number(body.lng) : region.lng;

    const reporterDisplayName =
      anonymityMode === 'anonymous'
        ? 'Anonim'
        : anonymityMode === 'confidential'
        ? rawName || 'Pelapor Dirahasiakan'
        : rawName;

    const contactSummary =
      anonymityMode === 'anonymous'
        ? 'Tidak dicantumkan (Anonim)'
        : [rawPhone, rawEmail].filter(Boolean).join(' / ') || 'Tidak dicantumkan';

    const newReport: Report = {
      id: `rep-${Date.now()}`,
      ticketNumber,
      citizenUserId: actorUser?.id,
      reporterName: reporterDisplayName,
      reporterContact: contactSummary,
      reporterEmail: anonymityMode === 'anonymous' ? undefined : rawEmail || undefined,
      reporterPhone: anonymityMode === 'anonymous' ? undefined : rawPhone || undefined,
      notificationChannel: 'whatsapp',
      anonymityMode,
      categoryId: category.id,
      categoryName: category.name,
      regionId: region.id,
      kecamatan: region.kecamatan,
      kelurahan: String(body.kelurahan || region.kelurahanList[0] || '-'),
      addressDetail: addressDetail || region.kecamatan,
      lat,
      lng,
      incidentDate,
      description,
      status: 'Menunggu Verifikasi',
      priority: 'Normal',
      assignedOfficerIds: [],
      assignedOfficerNames: [],
      officerAccepted: false,
      createdAt: now,
      updatedAt: now,
      evidences,
      timeline: [
        {
          id: `tl-${Date.now()}`,
          timestamp: now,
          actorName:
            anonymityMode === 'anonymous'
              ? 'Anonim'
              : anonymityMode === 'confidential'
              ? 'Identitas Dirahasiakan'
              : rawName,
          actorRole: 'Masyarakat',
          action: 'Laporan dikirim dan nomor tiket diterbitkan',
          statusTo: 'Menunggu Verifikasi',
        },
      ],
      notifications: [],
    };

    db.reports.unshift(newReport);
    appendAudit(
      db,
      {
        id: actorUser?.id || 'public',
        name: anonymityMode === 'anonymous' ? 'Anonim' : rawName,
        role: 'masyarakat',
      },
      'BUAT_LAPORAN',
      ticketNumber,
      `Laporan baru kategori ${category.name} di ${region.kecamatan}.`
    );
    saveDb(db);

    res.status(201).json({ report: maskReportForPublic(newReport) });
  });

  // 6. Track Report by Ticket Number (Public)
  router.get('/reports/track/:ticketNumber', (req, res) => {
    const db = getDb();
    const ticket = req.params.ticketNumber.trim().toUpperCase();
    const report = db.reports.find((r) => r.ticketNumber.toUpperCase() === ticket);
    if (!report) {
      res.status(404).json({ error: `Nomor tiket ${ticket} tidak ditemukan.` });
      return;
    }
    res.json({ report: maskReportForPublic(report) });
  });

  // 7. Authenticated Role-Scoped Report Listing
  router.get('/reports', requireAuth, (req: AuthedRequest, res) => {
    const db = getDb();
    const user = req.authUser!;
    let list: Report[] = [];

    if (user.role === 'masyarakat') {
      list = db.reports.filter((r) => r.citizenUserId === user.id);
    } else if (user.role === 'kabid') {
      list = db.reports.filter((r) => r.departmentId === user.departmentId);
    } else if (user.role === 'petugas') {
      list = db.reports.filter((r) => r.assignedOfficerIds.includes(user.id));
    } else {
      // admin, kadis, super_admin
      list = db.reports;
    }

    // Mask confidential identity from public only; Admin/Kabid/Petugas can see contact for follow-up except full anonymous
    const sanitized = list.map((r) =>
      r.anonymityMode === 'anonymous' ? maskReportForPublic(r) : r
    );

    const officers = db.users
      .filter((u) => u.role === 'petugas' && u.active)
      .map(sanitizeUser);

    res.json({ reports: sanitized, officers });
  });

  // 9. Admin / Operator Actions
  router.patch(
    '/reports/:id/admin',
    requireAuth,
    requireRole('admin', 'super_admin'),
    (req: AuthedRequest, res) => {
      const db = getDb();
      const user = req.authUser!;
      const report = db.reports.find((r) => r.id === req.params.id);
      if (!report) {
        res.status(404).json({ error: 'Laporan tidak ditemukan.' });
        return;
      }

      const { actionType, priority, departmentId, rejectionReason, duplicateOfTicketNumber } =
        req.body || {};
      const now = new Date().toISOString();

      const canPreDispatchAction =
        report.status === 'Menunggu Verifikasi' || report.status === 'Terverifikasi';
      const canDispatch = canPreDispatchAction || report.status === 'Didisposisikan';

      if (actionType === 'verify') {
        if (report.status !== 'Menunggu Verifikasi') {
          res.status(400).json({
            error: `Laporan berstatus "${report.status}" tidak dapat diverifikasi ulang.`,
          });
          return;
        }
        if (priority !== undefined) {
          report.priority = priority === 'Darurat' ? 'Darurat' : 'Normal';
        }
        report.status = 'Terverifikasi';
        report.updatedAt = now;
        const prioLabel =
          report.priority === 'Darurat'
            ? 'Darurat · Tanpa Batas Waktu'
            : 'Tanpa Batas Waktu';
        report.timeline.push({
          id: `tl-${Date.now()}`,
          timestamp: now,
          actorName: user.name,
          actorRole: 'Admin Operator',
          action: `Laporan diverifikasi kelengkapannya (${prioLabel})`,
          statusTo: 'Terverifikasi',
        });
        appendAudit(db, user, 'VERIFIKASI_LAPORAN', report.ticketNumber, prioLabel);
      } else if (actionType === 'dispatch') {
        if (!canDispatch) {
          res.status(400).json({
            error: `Laporan berstatus "${report.status}" sudah ditangani atau selesai dan tidak dapat didisposisikan lagi.`,
          });
          return;
        }
        const dept = db.departments.find((d) => d.id === departmentId);
        if (!dept) {
          res.status(400).json({ error: 'Bidang tujuan wajib dipilih.' });
          return;
        }
        const isRedispatch = report.status === 'Didisposisikan';
        const deptChanged = report.departmentId && report.departmentId !== dept.id;
        if (priority !== undefined) {
          report.priority = priority === 'Darurat' ? 'Darurat' : 'Normal';
        }

        report.departmentId = dept.id;
        report.departmentName = dept.name;
        if (deptChanged) {
          report.assignedOfficerIds = [];
          report.assignedOfficerNames = [];
          report.officerAccepted = false;
          report.officerAcceptedAt = undefined;
        }
        report.status = 'Didisposisikan';
        report.dispatchedAt = now;
        report.updatedAt = now;
        const prioLabel =
          report.priority === 'Darurat'
            ? 'Darurat · Tanpa Batas Waktu'
            : 'Tanpa Batas Waktu';
        report.timeline.push({
          id: `tl-${Date.now()}`,
          timestamp: now,
          actorName: user.name,
          actorRole: 'Admin Operator',
          action: isRedispatch
            ? `Didisposisikan ulang ke ${dept.name} (${prioLabel})`
            : `Didisposisikan ke ${dept.name} (${prioLabel})`,
          statusTo: 'Didisposisikan',
          note: 'Penanganan dilakukan tanpa batas waktu.',
        });
        appendAudit(
          db,
          user,
          isRedispatch ? 'DISPOSISI_ULANG_OPERATOR' : 'DISPOSISI_LAPORAN',
          report.ticketNumber,
          `Ke ${dept.name}`
        );
      } else if (actionType === 'reject') {
        if (!canPreDispatchAction) {
          res.status(400).json({
            error: `Laporan berstatus "${report.status}" tidak dapat ditolak lagi.`,
          });
          return;
        }
        const reason = String(rejectionReason || '').trim();
        if (!reason) {
          res.status(400).json({ error: 'Alasan penolakan wajib diisi.' });
          return;
        }
        report.status = 'Ditolak';
        report.rejectionReason = reason;
        report.updatedAt = now;
        report.timeline.push({
          id: `tl-${Date.now()}`,
          timestamp: now,
          actorName: user.name,
          actorRole: 'Admin Operator',
          action: 'Laporan ditolak (tidak relevan / tidak valid)',
          statusTo: 'Ditolak',
          note: reason,
        });
        appendAudit(db, user, 'TOLAK_LAPORAN', report.ticketNumber, reason);
      } else if (actionType === 'duplicate') {
        if (!canPreDispatchAction) {
          res.status(400).json({
            error: `Laporan berstatus "${report.status}" tidak dapat digabung sebagai duplikat lagi.`,
          });
          return;
        }
        const targetTicket = String(duplicateOfTicketNumber || '').trim().toUpperCase();
        const parent = db.reports.find(
          (r) => r.ticketNumber.toUpperCase() === targetTicket && r.id !== report.id
        );
        if (!parent) {
          res.status(400).json({ error: 'Nomor tiket induk yang valid wajib dipilih.' });
          return;
        }
        report.status = 'Duplikat';
        report.duplicateOfTicketNumber = parent.ticketNumber;
        report.updatedAt = now;
        report.timeline.push({
          id: `tl-${Date.now()}`,
          timestamp: now,
          actorName: user.name,
          actorRole: 'Admin Operator',
          action: `Ditandai duplikat & digabungkan ke ${parent.ticketNumber}`,
          statusTo: 'Duplikat',
        });
        parent.timeline.push({
          id: `tl-${Date.now()}-p`,
          timestamp: now,
          actorName: user.name,
          actorRole: 'Admin Operator',
          action: `Laporan ${report.ticketNumber} digabungkan sebagai duplikat ke tiket ini`,
        });
        appendAudit(db, user, 'GABUNG_DUPLIKAT', report.ticketNumber, `Digabung ke ${parent.ticketNumber}`);
      } else if (actionType === 'priority') {
        if (!canDispatch) {
          res.status(400).json({
            error: `Prioritas laporan berstatus "${report.status}" sudah terkunci.`,
          });
          return;
        }
        if (!['Normal', 'Darurat'].includes(priority)) {
          res.status(400).json({ error: 'Prioritas tidak valid.' });
          return;
        }
        report.priority = priority as PriorityLevel;
        report.updatedAt = now;
        const prioLabel =
          report.priority === 'Darurat' ? 'Darurat' : 'Tanpa Batas Waktu';
        report.timeline.push({
          id: `tl-${Date.now()}`,
          timestamp: now,
          actorName: user.name,
          actorRole: 'Admin Operator',
          action: `Status prioritas diperbarui menjadi ${prioLabel}`,
        });
        appendAudit(db, user, 'UBAH_PRIORITAS', report.ticketNumber, `Prioritas: ${prioLabel}`);
      } else {
        res.status(400).json({ error: 'Aksi operator tidak dikenali.' });
        return;
      }

      saveDb(db);
      res.json({ report });
    }
  );

  // 10. Kepala Bidang Actions
  router.patch(
    '/reports/:id/kabid',
    requireAuth,
    requireRole('kabid', 'super_admin'),
    (req: AuthedRequest, res) => {
      const db = getDb();
      const user = req.authUser!;
      const report = db.reports.find((r) => r.id === req.params.id);
      if (!report) {
        res.status(404).json({ error: 'Laporan tidak ditemukan.' });
        return;
      }
      if (user.role === 'kabid' && report.departmentId !== user.departmentId) {
        res.status(403).json({ error: 'Laporan ini bukan kewenangan bidang Anda.' });
        return;
      }

      const { actionType, officerIds, targetDepartmentId, note } = req.body || {};
      const now = new Date().toISOString();

      if (actionType === 'assign') {
        const ids = Array.isArray(officerIds) ? (officerIds as string[]) : [];
        const officers = db.users.filter(
          (u) => ids.includes(u.id) && u.role === 'petugas' && u.active
        );
        if (officers.length === 0) {
          res.status(400).json({ error: 'Pilih minimal satu petugas lapangan.' });
          return;
        }
        report.assignedOfficerIds = officers.map((o) => o.id);
        report.assignedOfficerNames = officers.map((o) => o.name);
        report.officerAccepted = false;
        report.officerAcceptedAt = undefined;
        report.updatedAt = now;
        report.timeline.push({
          id: `tl-${Date.now()}`,
          timestamp: now,
          actorName: user.name,
          actorRole: 'Kepala Bidang',
          action: `Menugaskan petugas: ${report.assignedOfficerNames.join(', ')}`,
          note: note ? String(note) : undefined,
        });
        appendAudit(
          db,
          user,
          'TUGASKAN_PETUGAS',
          report.ticketNumber,
          `Petugas: ${report.assignedOfficerNames.join(', ')}`
        );
      } else if (actionType === 'approve') {
        report.status = 'Selesai';
        report.completedAt = now;
        report.updatedAt = now;
        report.timeline.push({
          id: `tl-${Date.now()}`,
          timestamp: now,
          actorName: user.name,
          actorRole: 'Kepala Bidang',
          action: 'Memeriksa & menyetujui hasil tindak lanjut petugas. Laporan Selesai.',
          statusTo: 'Selesai',
          note: note ? String(note) : undefined,
        });
        appendAudit(db, user, 'SETUJUI_HASIL_LAPANGAN', report.ticketNumber, 'Disetujui & Selesai');
      } else if (actionType === 'rework') {
        report.status = 'Sedang Ditangani';
        report.updatedAt = now;
        report.timeline.push({
          id: `tl-${Date.now()}`,
          timestamp: now,
          actorName: user.name,
          actorRole: 'Kepala Bidang',
          action: 'Meminta petugas melakukan perbaikan ulang di lapangan',
          statusTo: 'Sedang Ditangani',
          note: String(note || 'Hasil foto/tindak lanjut belum memenuhi standar.'),
        });
        appendAudit(db, user, 'MINTA_PERBAIKAN_ULANG', report.ticketNumber, String(note || ''));
      } else if (actionType === 'reassign_department') {
        if (!targetDepartmentId) {
          // Return to Admin Operator
          report.departmentId = undefined;
          report.departmentName = undefined;
          report.dispatchedAt = undefined;
          report.assignedOfficerIds = [];
          report.assignedOfficerNames = [];
          report.status = 'Terverifikasi';
          report.updatedAt = now;
          report.timeline.push({
            id: `tl-${Date.now()}`,
            timestamp: now,
            actorName: user.name,
            actorRole: 'Kepala Bidang',
            action: 'Mengembalikan laporan ke Admin Operator (salah bidang)',
            statusTo: 'Terverifikasi',
            note: String(note || 'Bukan kewenangan bidang.'),
          });
          appendAudit(db, user, 'KEMBALIKAN_DISPOSISI', report.ticketNumber, String(note || ''));
        } else {
          const dept = db.departments.find((d) => d.id === targetDepartmentId);
          if (!dept) {
            res.status(400).json({ error: 'Bidang tujuan tidak ditemukan.' });
            return;
          }
          report.departmentId = dept.id;
          report.departmentName = dept.name;
          report.dispatchedAt = now;
          report.assignedOfficerIds = [];
          report.assignedOfficerNames = [];
          report.officerAccepted = false;
          report.status = 'Didisposisikan';
          report.updatedAt = now;
          report.timeline.push({
            id: `tl-${Date.now()}`,
            timestamp: now,
            actorName: user.name,
            actorRole: 'Kepala Bidang',
            action: `Mendisposisikan ulang ke ${dept.name}`,
            statusTo: 'Didisposisikan',
            note: String(note || 'Dialihkan ke bidang yang sesuai.'),
          });
          appendAudit(db, user, 'DISPOSISI_ULANG_BIDANG', report.ticketNumber, `Ke ${dept.name}`);
        }
      } else {
        res.status(400).json({ error: 'Aksi kepala bidang tidak valid.' });
        return;
      }

      saveDb(db);
      res.json({ report });
    }
  );

  // 11. Petugas Lapangan Actions
  router.patch(
    '/reports/:id/petugas',
    requireAuth,
    requireRole('petugas', 'super_admin'),
    (req: AuthedRequest, res) => {
      const db = getDb();
      const user = req.authUser!;
      const report = db.reports.find((r) => r.id === req.params.id);
      if (!report) {
        res.status(404).json({ error: 'Tugas tidak ditemukan.' });
        return;
      }
      if (user.role === 'petugas' && !report.assignedOfficerIds.includes(user.id)) {
        res.status(403).json({ error: 'Tugas ini tidak ditugaskan kepada Anda.' });
        return;
      }

      const { actionType, status, fieldNotes, fieldObstacle, beforePhoto, afterPhoto } =
        req.body || {};
      const now = new Date().toISOString();

      if (actionType === 'accept') {
        report.officerAccepted = true;
        report.officerAcceptedAt = now;
        report.updatedAt = now;
        report.timeline.push({
          id: `tl-${Date.now()}`,
          timestamp: now,
          actorName: user.name,
          actorRole: 'Petugas Lapangan',
          action: 'Mengonfirmasi menerima tugas lapangan',
        });
        appendAudit(db, user, 'TERIMA_TUGAS', report.ticketNumber, 'Petugas menerima tugas.');
      } else if (actionType === 'update_progress') {
        const allowed: ReportStatus[] = [
          'Dalam Perjalanan',
          'Sedang Ditangani',
          'Kendala',
          'Menunggu Persetujuan',
        ];
        if (status && allowed.includes(status)) {
          report.status = status;
        }
        if (typeof fieldNotes === 'string') {
          report.fieldNotes = fieldNotes.trim();
        }
        if (typeof fieldObstacle === 'string') {
          report.fieldObstacle = fieldObstacle.trim();
        }
        if (beforePhoto && typeof beforePhoto.url === 'string') {
          report.evidences.push({
            id: `ev-${Date.now()}-b`,
            type: 'image',
            url: beforePhoto.url,
            name: String(beforePhoto.name || 'foto_sebelum.jpg'),
            stage: 'before',
            uploadedAt: now,
            uploadedBy: user.name,
          });
        }
        if (afterPhoto && typeof afterPhoto.url === 'string') {
          report.evidences.push({
            id: `ev-${Date.now()}-a`,
            type: 'image',
            url: afterPhoto.url,
            name: String(afterPhoto.name || 'foto_sesudah.jpg'),
            stage: 'after',
            uploadedAt: now,
            uploadedBy: user.name,
          });
        }
        report.officerAccepted = true;
        report.updatedAt = now;

        const noteParts = [
          report.fieldNotes ? `Catatan: ${report.fieldNotes}` : '',
          report.status === 'Kendala' && report.fieldObstacle
            ? `Kendala: ${report.fieldObstacle}`
            : '',
        ].filter(Boolean);

        report.timeline.push({
          id: `tl-${Date.now()}`,
          timestamp: now,
          actorName: user.name,
          actorRole: 'Petugas Lapangan',
          action:
            report.status === 'Menunggu Persetujuan'
              ? 'Penanganan lapangan selesai, mengajukan persetujuan Kepala Bidang'
              : `Memperbarui status lapangan: ${report.status}`,
          statusTo: report.status,
          note: noteParts.join(' · ') || undefined,
        });

        appendAudit(
          db,
          user,
          'UPDATE_PROGRES_LAPANGAN',
          report.ticketNumber,
          `Status: ${report.status}`
        );
      } else {
        res.status(400).json({ error: 'Aksi petugas tidak valid.' });
        return;
      }

      saveDb(db);
      res.json({ report });
    }
  );

  // 12. Executive & Division Analytics
  router.get(
    '/analytics',
    requireAuth,
    requireRole('kadis', 'admin', 'kabid', 'super_admin'),
    (req: AuthedRequest, res) => {
      const db = getDb();
      const { from, to } = req.query;
      let reports = db.reports;
      if (typeof from === 'string' && from) {
        reports = reports.filter((r) => r.createdAt.slice(0, 10) >= from);
      }
      if (typeof to === 'string' && to) {
        reports = reports.filter((r) => r.createdAt.slice(0, 10) <= to);
      }

      const completed = reports.filter((r) => r.status === 'Selesai');
      const resolutionHoursList = completed
        .filter((r) => r.completedAt)
        .map(
          (r) =>
            (new Date(r.completedAt!).getTime() - new Date(r.createdAt).getTime()) /
            3600000
        )
        .filter((h) => h >= 0);

      const avgResolutionHours =
        resolutionHoursList.length > 0
          ? Number(
              (
                resolutionHoursList.reduce((a, b) => a + b, 0) /
                resolutionHoursList.length
              ).toFixed(1)
            )
          : 0;

      const statusCounts = new Map<string, number>();
      const categoryCounts = new Map<string, number>();
      const regionCounts = new Map<string, { count: number; urgentCount: number }>();

      for (const r of reports) {
        statusCounts.set(r.status, (statusCounts.get(r.status) || 0) + 1);
        categoryCounts.set(r.categoryName, (categoryCounts.get(r.categoryName) || 0) + 1);
        const reg = regionCounts.get(r.kecamatan) || { count: 0, urgentCount: 0 };
        reg.count += 1;
        if (r.priority === 'Darurat') {
          reg.urgentCount += 1;
        }
        regionCounts.set(r.kecamatan, reg);
      }

      const departmentPerformance = db.departments.map((d) => {
        const deptReports = reports.filter((r) => r.departmentId === d.id);
        const deptDone = deptReports.filter((r) => r.status === 'Selesai');
        const deptInProgress = deptReports.filter(
          (r) =>
            r.status !== 'Selesai' &&
            r.status !== 'Ditolak' &&
            r.status !== 'Duplikat'
        ).length;
        const deptUrgent = deptReports.filter(
          (r) =>
            r.priority === 'Darurat' &&
            r.status !== 'Selesai' &&
            r.status !== 'Ditolak' &&
            r.status !== 'Duplikat'
        ).length;
        const hrs = deptDone
          .filter((r) => r.completedAt)
          .map(
            (r) =>
              (new Date(r.completedAt!).getTime() - new Date(r.createdAt).getTime()) /
              3600000
          );
        const avgHours =
          hrs.length > 0
            ? Number((hrs.reduce((a, b) => a + b, 0) / hrs.length).toFixed(1))
            : 0;

        return {
          departmentId: d.id,
          departmentName: d.shortName,
          total: deptReports.length,
          completed: deptDone.length,
          inProgress: deptInProgress,
          urgentCount: deptUrgent,
          avgHours,
        };
      });

      const urgentOrOverdueReports = reports.filter(
        (r) =>
          r.status !== 'Selesai' &&
          r.status !== 'Ditolak' &&
          r.status !== 'Duplikat' &&
          r.priority === 'Darurat'
      );

      const summary: AnalyticsSummary = {
        totalReports: reports.length,
        completedReports: completed.length,
        inProgressReports: reports.filter(
          (r) =>
            r.status !== 'Selesai' &&
            r.status !== 'Ditolak' &&
            r.status !== 'Duplikat' &&
            r.status !== 'Menunggu Verifikasi'
        ).length,
        pendingVerification: reports.filter((r) => r.status === 'Menunggu Verifikasi')
          .length,
        urgentOrEmergency: reports.filter(
          (r) =>
            r.priority === 'Darurat' &&
            r.status !== 'Selesai' &&
            r.status !== 'Ditolak' &&
            r.status !== 'Duplikat'
        ).length,
        avgResolutionHours,
        statusBreakdown: Array.from(statusCounts.entries()).map(([status, count]) => ({
          status,
          count,
        })),
        categoryBreakdown: Array.from(categoryCounts.entries())
          .map(([categoryName, count]) => ({ categoryName, count }))
          .sort((a, b) => b.count - a.count),
        regionBreakdown: Array.from(regionCounts.entries())
          .map(([kecamatan, v]) => ({ kecamatan, ...v }))
          .sort((a, b) => b.count - a.count),
        departmentPerformance,
        urgentOrOverdueReports,
      };

      res.json(summary);
    }
  );

  // 13. Super Admin: Full System Console Routes
  router.get(
    '/superadmin/overview',
    requireAuth,
    requireRole('super_admin'),
    (_req, res) => {
      const db = getDb();
      res.json({
        users: db.users.map(sanitizeUser),
        categories: db.categories,
        departments: db.departments,
        regions: db.regions,
        notificationTemplates: db.notificationTemplates,
        siteContent: db.siteContent,
        rolePermissions: db.rolePermissions,
        auditLogs: db.auditLogs,
      });
    }
  );

  router.post(
    '/superadmin/users',
    requireAuth,
    requireRole('super_admin'),
    (req: AuthedRequest, res) => {
      const db = getDb();
      const { name, nip, phone, role, departmentId, password } = req.body || {};
      if (!name || !nip || !role || !password || String(password).length < 6) {
        res.status(400).json({ error: 'Nama, NIP, peran, dan sandi (min 6 karakter) wajib diisi.' });
        return;
      }
      const normNip = String(nip).replace(/\s+/g, '').trim();
      if (!/^\d{6,25}$/.test(normNip)) {
        res.status(400).json({ error: 'NIP harus berupa angka 6–25 digit (standar 18 digit).' });
        return;
      }
      if (db.users.some((u) => u.nip === normNip)) {
        res.status(409).json({ error: 'NIP sudah digunakan oleh akun lain.' });
        return;
      }
      const newUser: StoredUser = {
        id: `usr-${Date.now()}`,
        name: String(name).trim(),
        nip: normNip,
        phone: String(phone || '-').trim(),
        role: role as UserRole,
        departmentId: departmentId || undefined,
        active: true,
        createdAt: new Date().toISOString(),
        passwordHash: hashPassword(String(password)),
      };
      db.users.push(newUser);
      appendAudit(db, req.authUser!, 'TAMBAH_PENGGUNA', newUser.nip, `Peran: ${newUser.role}`);
      saveDb(db);
      res.status(201).json({ user: sanitizeUser(newUser) });
    }
  );

  router.patch(
    '/superadmin/users/:id',
    requireAuth,
    requireRole('super_admin'),
    (req: AuthedRequest, res) => {
      const db = getDb();
      const target = db.users.find((u) => u.id === req.params.id);
      if (!target) {
        res.status(404).json({ error: 'Pengguna tidak ditemukan.' });
        return;
      }
      const { name, nip, phone, role, departmentId, active } = req.body || {};
      if (typeof name === 'string' && name.trim()) target.name = name.trim();
      if (typeof nip === 'string' && nip.trim()) {
        const normNip = nip.replace(/\s+/g, '').trim();
        if (!/^\d{6,25}$/.test(normNip)) {
          res.status(400).json({ error: 'NIP harus berupa angka 6–25 digit.' });
          return;
        }
        if (db.users.some((u) => u.id !== target.id && u.nip === normNip)) {
          res.status(409).json({ error: 'NIP sudah digunakan oleh akun lain.' });
          return;
        }
        target.nip = normNip;
      }
      if (typeof phone === 'string') target.phone = phone.trim();
      if (role) target.role = role as UserRole;
      target.departmentId = departmentId || undefined;
      if (typeof active === 'boolean') target.active = active;

      appendAudit(
        db,
        req.authUser!,
        'UBAH_PENGGUNA',
        target.nip,
        `Status aktif: ${target.active}, Peran: ${target.role}`
      );
      saveDb(db);
      res.json({ user: sanitizeUser(target) });
    }
  );

  router.post(
    '/superadmin/users/:id/reset-password',
    requireAuth,
    requireRole('super_admin'),
    (req: AuthedRequest, res) => {
      const db = getDb();
      const target = db.users.find((u) => u.id === req.params.id);
      if (!target) {
        res.status(404).json({ error: 'Pengguna tidak ditemukan.' });
        return;
      }
      const newPassword = String(req.body?.newPassword || '');
      if (newPassword.length < 6) {
        res.status(400).json({ error: 'Kata sandi baru minimal 6 karakter.' });
        return;
      }
      target.passwordHash = hashPassword(newPassword);
      appendAudit(db, req.authUser!, 'RESET_SANDI', target.nip, 'Kata sandi pengguna direset.');
      saveDb(db);
      res.json({ success: true });
    }
  );

  router.put(
    '/superadmin/master-data',
    requireAuth,
    requireRole('super_admin'),
    (req: AuthedRequest, res) => {
      const db = getDb();
      const { categories, departments, regions } = req.body || {};
      if (Array.isArray(categories)) db.categories = categories;
      if (Array.isArray(departments)) db.departments = departments;
      if (Array.isArray(regions)) db.regions = regions;
      appendAudit(db, req.authUser!, 'UBAH_DATA_MASTER', 'Data Master', 'Memperbarui kategori, bidang, atau wilayah.');
      saveDb(db);
      res.json({
        categories: db.categories,
        departments: db.departments,
        regions: db.regions,
      });
    }
  );

  router.put(
    '/superadmin/settings',
    requireAuth,
    requireRole('super_admin'),
    (req: AuthedRequest, res) => {
      const db = getDb();
      const { notificationTemplates, siteContent, rolePermissions } = req.body || {};
      if (notificationTemplates) db.notificationTemplates = notificationTemplates;
      if (siteContent) db.siteContent = siteContent;
      if (Array.isArray(rolePermissions)) db.rolePermissions = rolePermissions;
      appendAudit(db, req.authUser!, 'UBAH_PENGATURAN_SISTEM', 'Konfigurasi', 'Memperbarui konten halaman atau hak akses.');
      saveDb(db);
      res.json({
        notificationTemplates: db.notificationTemplates,
        siteContent: db.siteContent,
        rolePermissions: db.rolePermissions,
      });
    }
  );

  router.get(
    '/superadmin/backup',
    requireAuth,
    requireRole('super_admin'),
    (req: AuthedRequest, res) => {
      const db = getDb();
      appendAudit(db, req.authUser!, 'BACKUP_DATA', 'Database JSON', 'Mengunduh cadangan penuh database sistem.');
      saveDb(db);
      res.json(db);
    }
  );

  router.post(
    '/superadmin/restore',
    requireAuth,
    requireRole('super_admin'),
    (req: AuthedRequest, res) => {
      const payload = req.body as DatabaseState;
      if (
        !payload ||
        !Array.isArray(payload.users) ||
        !Array.isArray(payload.reports) ||
        !Array.isArray(payload.categories) ||
        !Array.isArray(payload.departments) ||
        !Array.isArray(payload.regions)
      ) {
        res.status(400).json({ error: 'Format file backup JSON tidak valid.' });
        return;
      }
      appendAudit(
        payload,
        req.authUser!,
        'PEMULIHAN_DATA',
        'Database JSON',
        `Memulihkan ${payload.reports.length} laporan dan ${payload.users.length} pengguna.`
      );
      replaceDb(payload);
      res.json({ success: true });
    }
  );

  return router;
}
