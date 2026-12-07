import { 
  User, 
  Exam, 
  ExamAttempt, 
  ViolationLog, 
  SystemSettings, 
  AppNotification,
  SchoolTenant,
  ServerHealthMetric,
  AuditLog,
  MasterClass,
  RemedialSession
} from './types';

export const MOCK_USERS: User[] = [
  {
    id: 'dev-1',
    name: 'Ian Bandanesse',
    email: 'Ian.bandanesse24@gmail.com',
    role: 'developer',
    nip: 'DEV-2025-01',
    password: 'Abiyan2025',
    avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150',
    school: 'Pusat Riset & Keamanan Ujian Nasional',
    phone: '+62 812-3456-7890',
    status: 'active'
  }
];

export const MOCK_TENANTS: SchoolTenant[] = [];

export const MOCK_SERVER_HEALTH: ServerHealthMetric = {
  cpuUsage: 12.0,
  memoryUsage: 30.5,
  activeSockets: 4,
  storageUsedGb: 48.2,
  latencyMs: 12,
  status: 'Normal'
};

export const MOCK_AUDIT_LOGS: AuditLog[] = [
  {
    id: 'aud-1',
    timestamp: '2026-12-06 00:00:00',
    actor: 'Ian Bandanesse',
    role: 'developer',
    action: 'SYSTEM_INITIALIZED',
    target: 'Platform Ujian Anti-Nyontek',
    details: 'Sistem siap dioperasikan. Belum ada sekolah/tenant terdaftar. Silakan daftarkan sekolah dan URL login melalui portal Developer.'
  }
];

export const MOCK_MASTER_CLASSES: MasterClass[] = [];

export const MOCK_REMEDIALS: RemedialSession[] = [];

export const MOCK_EXAMS: Exam[] = [];

export const MOCK_ATTEMPTS: ExamAttempt[] = [];

export const MOCK_LIVE_VIOLATIONS: ViolationLog[] = [];

export const MOCK_NOTIFICATIONS: AppNotification[] = [
  {
    id: 'notif-1',
    title: 'Sistem Siap Digunakan',
    message: 'Platform ujian anti-nyontek telah bersih. Gunakan akun Developer (Ian.bandanesse24@gmail.com) untuk mendaftarkan sekolah dan membuat URL login.',
    time: 'Baru saja',
    read: false,
    type: 'success'
  }
];

export const MOCK_SYSTEM_SETTINGS: SystemSettings = {
  maxViolationsAllowed: 3,
  requireCamera: true,
  requireFullscreen: true,
  preventCopyPaste: true,
  autoSubmitOnTimeout: true,
  antiCheatSensitivity: 'Tinggi (Ketat)',
  defaultExamToken: 'EXAM-GUARD-2026',
  cameraCheckIntervalSeconds: 3,
  restrictSchoolWiFi: false,
  allowedIpSubnet: '192.168.1.0/24'
};

export const MOCK_TOP_CLASSES: { rank: number; name: string; score: number; students: number; compliance: string }[] = [];

export const MOCK_TREND_DATA: { month: string; score: number; violationRate: number }[] = [];
