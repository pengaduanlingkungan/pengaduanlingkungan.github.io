import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import type {
  AuditLog,
  Category,
  Department,
  NotificationTemplates,
  Region,
  Report,
  RolePermissionMatrix,
  SiteContent,
  User,
  UserRole,
} from '../src/types.ts';

export interface StoredUser extends User {
  passwordHash: string;
}

export interface DatabaseState {
  staffClaimed: boolean;
  users: StoredUser[];
  categories: Category[];
  departments: Department[];
  regions: Region[];
  reports: Report[];
  notificationTemplates: NotificationTemplates;
  siteContent: SiteContent;
  rolePermissions: RolePermissionMatrix[];
  auditLogs: AuditLog[];
  ticketSequence: number;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'dlhk-db.json');

const SESSION_SECRET =
  process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

export interface SessionPayload {
  userId: string;
  role: UserRole;
  exp: number;
}

export function signToken(userId: string, role: UserRole): string {
  const payload: SessionPayload = {
    userId,
    role,
    exp: Date.now() + 1000 * 60 * 60 * 24 * 7, // 7 days
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyToken(token: string): SessionPayload | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [encoded, sig] = parts;
    const expectedSig = crypto
      .createHmac('sha256', SESSION_SECRET)
      .update(encoded)
      .digest('base64url');
    const sigBuf = Buffer.from(sig, 'utf8');
    const expectedBuf = Buffer.from(expectedSig, 'utf8');
    if (sigBuf.length !== expectedBuf.length) return null;
    if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;
    const decoded = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8')
    ) as SessionPayload;
    if (!decoded.userId || !decoded.role || decoded.exp < Date.now()) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

export function sanitizeUser(user: StoredUser): User {
  const { passwordHash: _ignored, ...rest } = user;
  return rest;
}

function daysAgoIso(days: number, hoursOffset = 0): string {
  const d = new Date(Date.now() - days * 86400000 - hoursOffset * 3600000);
  return d.toISOString();
}

function createInitialSeed(): DatabaseState {
  const envPasscode = process.env.STAFF_INITIAL_PASSCODE?.trim() || '';
  const initialStaffHash = envPasscode ? hashPassword(envPasscode) : '';
  const staffClaimed = Boolean(envPasscode);

  const departments: Department[] = [
    {
      id: 'dept-pencemaran',
      name: 'Bidang Tata Lingkungan Dan Pengendalian Pencemaran',
      shortName: 'Tata Lingkungan & Pencemaran',
      headTitle: 'Kepala Bidang Tata Lingkungan & Pengendalian Pencemaran',
      description: 'Kajian tata lingkungan, pemantauan pencemaran air sungai, limbah cair/B3 industri, kualitas udara, dan kebisingan.',
    },
    {
      id: 'dept-penaatan',
      name: 'Bidang Penaatan & Peningkatan Kapasitas LH',
      shortName: 'Penaatan & Kapasitas LH',
      headTitle: 'Kepala Bidang Penaatan & Peningkatan Kapasitas LH',
      description: 'Pengawasan penaatan izin lingkungan, penindakan pelanggaran lahan hijau, serta peningkatan kapasitas lingkungan hidup.',
    },
    {
      id: 'dept-pertamanan',
      name: 'Bidang Kebersihan Dan Ruang Terbuka Hijau',
      shortName: 'Kebersihan & RTH',
      headTitle: 'Kepala Bidang Kebersihan & Ruang Terbuka Hijau',
      description: 'Kebersihan jalan dan ruang publik, pemeliharaan taman kota, pemangkasan/evakuasi pohon tumbang, dan RTH.',
    },
    {
      id: 'dept-sampah',
      name: 'Bidang Pengelolaan Persampahan',
      shortName: 'Pengelolaan Persampahan',
      headTitle: 'Kepala Bidang Pengelolaan Persampahan',
      description: 'Penanganan timbunan sampah liar, TPS overload, pengangkutan sampah terpadu, dan pengelolaan persampahan.',
    },
  ];

  const categories: Category[] = [
    {
      id: 'cat-sampah-liar',
      name: 'Tumpukan Sampah Liar / TPS Penuh',
      description: 'Pembuangan sampah sembarangan di bahu jalan, saluran air, atau TPS yang belum terangkut.',
      defaultDepartmentId: 'dept-sampah',
      active: true,
    },
    {
      id: 'cat-pencemaran-air',
      name: 'Pencemaran Air Sungai & Saluran',
      description: 'Pembuangan limbah cair berwarna, berbusa, atau berbau menyengat ke sungai dan drainase.',
      defaultDepartmentId: 'dept-pencemaran',
      active: true,
    },
    {
      id: 'cat-pencemaran-udara',
      name: 'Polusi Udara, Asap & Kebisingan',
      description: 'Pembakaran sampah/limbah terbuka, emisi cerobong pabrik, atau kebisingan di atas baku mutu.',
      defaultDepartmentId: 'dept-pencemaran',
      active: true,
    },
    {
      id: 'cat-pohon-tumbang',
      name: 'Pohon Tumbang / Rawan Tumbang',
      description: 'Pohon tumbang menghalangi jalan/trotoar atau dahan rimbun yang membahayakan kabel dan pengguna jalan.',
      defaultDepartmentId: 'dept-pertamanan',
      active: true,
    },
    {
      id: 'cat-taman-rth',
      name: 'Kerusakan Taman & Ruang Terbuka Hijau',
      description: 'Fasilitas taman kota rusak, irigasi mati, atau vandalisme area hijau publik.',
      defaultDepartmentId: 'dept-pertamanan',
      active: true,
    },
    {
      id: 'cat-kehutanan',
      name: 'Penebangan Liar / Alih Fungsi Lahan Hijau',
      description: 'Penebangan pohon lindung tanpa izin atau pelanggaran penaatan lingkungan di sempadan sungai.',
      defaultDepartmentId: 'dept-penaatan',
      active: true,
    },
  ];

  const regions: Region[] = [
    {
      id: 'reg-sidoarjo',
      kecamatan: 'Kecamatan Sidoarjo',
      kelurahanList: ['Sidokumpul', 'Magersari', 'Pucang', 'Lemahputro', 'Sekardangan'],
      lat: -7.4478,
      lng: 112.7183,
    },
    {
      id: 'reg-waru',
      kecamatan: 'Kecamatan Waru',
      kelurahanList: ['Waru', 'Bungurasih', 'Pepelegi', 'Wedoro', 'Tropodo'],
      lat: -7.3545,
      lng: 112.7294,
    },
    {
      id: 'reg-taman',
      kecamatan: 'Kecamatan Taman',
      kelurahanList: ['Sepanjang', 'Taman', 'Geluran', 'Bebekan', 'Wonocolo'],
      lat: -7.3519,
      lng: 112.6956,
    },
    {
      id: 'reg-buduran',
      kecamatan: 'Kecamatan Buduran',
      kelurahanList: ['Buduran', 'Entalsewu', 'Panjunan', 'Sidokepung', 'Sukorejo'],
      lat: -7.4184,
      lng: 112.7219,
    },
    {
      id: 'reg-candi',
      kecamatan: 'Kecamatan Candi',
      kelurahanList: ['Candi', 'Larangan', 'Gelam', 'Bligo', 'Sugihwaras'],
      lat: -7.4792,
      lng: 112.7145,
    },
    {
      id: 'reg-krian',
      kecamatan: 'Kecamatan Krian',
      kelurahanList: ['Krian', 'Kemasan', 'Tambak Kemerakan', 'Barengkrajan'],
      lat: -7.4094,
      lng: 112.5792,
    },
    {
      id: 'reg-porong',
      kecamatan: 'Kecamatan Porong',
      kelurahanList: ['Porong', 'Juwetkenongo', 'Gedang', 'Kesambi'],
      lat: -7.5419,
      lng: 112.6986,
    },
  ];

  const users: StoredUser[] = [
    {
      id: 'usr-admin',
      name: 'Rina Kusuma',
      nip: '198804152014032001',
      phone: '0812-1000-0001',
      role: 'admin',
      active: true,
      createdAt: daysAgoIso(120),
      passwordHash: initialStaffHash,
    },
    {
      id: 'usr-kabid-sampah',
      name: 'Hendra Wijaya, S.T.',
      nip: '198106182008011005',
      phone: '0812-1000-0002',
      role: 'kabid',
      departmentId: 'dept-sampah',
      active: true,
      createdAt: daysAgoIso(120),
      passwordHash: initialStaffHash,
    },
    {
      id: 'usr-kabid-pencemaran',
      name: 'Dr. Ratna Sari, M.Si.',
      nip: '197809122005012002',
      phone: '0812-1000-0003',
      role: 'kabid',
      departmentId: 'dept-pencemaran',
      active: true,
      createdAt: daysAgoIso(120),
      passwordHash: initialStaffHash,
    },
    {
      id: 'usr-kabid-pertamanan',
      name: 'Ir. Bagus Pratama',
      nip: '198002202007011004',
      phone: '0812-1000-0004',
      role: 'kabid',
      departmentId: 'dept-pertamanan',
      active: true,
      createdAt: daysAgoIso(120),
      passwordHash: initialStaffHash,
    },
    {
      id: 'usr-kabid-penaatan',
      name: 'Dra. Siti Aminah, M.Ling.',
      nip: '197911052006042003',
      phone: '0812-1000-0005',
      role: 'kabid',
      departmentId: 'dept-penaatan',
      active: true,
      createdAt: daysAgoIso(120),
      passwordHash: initialStaffHash,
    },
    {
      id: 'usr-petugas-1',
      name: 'Budi Santoso',
      nip: '199003102019031001',
      phone: '0813-2000-0011',
      role: 'petugas',
      departmentId: 'dept-sampah',
      active: true,
      createdAt: daysAgoIso(90),
      avatarUrl: '/src/assets/images/avatar_petugas_dlhk_1796037011493.jpg',
      passwordHash: initialStaffHash,
    },
    {
      id: 'usr-petugas-2',
      name: 'Sari Wulandari',
      nip: '199207222020122002',
      phone: '0813-2000-0012',
      role: 'petugas',
      departmentId: 'dept-pencemaran',
      active: true,
      createdAt: daysAgoIso(90),
      passwordHash: initialStaffHash,
    },
    {
      id: 'usr-petugas-3',
      name: 'Dedi Kurniawan',
      nip: '199105142019031003',
      phone: '0813-2000-0013',
      role: 'petugas',
      departmentId: 'dept-pertamanan',
      active: true,
      createdAt: daysAgoIso(90),
      passwordHash: initialStaffHash,
    },
    {
      id: 'usr-petugas-4',
      name: 'Agus Setiawan',
      nip: '199308082022031004',
      phone: '0813-2000-0014',
      role: 'petugas',
      departmentId: 'dept-sampah',
      active: true,
      createdAt: daysAgoIso(60),
      passwordHash: initialStaffHash,
    },
    {
      id: 'usr-petugas-5',
      name: 'Rizky Ramadhan',
      nip: '199412012022031005',
      phone: '0813-2000-0015',
      role: 'petugas',
      departmentId: 'dept-penaatan',
      active: true,
      createdAt: daysAgoIso(60),
      passwordHash: initialStaffHash,
    },
    {
      id: 'usr-kadis',
      name: 'Drs. Ahmad Fauzi, M.M.',
      nip: '197001101996031001',
      phone: '0811-9000-0001',
      role: 'kadis',
      active: true,
      createdAt: daysAgoIso(180),
      passwordHash: initialStaffHash,
    },
    {
      id: 'usr-superadmin',
      name: 'Dimas Pradipta',
      nip: '198501012010011999',
      phone: '0811-9000-0099',
      role: 'super_admin',
      active: true,
      createdAt: daysAgoIso(180),
      passwordHash: initialStaffHash,
    },
  ];

  const reports: Report[] = [
    {
      id: 'rep-1',
      ticketNumber: 'DLHK-2026-0001',
      reporterName: 'Nadia Permata',
      reporterContact: '0856-7712-4401 / nadia.warga@example.id',
      reporterEmail: 'nadia.warga@example.id',
      reporterPhone: '0856-7712-4401',
      notificationChannel: 'both',
      anonymityMode: 'public',
      categoryId: 'cat-sampah-liar',
      categoryName: 'Tumpukan Sampah Liar / TPS Penuh',
      departmentId: 'dept-sampah',
      departmentName: 'Bidang Pengelolaan Persampahan',
      regionId: 'reg-waru',
      kecamatan: 'Kecamatan Waru',
      kelurahan: 'Pepelegi',
      addressDetail: 'Jl. Brigjen Katamso RT 03/RW 04 dekat saluran drainase warga',
      lat: -7.3612,
      lng: 112.7285,
      incidentDate: daysAgoIso(6).slice(0, 10),
      description: 'Tumpukan kantong sampah rumah tangga menumpuk di pinggir jalan dan mulai masuk ke saluran air sehingga menimbulkan bau tidak sedap.',
      status: 'Selesai',
      priority: 'Normal',
      assignedOfficerIds: ['usr-petugas-1', 'usr-petugas-4'],
      assignedOfficerNames: ['Budi Santoso', 'Agus Setiawan'],
      officerAccepted: true,
      officerAcceptedAt: daysAgoIso(5, 4),
      fieldNotes: 'Seluruh timbunan sampah diangkut menggunakan truk arm-roll dan area selokan telah disapu bersih serta dipasangi papan imbauan.',
      createdAt: daysAgoIso(6),
      updatedAt: daysAgoIso(4),
      completedAt: daysAgoIso(4),
      evidences: [
        {
          id: 'ev-1a',
          type: 'image',
          url: '/src/assets/images/evidence_sampah_liar_1796037010174.jpg',
          name: 'sampah_bantarjati_awal.jpg',
          stage: 'initial',
          uploadedAt: daysAgoIso(6),
          uploadedBy: 'Nadia Permata',
        },
        {
          id: 'ev-1b',
          type: 'image',
          url: '/src/assets/images/evidence_perbaikan_taman_1796037010732.jpg',
          name: 'hasil_pembersihan_bantarjati.jpg',
          stage: 'after',
          uploadedAt: daysAgoIso(4, 2),
          uploadedBy: 'Budi Santoso',
        },
      ],
      timeline: [
        {
          id: 'tl-1',
          timestamp: daysAgoIso(6),
          actorName: 'Nadia Permata',
          actorRole: 'Masyarakat',
          action: 'Laporan dibuat dan tiket diterbitkan',
          statusTo: 'Menunggu Verifikasi',
        },
        {
          id: 'tl-2',
          timestamp: daysAgoIso(5, 18),
          actorName: 'Rina Kusuma',
          actorRole: 'Admin Operator',
          action: 'Laporan diverifikasi & didisposisikan ke Bidang Pengelolaan Persampahan',
          statusTo: 'Didisposisikan',
          note: 'Segera ditindaklanjuti karena dekat saluran air.',
        },
        {
          id: 'tl-3',
          timestamp: daysAgoIso(5, 10),
          actorName: 'Hendra Wijaya, S.T.',
          actorRole: 'Kepala Bidang Pengelolaan Persampahan',
          action: 'Menugaskan Budi Santoso & Agus Setiawan',
          note: 'Target selesai dalam 48 jam.',
        },
        {
          id: 'tl-4',
          timestamp: daysAgoIso(4, 2),
          actorName: 'Budi Santoso',
          actorRole: 'Petugas Lapangan',
          action: 'Mengunggah foto sesudah penanganan dan menyelesaikan tugas lapangan',
          statusTo: 'Menunggu Persetujuan',
        },
        {
          id: 'tl-5',
          timestamp: daysAgoIso(4),
          actorName: 'Hendra Wijaya, S.T.',
          actorRole: 'Kepala Bidang Pengelolaan Persampahan',
          action: 'Hasil tindak lanjut disetujui & laporan dinyatakan selesai',
          statusTo: 'Selesai',
        },
      ],
      notifications: [
        {
          id: 'notif-1',
          timestamp: daysAgoIso(6),
          channel: 'WhatsApp',
          recipient: '0856-7712-4401',
          subject: 'Tiket Diterima DLHK-2026-0001',
          message: 'Terima kasih Nadia Permata, laporan Anda DLHK-2026-0001 telah kami terima.',
          status: 'Terkirim',
        },
        {
          id: 'notif-2',
          timestamp: daysAgoIso(4),
          channel: 'Email',
          recipient: 'nadia.warga@example.id',
          subject: 'Laporan DLHK-2026-0001 Selesai',
          message: 'Penanganan laporan DLHK-2026-0001 telah selesai ditangani.',
          status: 'Terkirim',
        },
      ],
    },
    {
      id: 'rep-2',
      ticketNumber: 'DLHK-2026-0002',
      reporterName: 'Andi Pratama',
      reporterContact: '0812-8899-1201',
      reporterPhone: '0812-8899-1201',
      notificationChannel: 'whatsapp',
      anonymityMode: 'public',
      categoryId: 'cat-pencemaran-air',
      categoryName: 'Pencemaran Air Sungai & Saluran',
      departmentId: 'dept-pencemaran',
      departmentName: 'Bidang Tata Lingkungan Dan Pengendalian Pencemaran',
      regionId: 'reg-taman',
      kecamatan: 'Kecamatan Taman',
      kelurahan: 'Sepanjang',
      addressDetail: 'Aliran Kali Mas / Avour bawah Jembatan Sepanjang',
      lat: -7.3498,
      lng: 112.6942,
      incidentDate: daysAgoIso(2).slice(0, 10),
      description: 'Air sungai berubah warna keruh kecokelatan disertai busa putih pekat keluar dari gorong-gorong sisi timur sejak pagi hari.',
      status: 'Sedang Ditangani',
      priority: 'Darurat',
      assignedOfficerIds: ['usr-petugas-2'],
      assignedOfficerNames: ['Sari Wulandari'],
      officerAccepted: true,
      officerAcceptedAt: daysAgoIso(1, 16),
      fieldNotes: 'Sampel air telah diambil di 3 titik untuk uji laboratorium COD/BOD dan penelusuran pipa outlet.',
      createdAt: daysAgoIso(2),
      updatedAt: daysAgoIso(1, 10),
      evidences: [
        {
          id: 'ev-2a',
          type: 'image',
          url: '/src/assets/images/evidence_pencemaran_sungai_1796037009980.jpg',
          name: 'busa_sungai_bondongan.jpg',
          stage: 'initial',
          uploadedAt: daysAgoIso(2),
          uploadedBy: 'Andi Pratama',
        },
        {
          id: 'ev-2b',
          type: 'image',
          url: '/src/assets/images/evidence_pencemaran_sungai_1796037009980.jpg',
          name: 'pengambilan_sampel_air.jpg',
          stage: 'before',
          uploadedAt: daysAgoIso(1, 12),
          uploadedBy: 'Sari Wulandari',
        },
      ],
      timeline: [
        {
          id: 'tl-21',
          timestamp: daysAgoIso(2),
          actorName: 'Andi Pratama',
          actorRole: 'Masyarakat',
          action: 'Laporan pencemaran air dikirim',
          statusTo: 'Menunggu Verifikasi',
        },
        {
          id: 'tl-22',
          timestamp: daysAgoIso(1, 20),
          actorName: 'Rina Kusuma',
          actorRole: 'Admin Operator',
          action: 'Diverifikasi sebagai Darurat & didisposisikan ke Bidang Tata Lingkungan Dan Pengendalian Pencemaran',
          statusTo: 'Didisposisikan',
        },
        {
          id: 'tl-23',
          timestamp: daysAgoIso(1, 18),
          actorName: 'Dr. Ratna Sari, M.Si.',
          actorRole: 'Kepala Bidang Tata Lingkungan & Pengendalian Pencemaran',
          action: 'Menugaskan Sari Wulandari untuk pengambilan sampel segera',
        },
        {
          id: 'tl-24',
          timestamp: daysAgoIso(1, 10),
          actorName: 'Sari Wulandari',
          actorRole: 'Petugas Lapangan',
          action: 'Status diperbarui: Sedang Ditangani (pengambilan sampel air)',
          statusTo: 'Sedang Ditangani',
        },
      ],
      notifications: [
        {
          id: 'notif-21',
          timestamp: daysAgoIso(2),
          channel: 'WhatsApp',
          recipient: '0812-8899-1201',
          subject: 'Tiket Diterima DLHK-2026-0002',
          message: 'Laporan pencemaran air DLHK-2026-0002 telah terdaftar dengan prioritas Darurat.',
          status: 'Terkirim',
        },
      ],
    },
    {
      id: 'rep-3',
      ticketNumber: 'DLHK-2026-0003',
      reporterName: 'Rahmat Hidayat',
      reporterContact: 'rahmat.h@example.id',
      reporterEmail: 'rahmat.h@example.id',
      notificationChannel: 'email',
      anonymityMode: 'public',
      categoryId: 'cat-pohon-tumbang',
      categoryName: 'Pohon Tumbang / Rawan Tumbang',
      departmentId: 'dept-pertamanan',
      departmentName: 'Bidang Kebersihan Dan Ruang Terbuka Hijau',
      regionId: 'reg-sidoarjo',
      kecamatan: 'Kecamatan Sidoarjo',
      kelurahan: 'Sidokumpul',
      addressDetail: 'Trotoar sisi utara Alun-Alun Sidoarjo Jl. A. Yani',
      lat: -7.4461,
      lng: 112.7178,
      incidentDate: daysAgoIso(1).slice(0, 10),
      description: 'Dahan pohon angsana berukuran besar patah akibat hujan angin semalam dan menutup sebagian jalur pejalan kaki serta bahu jalan.',
      status: 'Didisposisikan',
      priority: 'Normal',
      assignedOfficerIds: [],
      assignedOfficerNames: [],
      officerAccepted: false,
      createdAt: daysAgoIso(1),
      updatedAt: daysAgoIso(0, 16),
      evidences: [
        {
          id: 'ev-3a',
          type: 'image',
          url: '/src/assets/images/evidence_pohon_tumbang_1796037010044.jpg',
          name: 'pohon_tumbang_sudirman.jpg',
          stage: 'initial',
          uploadedAt: daysAgoIso(1),
          uploadedBy: 'Rahmat Hidayat',
        },
      ],
      timeline: [
        {
          id: 'tl-31',
          timestamp: daysAgoIso(1),
          actorName: 'Rahmat Hidayat',
          actorRole: 'Masyarakat',
          action: 'Laporan pohon tumbang masuk',
          statusTo: 'Menunggu Verifikasi',
        },
        {
          id: 'tl-32',
          timestamp: daysAgoIso(0, 16),
          actorName: 'Rina Kusuma',
          actorRole: 'Admin Operator',
          action: 'Diverifikasi & didisposisikan ke Bidang Kebersihan Dan Ruang Terbuka Hijau',
          statusTo: 'Didisposisikan',
        },
      ],
      notifications: [
        {
          id: 'notif-31',
          timestamp: daysAgoIso(0, 16),
          channel: 'Email',
          recipient: 'rahmat.h@example.id',
          subject: 'Update Tiket DLHK-2026-0003',
          message: 'Laporan Anda telah diteruskan ke Bidang Kebersihan Dan Ruang Terbuka Hijau untuk penugasan tim evakuasi.',
          status: 'Terkirim',
        },
      ],
    },
    {
      id: 'rep-4',
      ticketNumber: 'DLHK-2026-0004',
      reporterName: 'Dewi Lestari',
      reporterContact: '0819-3344-9900',
      reporterPhone: '0819-3344-9900',
      notificationChannel: 'whatsapp',
      anonymityMode: 'public',
      categoryId: 'cat-sampah-liar',
      categoryName: 'Tumpukan Sampah Liar / TPS Penuh',
      regionId: 'reg-candi',
      kecamatan: 'Kecamatan Candi',
      kelurahan: 'Larangan',
      addressDetail: 'Belakang Pasar Larangan Jl. Raya Candi No. 45',
      lat: -7.4712,
      lng: 112.7158,
      incidentDate: daysAgoIso(0, 5).slice(0, 10),
      description: 'Kontainer TPS meluber hingga ke jalan akses pasar sejak 2 hari lalu, truk pengangkut belum datang.',
      status: 'Menunggu Verifikasi',
      priority: 'Normal',
      assignedOfficerIds: [],
      assignedOfficerNames: [],
      officerAccepted: false,
      createdAt: daysAgoIso(0, 5),
      updatedAt: daysAgoIso(0, 5),
      evidences: [
        {
          id: 'ev-4a',
          type: 'image',
          url: '/src/assets/images/evidence_sampah_liar_1796037010174.jpg',
          name: 'tps_baranangsiang.jpg',
          stage: 'initial',
          uploadedAt: daysAgoIso(0, 5),
          uploadedBy: 'Dewi Lestari',
        },
      ],
      timeline: [
        {
          id: 'tl-41',
          timestamp: daysAgoIso(0, 5),
          actorName: 'Dewi Lestari',
          actorRole: 'Masyarakat',
          action: 'Laporan dikirim oleh pelapor',
          statusTo: 'Menunggu Verifikasi',
        },
      ],
      notifications: [
        {
          id: 'notif-41',
          timestamp: daysAgoIso(0, 5),
          channel: 'WhatsApp',
          recipient: '0819-3344-9900',
          subject: 'Tiket Diterima DLHK-2026-0004',
          message: 'Laporan Anda dengan nomor tiket DLHK-2026-0004 sedang menunggu verifikasi operator.',
          status: 'Terkirim',
        },
      ],
    },
    {
      id: 'rep-5',
      ticketNumber: 'DLHK-2026-0005',
      reporterName: 'Haryanto',
      reporterContact: 'haryanto@example.id',
      reporterEmail: 'haryanto@example.id',
      notificationChannel: 'email',
      anonymityMode: 'public',
      categoryId: 'cat-taman-rth',
      categoryName: 'Kerusakan Taman & Ruang Terbuka Hijau',
      departmentId: 'dept-pertamanan',
      departmentName: 'Bidang Kebersihan Dan Ruang Terbuka Hijau',
      regionId: 'reg-sidoarjo',
      kecamatan: 'Kecamatan Sidoarjo',
      kelurahan: 'Pucang',
      addressDetail: 'Jalur Hijau Jl. Pahlawan depan GOR Delta Sidoarjo',
      lat: -7.4494,
      lng: 112.7042,
      incidentDate: daysAgoIso(3).slice(0, 10),
      description: 'Tanaman pembatas median jalan layu, saluran air tersumbat sampah daun, dan tempat sampah terpilah perlu penggantian.',
      status: 'Menunggu Persetujuan',
      priority: 'Normal',
      assignedOfficerIds: ['usr-petugas-3'],
      assignedOfficerNames: ['Dedi Kurniawan'],
      officerAccepted: true,
      officerAcceptedAt: daysAgoIso(2, 12),
      fieldNotes: 'Perapian semak, pembersihan saluran median, dan pemasangan 1 set tempat sampah terpilah 3 warna selesai dikerjakan.',
      createdAt: daysAgoIso(3),
      updatedAt: daysAgoIso(0, 3),
      evidences: [
        {
          id: 'ev-5a',
          type: 'image',
          url: '/src/assets/images/evidence_sampah_liar_1796037010174.jpg',
          name: 'kondisi_sebelum_juanda.jpg',
          stage: 'before',
          uploadedAt: daysAgoIso(2),
          uploadedBy: 'Dedi Kurniawan',
        },
        {
          id: 'ev-5b',
          type: 'image',
          url: '/src/assets/images/evidence_perbaikan_taman_1796037010732.jpg',
          name: 'kondisi_sesudah_juanda.jpg',
          stage: 'after',
          uploadedAt: daysAgoIso(0, 3),
          uploadedBy: 'Dedi Kurniawan',
        },
      ],
      timeline: [
        {
          id: 'tl-51',
          timestamp: daysAgoIso(3),
          actorName: 'Haryanto',
          actorRole: 'Masyarakat',
          action: 'Laporan masuk',
          statusTo: 'Menunggu Verifikasi',
        },
        {
          id: 'tl-52',
          timestamp: daysAgoIso(2, 20),
          actorName: 'Rina Kusuma',
          actorRole: 'Admin Operator',
          action: 'Didisposisikan ke Bidang Kebersihan Dan Ruang Terbuka Hijau',
          statusTo: 'Didisposisikan',
        },
        {
          id: 'tl-53',
          timestamp: daysAgoIso(2, 14),
          actorName: 'Ir. Bagus Pratama',
          actorRole: 'Kepala Bidang Kebersihan & Ruang Terbuka Hijau',
          action: 'Menugaskan Dedi Kurniawan',
        },
        {
          id: 'tl-54',
          timestamp: daysAgoIso(0, 3),
          actorName: 'Dedi Kurniawan',
          actorRole: 'Petugas Lapangan',
          action: 'Penanganan selesai, menunggu pemeriksaan & persetujuan Kepala Bidang',
          statusTo: 'Menunggu Persetujuan',
        },
      ],
      notifications: [],
    },
    {
      id: 'rep-6',
      ticketNumber: 'DLHK-2026-0006',
      reporterName: 'Eko Nugroho',
      reporterContact: '0815-4432-8812',
      reporterPhone: '0815-4432-8812',
      notificationChannel: 'whatsapp',
      anonymityMode: 'public',
      categoryId: 'cat-sampah-liar',
      categoryName: 'Tumpukan Sampah Liar / TPS Penuh',
      departmentId: 'dept-sampah',
      departmentName: 'Bidang Pengelolaan Persampahan',
      regionId: 'reg-buduran',
      kecamatan: 'Kecamatan Buduran',
      kelurahan: 'Entalsewu',
      addressDetail: 'Jl. Raya Buduran Gang Masjid No. 12',
      lat: -7.4198,
      lng: 112.7204,
      incidentDate: daysAgoIso(5).slice(0, 10),
      description: 'Sampah puing dan limbah rumah tangga dibuang di lahan kosong sudut gang selama seminggu.',
      status: 'Dalam Perjalanan',
      priority: 'Normal',
      assignedOfficerIds: ['usr-petugas-1'],
      assignedOfficerNames: ['Budi Santoso'],
      officerAccepted: true,
      officerAcceptedAt: daysAgoIso(1, 2),
      fieldNotes: 'Tim armada sedang menuju lokasi membawa 1 unit truk pengangkut.',
      createdAt: daysAgoIso(5),
      updatedAt: daysAgoIso(0, 2),
      evidences: [
        {
          id: 'ev-6a',
          type: 'image',
          url: '/src/assets/images/evidence_sampah_liar_1796037010174.jpg',
          name: 'sampah_menteng.jpg',
          stage: 'initial',
          uploadedAt: daysAgoIso(5),
          uploadedBy: 'Eko Nugroho',
        },
      ],
      timeline: [
        {
          id: 'tl-61',
          timestamp: daysAgoIso(5),
          actorName: 'Eko Nugroho',
          actorRole: 'Masyarakat',
          action: 'Laporan dikirim',
          statusTo: 'Menunggu Verifikasi',
        },
        {
          id: 'tl-62',
          timestamp: daysAgoIso(4),
          actorName: 'Rina Kusuma',
          actorRole: 'Admin Operator',
          action: 'Didisposisikan ke Bidang Pengelolaan Persampahan',
          statusTo: 'Didisposisikan',
        },
        {
          id: 'tl-63',
          timestamp: daysAgoIso(0, 2),
          actorName: 'Budi Santoso',
          actorRole: 'Petugas Lapangan',
          action: 'Dalam perjalanan ke lokasi',
          statusTo: 'Dalam Perjalanan',
        },
      ],
      notifications: [],
    },
    {
      id: 'rep-7',
      ticketNumber: 'DLHK-2026-0007',
      reporterName: 'Pelapor Dirahasiakan',
      reporterContact: '0821-5500-7719',
      reporterPhone: '0821-5500-7719',
      notificationChannel: 'whatsapp',
      anonymityMode: 'confidential',
      categoryId: 'cat-pencemaran-udara',
      categoryName: 'Polusi Udara, Asap & Kebisingan',
      departmentId: 'dept-pencemaran',
      departmentName: 'Bidang Tata Lingkungan Dan Pengendalian Pencemaran',
      regionId: 'reg-krian',
      kecamatan: 'Kecamatan Krian',
      kelurahan: 'Tambak Kemerakan',
      addressDetail: 'Area gudang belakang Jl. Raya Krian KM 3',
      lat: -7.4112,
      lng: 112.5835,
      incidentDate: daysAgoIso(3).slice(0, 10),
      description: 'Aktivitas pembakaran limbah plastik di lahan tertutup setiap malam pukul 21.00–23.00 menyebabkan sesak napas warga sekitar.',
      status: 'Kendala',
      priority: 'Normal',
      assignedOfficerIds: ['usr-petugas-2'],
      assignedOfficerNames: ['Sari Wulandari'],
      officerAccepted: true,
      officerAcceptedAt: daysAgoIso(2),
      fieldNotes: 'Pengecekan awal dilakukan, tercium bau pembakaran plastik di sekitar pagar gudang.',
      fieldObstacle: 'Gerbang kawasan pergudangan terkunci saat tim tiba, perlu koordinasi jadwal inspeksi bersama Satpol PP & RT setempat.',
      createdAt: daysAgoIso(3),
      updatedAt: daysAgoIso(0, 8),
      evidences: [],
      timeline: [
        {
          id: 'tl-71',
          timestamp: daysAgoIso(3),
          actorName: 'Identitas Dirahasiakan',
          actorRole: 'Masyarakat',
          action: 'Laporan rahasia dikirim',
          statusTo: 'Menunggu Verifikasi',
        },
        {
          id: 'tl-72',
          timestamp: daysAgoIso(2, 12),
          actorName: 'Rina Kusuma',
          actorRole: 'Admin Operator',
          action: 'Didisposisikan ke Bidang Tata Lingkungan Dan Pengendalian Pencemaran',
          statusTo: 'Didisposisikan',
        },
        {
          id: 'tl-73',
          timestamp: daysAgoIso(0, 8),
          actorName: 'Sari Wulandari',
          actorRole: 'Petugas Lapangan',
          action: 'Melaporkan kendala akses di lapangan',
          statusTo: 'Kendala',
          note: 'Gerbang kawasan terkunci, perlu pendampingan aparat wilayah.',
        },
      ],
      notifications: [],
    },
    {
      id: 'rep-8',
      ticketNumber: 'DLHK-2026-0008',
      reporterName: 'Anonim',
      reporterContact: 'Tidak dicantumkan (Anonim)',
      notificationChannel: 'email',
      anonymityMode: 'anonymous',
      categoryId: 'cat-kehutanan',
      categoryName: 'Penebangan Liar / Alih Fungsi Lahan Hijau',
      regionId: 'reg-porong',
      kecamatan: 'Kecamatan Porong',
      kelurahan: 'Gedang',
      addressDetail: 'Sempadan Kali Porong dekat Kawasan Hijau',
      lat: -7.5391,
      lng: 112.7014,
      incidentDate: daysAgoIso(0, 2).slice(0, 10),
      description: 'Terlihat 3 pohon trembesi besar di area sempadan hijau ditebang tanpa papan izin proyek.',
      status: 'Menunggu Verifikasi',
      priority: 'Normal',
      assignedOfficerIds: [],
      assignedOfficerNames: [],
      officerAccepted: false,
      createdAt: daysAgoIso(0, 2),
      updatedAt: daysAgoIso(0, 2),
      evidences: [
        {
          id: 'ev-8a',
          type: 'image',
          url: '/src/assets/images/evidence_pohon_tumbang_1796037010044.jpg',
          name: 'penebangan_sempadan.jpg',
          stage: 'initial',
          uploadedAt: daysAgoIso(0, 2),
          uploadedBy: 'Anonim',
        },
      ],
      timeline: [
        {
          id: 'tl-81',
          timestamp: daysAgoIso(0, 2),
          actorName: 'Anonim',
          actorRole: 'Masyarakat',
          action: 'Laporan anonim dikirim',
          statusTo: 'Menunggu Verifikasi',
        },
      ],
      notifications: [],
    },
  ];

  const notificationTemplates: NotificationTemplates = {
    ticketCreated:
      'Halo {{reporterName}}, pengaduan Anda dengan nomor tiket {{ticketNumber}} kategori {{categoryName}} telah kami terima dan sedang menunggu verifikasi.',
    statusUpdated:
      'Update Tiket {{ticketNumber}}: Status pengaduan Anda saat ini adalah "{{status}}" ({{department}}). Pantau progres di portal DLHK Care.',
    ticketCompleted:
      'Tiket {{ticketNumber}} telah SELESAI ditangani oleh {{department}}. Terima kasih atas laporan Anda.',
    ticketRejected:
      'Mohon maaf, tiket {{ticketNumber}} tidak dapat diproses lebih lanjut. Alasan: {{reason}}.',
  };

  const siteContent: SiteContent = {
    agencyName: 'Dinas Lingkungan Hidup dan Kebersihan (DLHK) Kab. Sidoarjo',
    cityRegion: 'Pemerintah Kabupaten Sidoarjo',
    heroTitle: 'Laporkan Masalah Lingkungan Secara Cepat, Terbuka, dan Terpantau.',
    heroSubtitle:
      'Saluran resmi masyarakat Kabupaten Sidoarjo untuk melaporkan timbunan sampah liar, pencemaran sungai & udara, pohon tumbang, serta kerusakan ruang terbuka hijau tanpa perlu akun—cukup isi identitas saat melapor dan pantau lewat nomor tiket.',
    profileText:
      'Dinas Lingkungan Hidup dan Kebersihan Kabupaten Sidoarjo bertugas menjaga kualitas lingkungan hidup, pengelolaan persampahan terpadu, pengendalian pencemaran air dan udara, serta pelestarian ruang terbuka hijau.',
    contactPhone: '(031) 896-3182',
    contactEmail: 'pengaduan@dlhk.sidoarjokab.go.id',
    officeAddress: 'Jl. Siwalanpanji No. 36, Buduran, Kabupaten Sidoarjo 61252',
    workflowSteps: [
      {
        step: '01',
        title: 'Kirim Pengaduan & Lokasi',
        description: 'Isi uraian kejadian, unggah foto/video bukti, dan tandai titik koordinat lewat GPS atau peta interaktif.',
      },
      {
        step: '02',
        title: 'Verifikasi & Disposisi',
        description: 'Operator memvalidasi laporan, menandai kondisi darurat bila diperlukan, dan meneruskan ke Bidang teknis terkait.',
      },
      {
        step: '03',
        title: 'Penanganan Lapangan',
        description: 'Petugas lapangan menuju lokasi, mengunggah foto sebelum & sesudah penanganan, serta melaporkan kendala bila ada.',
      },
      {
        step: '04',
        title: 'Persetujuan & Selesai',
        description: 'Kepala Bidang memverifikasi hasil kerja dan dokumentasi sesudah penanganan sebelum laporan dinyatakan Selesai.',
      },
    ],
    faqs: [
      {
        id: 'faq-1',
        question: 'Apakah warga harus membuat atau mendaftar akun untuk melapor?',
        answer:
          'Tidak perlu. Warga cukup mengisi identitas pelapor pada formulir (atau memilih opsi anonim/dirahasiakan), lalu menggunakan Nomor Tiket untuk mengecek status dan riwayat penanganan.',
      },
      {
        id: 'faq-2',
        question: 'Bagaimana jika saya ingin identitas saya dirahasiakan?',
        answer:
          'Anda dapat memilih opsi "Identitas Dirahasiakan" (nama disembunyikan dari publik tetapi petugas masih bisa menghubungi Anda) atau "Anonim Penuh" (identitas tidak ditampilkan maupun dicatat).',
      },
      {
        id: 'faq-4',
        question: 'Bagaimana cara memantau perkembangan tiket saya?',
        answer:
          'Masukkan Nomor Tiket (contoh: DLHK-2026-0001) pada menu Cek Tiket untuk melihat lini masa kronologis, petugas yang ditugaskan, dan foto hasil penanganan.',
      },
    ],
  };

  const rolePermissions: RolePermissionMatrix[] = [
    {
      role: 'masyarakat',
      label: 'Masyarakat (Pelapor)',
      permissions: ['Buat Laporan (Publik/Anonim)', 'Lacak Tiket', 'Lihat Peta Publik'],
    },
    {
      role: 'admin',
      label: 'Admin / Operator Pengaduan',
      permissions: ['Verifikasi Laporan', 'Tandai Duplikat/Tolak', 'Tandai Laporan Darurat', 'Disposisi ke Bidang', 'Ekspor Rekap'],
    },
    {
      role: 'kabid',
      label: 'Kepala Bidang / Seksi',
      permissions: ['Dashboard Khusus Bidang', 'Tugaskan Petugas Lapangan', 'Setujui / Tolak Hasil Petugas', 'Kembalikan / Disposisi Ulang'],
    },
    {
      role: 'petugas',
      label: 'Petugas Lapangan',
      permissions: ['Lihat Daftar Tugas', 'Navigasi Peta Lokasi', 'Konfirmasi Terima Tugas', 'Perbarui Status & Kendala', 'Unggah Foto Sebelum/Sesudah'],
    },
    {
      role: 'kadis',
      label: 'Kepala Dinas / Pimpinan',
      permissions: ['Dashboard Eksekutif (Read-Only)', 'Riwayat Pengaduan Lengkap', 'Pantau Laporan Darurat', 'Statistik Kinerja Bidang', 'Unduh Laporan Excel/PDF'],
    },
    {
      role: 'super_admin',
      label: 'Super Admin',
      permissions: ['Kelola Akun & Peran', 'Data Master Kategori/Bidang/Wilayah', 'CMS Konten Publik', 'Audit Log & Backup/Restore'],
    },
  ];

  const auditLogs: AuditLog[] = [
    {
      id: 'aud-1',
      timestamp: daysAgoIso(1, 20),
      actorId: 'usr-admin',
      actorName: 'Rina Kusuma',
      actorRole: 'admin',
      action: 'DISPOSISI_LAPORAN',
      target: 'DLHK-2026-0002',
      detail: 'Menetapkan status Darurat dan mendisposisikan ke Bidang Tata Lingkungan Dan Pengendalian Pencemaran.',
    },
    {
      id: 'aud-2',
      timestamp: daysAgoIso(4),
      actorId: 'usr-kabid-sampah',
      actorName: 'Hendra Wijaya, S.T.',
      actorRole: 'kabid',
      action: 'SETUJUI_PENANGANAN',
      target: 'DLHK-2026-0001',
      detail: 'Menyetujui foto hasil penanganan oleh Budi Santoso dan menyelesaikan tiket.',
    },
  ];

  return {
    staffClaimed,
    users,
    categories,
    departments,
    regions,
    reports,
    notificationTemplates,
    siteContent,
    rolePermissions,
    auditLogs,
    ticketSequence: 8,
  };
}

let cachedDb: DatabaseState | null = null;

export function getDb(): DatabaseState {
  if (cachedDb) return cachedDb;
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (fs.existsSync(DB_FILE)) {
    try {
      const raw = fs.readFileSync(DB_FILE, 'utf8');
      cachedDb = JSON.parse(raw) as DatabaseState;
      return cachedDb;
    } catch {
      // Fallback to fresh seed if corrupted
    }
  }
  cachedDb = createInitialSeed();
  saveDb(cachedDb);
  return cachedDb;
}

export function saveDb(db: DatabaseState): void {
  cachedDb = db;
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpFile = `${DB_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tmpFile, DB_FILE);
}

export function replaceDb(newDb: DatabaseState): void {
  saveDb(newDb);
}

export function appendAudit(
  db: DatabaseState,
  actor: { id: string; name: string; role: string },
  action: string,
  target: string,
  detail: string
): void {
  db.auditLogs.unshift({
    id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    actorId: actor.id,
    actorName: actor.name,
    actorRole: actor.role,
    action,
    target,
    detail,
  });
  if (db.auditLogs.length > 500) {
    db.auditLogs = db.auditLogs.slice(0, 500);
  }
}
