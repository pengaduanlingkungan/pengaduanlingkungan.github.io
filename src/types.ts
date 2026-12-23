export type UserRole =
  | 'masyarakat'
  | 'admin'
  | 'kabid'
  | 'petugas'
  | 'kadis'
  | 'super_admin';

export type ReportStatus =
  | 'Menunggu Verifikasi'
  | 'Terverifikasi'
  | 'Didisposisikan'
  | 'Dalam Perjalanan'
  | 'Sedang Ditangani'
  | 'Kendala'
  | 'Menunggu Persetujuan'
  | 'Selesai'
  | 'Ditolak'
  | 'Duplikat';

export type PriorityLevel = 'Normal' | 'Darurat';

export type AnonymityMode = 'public' | 'confidential' | 'anonymous';

export type NotificationChannel = 'email' | 'whatsapp' | 'both';

export interface User {
  id: string;
  name: string;
  nip: string;
  phone: string;
  role: UserRole;
  departmentId?: string;
  active: boolean;
  createdAt: string;
  avatarUrl?: string;
}

export interface Category {
  id: string;
  name: string;
  description: string;
  defaultDepartmentId: string;
  active: boolean;
}

export interface Department {
  id: string;
  name: string;
  shortName: string;
  headTitle: string;
  description: string;
}

export interface Region {
  id: string;
  kecamatan: string;
  kelurahanList: string[];
  lat: number;
  lng: number;
}

export interface EvidenceItem {
  id: string;
  type: 'image' | 'video';
  url: string;
  name: string;
  stage: 'initial' | 'before' | 'after';
  uploadedAt: string;
  uploadedBy: string;
}

export interface TimelineEvent {
  id: string;
  timestamp: string;
  actorName: string;
  actorRole: string;
  action: string;
  statusTo?: ReportStatus;
  note?: string;
}

export interface NotificationLog {
  id: string;
  timestamp: string;
  channel: 'Email' | 'WhatsApp';
  recipient: string;
  subject: string;
  message: string;
  status: 'Terkirim';
}

export interface Report {
  id: string;
  ticketNumber: string;
  citizenUserId?: string;
  reporterName: string;
  reporterContact: string;
  reporterEmail?: string;
  reporterPhone?: string;
  notificationChannel: NotificationChannel;
  anonymityMode: AnonymityMode;
  categoryId: string;
  categoryName: string;
  departmentId?: string;
  departmentName?: string;
  regionId: string;
  kecamatan: string;
  kelurahan: string;
  addressDetail: string;
  lat: number;
  lng: number;
  incidentDate: string;
  description: string;
  status: ReportStatus;
  priority: PriorityLevel;
  rejectionReason?: string;
  duplicateOfTicketNumber?: string;
  assignedOfficerIds: string[];
  assignedOfficerNames: string[];
  officerAccepted: boolean;
  officerAcceptedAt?: string;
  fieldNotes?: string;
  fieldObstacle?: string;
  dispatchedAt?: string;
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
  evidences: EvidenceItem[];
  timeline: TimelineEvent[];
  notifications: NotificationLog[];
}

export interface NotificationTemplates {
  ticketCreated: string;
  statusUpdated: string;
  ticketCompleted: string;
  ticketRejected: string;
}

export interface FAQItem {
  id: string;
  question: string;
  answer: string;
}

export interface WorkflowStep {
  step: string;
  title: string;
  description: string;
}

export interface SiteContent {
  agencyName: string;
  cityRegion: string;
  heroTitle: string;
  heroSubtitle: string;
  profileText: string;
  contactPhone: string;
  contactEmail: string;
  officeAddress: string;
  workflowSteps: WorkflowStep[];
  faqs: FAQItem[];
}

export interface AuditLog {
  id: string;
  timestamp: string;
  actorId: string;
  actorName: string;
  actorRole: string;
  action: string;
  target: string;
  detail: string;
}

export interface RolePermissionMatrix {
  role: UserRole;
  label: string;
  permissions: string[];
}

export interface BootstrapData {
  needsSetup: boolean;
  categories: Category[];
  departments: Department[];
  regions: Region[];
  siteContent: SiteContent;
  publicReports: Report[];
  publicStats: {
    total: number;
    completed: number;
    inProgress: number;
  };
}

export interface AnalyticsSummary {
  totalReports: number;
  completedReports: number;
  inProgressReports: number;
  pendingVerification: number;
  urgentOrEmergency: number;
  avgResolutionHours: number;
  statusBreakdown: { status: string; count: number }[];
  categoryBreakdown: { categoryName: string; count: number }[];
  regionBreakdown: { kecamatan: string; count: number; urgentCount: number }[];
  departmentPerformance: {
    departmentId: string;
    departmentName: string;
    total: number;
    completed: number;
    inProgress: number;
    urgentCount: number;
    avgHours: number;
  }[];
  urgentOrOverdueReports: Report[];
}
