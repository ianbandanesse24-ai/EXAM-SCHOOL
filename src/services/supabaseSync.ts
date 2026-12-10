import {
  SchoolTenant,
  User,
  MasterClass,
  Question,
  Exam,
  ExamAttempt,
  RemedialSession,
  AuditLog,
  SystemSettings,
  ViolationLog
} from '../types';
import { safeFetch, safeParseResponseJson } from '../utils/safeFetchJson';

export interface SupabaseConfig {
  url: string;
  anonKey: string;
  autoSync: boolean;
}

export interface SupabaseSyncStatus {
  state: 'unconfigured' | 'syncing' | 'connected' | 'error';
  message: string;
  lastSyncedAt?: string;
}

const STORAGE_KEY = 'examguard_supabase_config_v1';
const APP_STATE_STORAGE_KEY = 'examguard_app_state_v1';

export interface PersistedAppState {
  tenants?: SchoolTenant[];
  users?: User[];
  masterClasses?: MasterClass[];
  questions?: Question[];
  exams?: Exam[];
  attempts?: ExamAttempt[];
  violations?: ViolationLog[];
  remedials?: RemedialSession[];
  auditLogs?: AuditLog[];
  settings?: SystemSettings;
  updatedAt?: string;
  questionsInitialized?: boolean;
}

export function loadPersistedAppState(): PersistedAppState | null {
  try {
    const raw = localStorage.getItem(APP_STATE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

const trimLargeDataImagesForQuota = (q: Question): Question => {
  const MAX_LEN = 60_000;
  const keepIfSmall = (val?: string) => (val && val.length > MAX_LEN ? undefined : val);
  return {
    ...q,
    imageUrl: keepIfSmall(q.imageUrl),
    croppedAreaImageUrl: keepIfSmall(q.croppedAreaImageUrl),
    richHtml: keepIfSmall(q.richHtml),
    optionImages: Array.isArray(q.optionImages)
      ? q.optionImages.map((img) => (img && img.length > MAX_LEN ? '' : img))
      : q.optionImages,
  };
};

export function savePersistedAppState(state: PersistedAppState): void {
  const payload: PersistedAppState = {
    ...state,
    updatedAt: state.updatedAt || new Date().toISOString(),
    questionsInitialized: true,
  };
  try {
    localStorage.setItem(APP_STATE_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Fallback if large embedded images exceed localStorage 5MB quota:
    // keep all metadata/users/tenants/settings intact locally; full high-res images persist on server /api/state
    try {
      const compactPayload: PersistedAppState = {
        ...payload,
        questions: Array.isArray(payload.questions)
          ? payload.questions.map(trimLargeDataImagesForQuota)
          : undefined,
        exams: Array.isArray(payload.exams)
          ? payload.exams.map((ex) => ({
              ...ex,
              questions: Array.isArray(ex.questions)
                ? ex.questions.map(trimLargeDataImagesForQuota)
                : [],
            }))
          : undefined,
      };
      localStorage.setItem(APP_STATE_STORAGE_KEY, JSON.stringify(compactPayload));
    } catch {
      // ignore if storage is completely unavailable
    }
  }
}

export const SUPABASE_SQL_SCHEMA = `-- Supabase PostgreSQL Schema for Anti-Cheat School Exam Platform
-- Jalankan skrip ini pada menu SQL Editor di Dashboard Supabase Anda

CREATE TABLE IF NOT EXISTS tenants (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  code TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  logo_url TEXT,
  portal_tagline TEXT,
  address TEXT,
  admin_name TEXT,
  admin_email TEXT,
  admin_nip TEXT,
  plan TEXT DEFAULT 'Enterprise',
  student_quota INTEGER DEFAULT 1500,
  used_students INTEGER DEFAULT 0,
  ai_quota_tokens INTEGER DEFAULT 500000,
  used_ai_tokens INTEGER DEFAULT 0,
  license_expiry TEXT,
  status TEXT DEFAULT 'active',
  server_region TEXT,
  ip_restrictions TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  school_id TEXT REFERENCES tenants(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  email TEXT DEFAULT '',
  role TEXT NOT NULL CHECK (role IN ('developer', 'school_admin', 'teacher', 'student')),
  nip TEXT,
  nisn TEXT,
  subject TEXT,
  class_name TEXT,
  school TEXT,
  phone TEXT,
  avatar TEXT,
  password TEXT,
  device_registered TEXT,
  status TEXT DEFAULT 'active',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS master_classes (
  id TEXT PRIMARY KEY,
  school_id TEXT REFERENCES tenants(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  grade TEXT,
  major TEXT,
  academic_year TEXT,
  homeroom_teacher TEXT,
  student_count INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS questions (
  id TEXT PRIMARY KEY,
  school_id TEXT,
  type TEXT NOT NULL,
  question TEXT NOT NULL,
  rich_html TEXT,
  options JSONB,
  option_images JSONB,
  option_rich_html JSONB,
  correct_answer TEXT NOT NULL,
  explanation TEXT,
  points NUMERIC(6,2) DEFAULT 10,
  subject TEXT,
  topic TEXT,
  grade TEXT,
  cognitive_level TEXT,
  difficulty TEXT,
  approved_by_teacher BOOLEAN DEFAULT TRUE,
  rubric_criteria JSONB,
  package_variant TEXT,
  image_url TEXT,
  image_caption TEXT,
  needs_review BOOLEAN DEFAULT FALSE,
  review_reasons JSONB,
  cropped_area_image_url TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS exams (
  id TEXT PRIMARY KEY,
  school_id TEXT,
  title TEXT NOT NULL,
  subject TEXT NOT NULL,
  grade TEXT,
  target_classes JSONB,
  duration_minutes INTEGER NOT NULL,
  start_time TEXT,
  end_time TEXT,
  teacher_id TEXT,
  teacher_name TEXT,
  questions JSONB DEFAULT '[]'::jsonb,
  status TEXT DEFAULT 'pending_approval',
  anti_cheat_level TEXT DEFAULT 'strict',
  token TEXT,
  enrolled_students_count INTEGER DEFAULT 0,
  passing_score INTEGER DEFAULT 75,
  shuffle_questions BOOLEAN DEFAULT TRUE,
  shuffle_options BOOLEAN DEFAULT TRUE,
  package_type TEXT,
  approved_by_admin BOOLEAN DEFAULT FALSE,
  allow_teacher_monitoring BOOLEAN DEFAULT FALSE,
  allow_review_after_exam BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS exam_attempts (
  id TEXT PRIMARY KEY,
  exam_id TEXT,
  exam_title TEXT,
  student_id TEXT,
  student_name TEXT,
  student_class TEXT,
  start_time TEXT,
  end_time TEXT,
  answers JSONB DEFAULT '{}'::jsonb,
  score NUMERIC,
  max_score NUMERIC,
  violations JSONB DEFAULT '[]'::jsonb,
  status TEXT DEFAULT 'submitted',
  is_remedial BOOLEAN DEFAULT FALSE,
  package_assigned TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS remedial_sessions (
  id TEXT PRIMARY KEY,
  exam_id TEXT,
  exam_title TEXT,
  student_ids JSONB,
  student_names JSONB,
  duration_minutes INTEGER,
  token TEXT,
  status TEXT DEFAULT 'scheduled',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  timestamp TEXT,
  actor TEXT,
  role TEXT,
  action TEXT,
  target TEXT,
  details TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS school_settings (
  id TEXT PRIMARY KEY,
  school_id TEXT,
  max_violations_allowed INTEGER DEFAULT 3,
  require_camera BOOLEAN DEFAULT TRUE,
  require_fullscreen BOOLEAN DEFAULT TRUE,
  prevent_copy_paste BOOLEAN DEFAULT TRUE,
  auto_submit_on_timeout BOOLEAN DEFAULT TRUE,
  anti_cheat_sensitivity TEXT DEFAULT 'Tinggi (Ketat)',
  default_exam_token TEXT DEFAULT 'EXAM-GUARD-2026',
  camera_check_interval_seconds INTEGER DEFAULT 3,
  restrict_school_wifi BOOLEAN DEFAULT FALSE,
  allowed_ip_subnet TEXT DEFAULT '192.168.1.0/24',
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE users ADD COLUMN IF NOT EXISTS subject TEXT;
ALTER TABLE users ALTER COLUMN email DROP NOT NULL;
ALTER TABLE exams ADD COLUMN IF NOT EXISTS allow_teacher_monitoring BOOLEAN DEFAULT FALSE;
ALTER TABLE questions ALTER COLUMN points TYPE NUMERIC(6,2);
ALTER TABLE questions ADD COLUMN IF NOT EXISTS rich_html TEXT;
ALTER TABLE questions ADD COLUMN IF NOT EXISTS option_images JSONB;
ALTER TABLE questions ADD COLUMN IF NOT EXISTS option_rich_html JSONB;
ALTER TABLE questions ADD COLUMN IF NOT EXISTS needs_review BOOLEAN DEFAULT FALSE;
ALTER TABLE questions ADD COLUMN IF NOT EXISTS review_reasons JSONB;
ALTER TABLE questions ADD COLUMN IF NOT EXISTS cropped_area_image_url TEXT;

-- Nonaktifkan RLS sementara atau atur policy akses agar sinkronisasi via Anon Key berjalan lancar
ALTER TABLE tenants DISABLE ROW LEVEL SECURITY;
ALTER TABLE users DISABLE ROW LEVEL SECURITY;
ALTER TABLE master_classes DISABLE ROW LEVEL SECURITY;
ALTER TABLE questions DISABLE ROW LEVEL SECURITY;
ALTER TABLE exams DISABLE ROW LEVEL SECURITY;
ALTER TABLE exam_attempts DISABLE ROW LEVEL SECURITY;
ALTER TABLE remedial_sessions DISABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs DISABLE ROW LEVEL SECURITY;
ALTER TABLE school_settings DISABLE ROW LEVEL SECURITY;`;

export function loadSavedSupabaseConfig(): SupabaseConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        url: String(parsed.url || '').trim(),
        anonKey: String(parsed.anonKey || '').trim(),
        autoSync: parsed.autoSync !== false
      };
    }
  } catch {
    // ignore
  }
  return { url: '', anonKey: '', autoSync: true };
}

export function saveSupabaseConfig(config: SupabaseConfig) {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        url: config.url.trim().replace(/\/+$/, ''),
        anonKey: config.anonKey.trim(),
        autoSync: config.autoSync
      })
    );
  } catch {
    // ignore
  }
}

export function clearSupabaseConfig() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}

const normalizeBaseUrl = (url: string) => {
  let clean = url.trim().replace(/\/+$/, '').replace(/\/rest\/v1$/i, '');
  if (clean && !/^https?:\/\//i.test(clean)) {
    clean = `https://${clean}`;
  }
  return clean;
};

const buildHeaders = (anonKey: string, extra?: Record<string, string>) => ({
  apikey: anonKey.trim(),
  Authorization: `Bearer ${anonKey.trim()}`,
  'Content-Type': 'application/json',
  ...extra
});

async function supabaseFetch(
  config: SupabaseConfig,
  path: string,
  init?: RequestInit
): Promise<any> {
  const baseUrl = normalizeBaseUrl(config.url);
  if (!baseUrl || !config.anonKey.trim()) {
    throw new Error('URL Project dan Anon Key Supabase belum diisi.');
  }

  const res = await safeFetch(
    `${baseUrl}/rest/v1/${path}`,
    {
      ...init,
      headers: buildHeaders(config.anonKey, (init?.headers as Record<string, string>) || {})
    },
    {
      retries: 1,
      retryDelayMs: 650,
      networkErrorMessage:
        'Gagal menghubungi server Supabase (koneksi jaringan/CORS terputus atau URL Project tidak valid). Periksa URL Project & jaringan internet Anda.'
    }
  );

  if (!res.ok) {
    let errDetail = `${res.status} ${res.statusText}`;
    try {
      const errJson = await safeParseResponseJson(res);
      errDetail = errJson.message || errJson.hint || errJson.error || errDetail;
    } catch (parseErr: any) {
      if (parseErr?.message) {
        errDetail = parseErr.message;
      }
    }
    if (res.status === 404 || /relation .* does not exist/i.test(errDetail) || /Could not find the table/i.test(errDetail)) {
      throw new Error(
        `Tabel database belum tersedia di Supabase (${errDetail}). Salin & jalankan Skrip SQL Schema di Supabase SQL Editor.`
      );
    }
    if (res.status === 401 || res.status === 403) {
      throw new Error(`Autentikasi Supabase ditolak (${errDetail}). Periksa kembali URL Project dan Anon Key Anda.`);
    }
    throw new Error(errDetail);
  }

  return await safeParseResponseJson(res);
}

export async function testSupabaseConnection(config: SupabaseConfig): Promise<void> {
  await supabaseFetch(config, 'tenants?select=id&limit=1', { method: 'GET' });
}

// ===================== ROW MAPPERS =====================
const tenantToRow = (t: SchoolTenant) => ({
  id: t.id,
  name: t.name,
  code: t.code,
  slug: t.slug,
  logo_url: t.logoUrl || null,
  portal_tagline: t.portalTagline || null,
  address: t.address || null,
  admin_name: t.adminName || null,
  admin_email: t.adminEmail || null,
  admin_nip: t.adminNip || null,
  plan: t.plan,
  student_quota: t.studentQuota,
  used_students: t.usedStudents,
  ai_quota_tokens: t.aiQuotaTokens,
  used_ai_tokens: t.usedAiTokens,
  license_expiry: t.licenseExpiry,
  status: t.status,
  server_region: t.serverRegion,
  ip_restrictions: t.ipRestrictions || null
});

const rowToTenant = (r: any): SchoolTenant => ({
  id: r.id,
  name: r.name,
  code: r.code,
  slug: r.slug,
  logoUrl: r.logo_url || undefined,
  portalTagline: r.portal_tagline || undefined,
  address: r.address || '',
  adminName: r.admin_name || '',
  adminEmail: r.admin_email || '',
  adminNip: r.admin_nip || '',
  plan: r.plan || 'Enterprise',
  studentQuota: Number(r.student_quota) || 1500,
  usedStudents: Number(r.used_students) || 0,
  aiQuotaTokens: Number(r.ai_quota_tokens) || 500000,
  usedAiTokens: Number(r.used_ai_tokens) || 0,
  licenseExpiry: r.license_expiry || '2027-12-31',
  status: r.status || 'active',
  serverRegion: r.server_region || 'asia-southeast1 (Jakarta)',
  ipRestrictions: r.ip_restrictions || undefined
});

const userToRow = (u: User) => ({
  id: u.id,
  school_id: u.schoolId || null,
  name: u.name,
  email: u.email || '',
  role: u.role,
  nip: u.nip || null,
  nisn: u.nisn || null,
  subject: u.subject || null,
  class_name: u.className || null,
  school: u.school || null,
  phone: u.phone || null,
  avatar: u.avatar || null,
  password: u.password || null,
  device_registered: u.deviceRegistered || null,
  status: u.status || 'active'
});

const rowToUser = (r: any): User => ({
  id: r.id,
  schoolId: r.school_id || undefined,
  name: r.name,
  email: r.email || '',
  role: r.role,
  nip: r.nip || undefined,
  nisn: r.nisn || undefined,
  subject: r.subject || undefined,
  className: r.class_name || undefined,
  school: r.school || undefined,
  phone: r.phone || undefined,
  avatar: r.avatar || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150',
  password: r.password || undefined,
  deviceRegistered: r.device_registered || undefined,
  status: r.status || 'active'
});

const classToRow = (c: MasterClass) => ({
  id: c.id,
  school_id: c.schoolId || null,
  name: c.name,
  grade: c.grade,
  major: c.major,
  academic_year: c.academicYear,
  homeroom_teacher: c.homeroomTeacher,
  student_count: c.studentCount
});

const rowToClass = (r: any): MasterClass => ({
  id: r.id,
  schoolId: r.school_id || undefined,
  name: r.name,
  grade: r.grade || 'XII',
  major: r.major || 'MIPA',
  academicYear: r.academic_year || '2026/2027',
  homeroomTeacher: r.homeroom_teacher || '',
  studentCount: Number(r.student_count) || 0
});

const questionToRow = (q: Question, schoolId?: string) => ({
  id: q.id,
  school_id: schoolId || null,
  type: q.type,
  question: q.question,
  rich_html: q.richHtml || null,
  options: q.options || null,
  option_images: q.optionImages || null,
  option_rich_html: q.optionRichHtml || null,
  correct_answer: q.correctAnswer,
  explanation: q.explanation || '',
  points: Number.isFinite(Number(q.points)) ? Math.round(Number(q.points) * 100) / 100 : 10,
  subject: q.subject || null,
  topic: q.topic || null,
  grade: q.grade || null,
  cognitive_level: q.cognitiveLevel || null,
  difficulty: q.difficulty || null,
  approved_by_teacher: q.approvedByTeacher ?? true,
  rubric_criteria: q.rubricCriteria || null,
  package_variant: q.packageVariant || null,
  image_url: q.imageUrl || null,
  image_caption: q.imageCaption || null,
  needs_review: q.needsReview ?? false,
  review_reasons: q.reviewReasons || null,
  cropped_area_image_url: q.croppedAreaImageUrl || null
});

const rowToQuestion = (r: any): Question => ({
  id: r.id,
  type: r.type,
  question: r.question,
  richHtml: r.rich_html || undefined,
  options: Array.isArray(r.options) ? r.options : undefined,
  optionImages: Array.isArray(r.option_images) ? r.option_images : undefined,
  optionRichHtml: Array.isArray(r.option_rich_html) ? r.option_rich_html : undefined,
  correctAnswer: r.correct_answer,
  explanation: r.explanation || '',
  points: Number.isFinite(Number(r.points)) ? Math.round(Number(r.points) * 100) / 100 : 10,
  subject: r.subject || undefined,
  topic: r.topic || undefined,
  grade: r.grade || undefined,
  cognitiveLevel: r.cognitive_level || undefined,
  difficulty: r.difficulty || undefined,
  approvedByTeacher: r.approved_by_teacher ?? true,
  rubricCriteria: Array.isArray(r.rubric_criteria) ? r.rubric_criteria : undefined,
  packageVariant: r.package_variant || undefined,
  imageUrl: r.image_url || undefined,
  imageCaption: r.image_caption || undefined,
  needsReview: Boolean(r.needs_review),
  reviewReasons: Array.isArray(r.review_reasons) ? r.review_reasons : undefined,
  croppedAreaImageUrl: r.cropped_area_image_url || undefined
});

const examToRow = (e: Exam) => ({
  id: e.id,
  school_id: e.schoolId || null,
  title: e.title,
  subject: e.subject,
  grade: e.grade,
  target_classes: e.targetClasses || [],
  duration_minutes: e.durationMinutes,
  start_time: e.startTime,
  end_time: e.endTime,
  teacher_id: e.teacherId,
  teacher_name: e.teacherName,
  questions: e.questions || [],
  status: e.status,
  anti_cheat_level: e.antiCheatLevel,
  token: e.token || null,
  enrolled_students_count: e.enrolledStudentsCount || 0,
  passing_score: e.passingScore || 75,
  shuffle_questions: e.shuffleQuestions ?? true,
  shuffle_options: e.shuffleOptions ?? true,
  package_type: e.packageType || 'Paket A & B',
  approved_by_admin: e.approvedByAdmin ?? false,
  allow_teacher_monitoring: e.allowTeacherMonitoring ?? false,
  allow_review_after_exam: e.allowReviewAfterExam ?? true
});

const rowToExam = (r: any): Exam => ({
  id: r.id,
  schoolId: r.school_id || undefined,
  title: r.title,
  subject: r.subject,
  grade: r.grade || 'XII',
  targetClasses: Array.isArray(r.target_classes) ? r.target_classes : [],
  durationMinutes: Number(r.duration_minutes) || 60,
  startTime: r.start_time || '',
  endTime: r.end_time || '',
  teacherId: r.teacher_id || '',
  teacherName: r.teacher_name || '',
  questions: Array.isArray(r.questions) ? r.questions : [],
  status: r.status || 'pending_approval',
  antiCheatLevel: r.anti_cheat_level || 'strict',
  token: r.token || undefined,
  enrolledStudentsCount: Number(r.enrolled_students_count) || 0,
  passingScore: Number(r.passing_score) || 75,
  shuffleQuestions: r.shuffle_questions ?? true,
  shuffleOptions: r.shuffle_options ?? true,
  packageType: r.package_type || 'Paket A & B',
  approvedByAdmin: r.approved_by_admin ?? false,
  allowTeacherMonitoring: r.allow_teacher_monitoring ?? false,
  allowReviewAfterExam: r.allow_review_after_exam ?? true
});

const attemptToRow = (a: ExamAttempt) => ({
  id: a.id,
  exam_id: a.examId,
  exam_title: a.examTitle,
  student_id: a.studentId,
  student_name: a.studentName,
  student_class: a.studentClass,
  start_time: a.startTime,
  end_time: a.endTime || null,
  answers: a.answers || {},
  score: a.score ?? 0,
  max_score: a.maxScore,
  violations: a.violations || [],
  status: a.status,
  is_remedial: a.isRemedial ?? false,
  package_assigned: a.packageAssigned || null
});

const rowToAttempt = (r: any): ExamAttempt => ({
  id: r.id,
  examId: r.exam_id,
  examTitle: r.exam_title,
  studentId: r.student_id,
  studentName: r.student_name,
  studentClass: r.student_class,
  startTime: r.start_time,
  endTime: r.end_time || undefined,
  answers: r.answers || {},
  score: r.score !== null && r.score !== undefined ? Number(r.score) : undefined,
  maxScore: Number(r.max_score) || 100,
  violations: Array.isArray(r.violations) ? r.violations : [],
  status: r.status || 'submitted',
  isRemedial: r.is_remedial ?? false,
  packageAssigned: r.package_assigned || undefined
});

const remedialToRow = (rem: RemedialSession) => ({
  id: rem.id,
  exam_id: rem.examId,
  exam_title: rem.examTitle,
  student_ids: rem.studentIds,
  student_names: rem.studentNames,
  duration_minutes: rem.durationMinutes,
  token: rem.token,
  status: rem.status
});

const rowToRemedial = (r: any): RemedialSession => ({
  id: r.id,
  examId: r.exam_id,
  examTitle: r.exam_title,
  studentIds: Array.isArray(r.student_ids) ? r.student_ids : [],
  studentNames: Array.isArray(r.student_names) ? r.student_names : [],
  durationMinutes: Number(r.duration_minutes) || 45,
  token: r.token,
  status: r.status || 'scheduled'
});

const auditToRow = (log: AuditLog) => ({
  id: log.id,
  timestamp: log.timestamp,
  actor: log.actor,
  role: log.role,
  action: log.action,
  target: log.target,
  details: log.details
});

const rowToAudit = (r: any): AuditLog => ({
  id: r.id,
  timestamp: r.timestamp,
  actor: r.actor,
  role: r.role,
  action: r.action,
  target: r.target,
  details: r.details
});

const settingsToRow = (s: SystemSettings, schoolId?: string) => ({
  id: schoolId ? `settings-${schoolId}` : 'default',
  school_id: schoolId || null,
  max_violations_allowed: Number(s.maxViolationsAllowed) || 3,
  require_camera: s.requireCamera ?? true,
  require_fullscreen: s.requireFullscreen ?? true,
  prevent_copy_paste: s.preventCopyPaste ?? true,
  auto_submit_on_timeout: s.autoSubmitOnTimeout ?? true,
  anti_cheat_sensitivity: s.antiCheatSensitivity || 'Tinggi (Ketat)',
  default_exam_token: s.defaultExamToken || 'EXAM-GUARD-2026',
  camera_check_interval_seconds: Number(s.cameraCheckIntervalSeconds) || 3,
  restrict_school_wifi: s.restrictSchoolWiFi ?? false,
  allowed_ip_subnet: s.allowedIpSubnet || '192.168.1.0/24',
  updated_at: new Date().toISOString()
});

const rowToSettings = (r: any): SystemSettings => ({
  maxViolationsAllowed: Number(r.max_violations_allowed) || 3,
  requireCamera: r.require_camera ?? true,
  requireFullscreen: r.require_fullscreen ?? true,
  preventCopyPaste: r.prevent_copy_paste ?? true,
  autoSubmitOnTimeout: r.auto_submit_on_timeout ?? true,
  antiCheatSensitivity: r.anti_cheat_sensitivity || 'Tinggi (Ketat)',
  defaultExamToken: r.default_exam_token || 'EXAM-GUARD-2026',
  cameraCheckIntervalSeconds: Number(r.camera_check_interval_seconds) || 3,
  restrictSchoolWiFi: r.restrict_school_wifi ?? false,
  allowedIpSubnet: r.allowed_ip_subnet || '192.168.1.0/24'
});

// ===================== SYNC OPERATIONS =====================
export async function upsertSupabaseRows(
  config: SupabaseConfig,
  table: string,
  rows: Record<string, any>[]
): Promise<void> {
  if (!rows.length) return;
  // Batch large datasets (e.g. questions/exams with embedded images) into <= 10 rows / <= 1.5MB chunks
  const chunks: Record<string, any>[][] = [];
  let currentChunk: Record<string, any>[] = [];
  let currentBytes = 0;

  for (const row of rows) {
    const rowSize = JSON.stringify(row).length;
    if (currentChunk.length >= 10 || (currentChunk.length > 0 && currentBytes + rowSize > 1_500_000)) {
      chunks.push(currentChunk);
      currentChunk = [];
      currentBytes = 0;
    }
    currentChunk.push(row);
    currentBytes += rowSize;
  }
  if (currentChunk.length > 0) chunks.push(currentChunk);

  for (const chunk of chunks) {
    try {
      await supabaseFetch(config, `${table}?on_conflict=id`, {
        method: 'POST',
        headers: {
          Prefer: 'resolution=merge-duplicates,return=minimal'
        },
        body: JSON.stringify(chunk)
      });
    } catch (err: any) {
      const msg = String(err?.message || '');
      if (/Could not find the '(subject|allow_teacher_monitoring|rich_html|option_images|option_rich_html|needs_review|review_reasons|cropped_area_image_url)' column/i.test(msg)) {
        const sanitizedRows = chunk.map((row) => {
          const copy = { ...row };
          delete copy.subject;
          delete copy.allow_teacher_monitoring;
          delete copy.rich_html;
          delete copy.option_images;
          delete copy.option_rich_html;
          delete copy.needs_review;
          delete copy.review_reasons;
          delete copy.cropped_area_image_url;
          return copy;
        });
        await supabaseFetch(config, `${table}?on_conflict=id`, {
          method: 'POST',
          headers: {
            Prefer: 'resolution=merge-duplicates,return=minimal'
          },
          body: JSON.stringify(sanitizedRows)
        });
        continue;
      }
      throw err;
    }
  }
}

export async function deleteSupabaseRow(
  config: SupabaseConfig,
  table: string,
  id: string
): Promise<void> {
  await supabaseFetch(config, `${table}?id=eq.${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: { Prefer: 'return=minimal' }
  });
}

export interface FullAppPayload {
  tenants: SchoolTenant[];
  users: User[];
  masterClasses: MasterClass[];
  questions: Question[];
  exams: Exam[];
  attempts: ExamAttempt[];
  remedials: RemedialSession[];
  auditLogs: AuditLog[];
  settings?: SystemSettings;
}

export async function pullAllFromSupabase(config: SupabaseConfig): Promise<FullAppPayload> {
  const [
    rawTenants,
    rawUsers,
    rawClasses,
    rawQuestions,
    rawExams,
    rawAttempts,
    rawRemedials,
    rawAudits,
    rawSettings
  ] = await Promise.all([
    supabaseFetch(config, 'tenants?select=*&order=created_at.desc'),
    supabaseFetch(config, 'users?select=*&order=created_at.desc'),
    supabaseFetch(config, 'master_classes?select=*&order=created_at.desc'),
    supabaseFetch(config, 'questions?select=*&order=created_at.desc'),
    supabaseFetch(config, 'exams?select=*&order=created_at.desc'),
    supabaseFetch(config, 'exam_attempts?select=*&order=created_at.desc'),
    supabaseFetch(config, 'remedial_sessions?select=*&order=created_at.desc'),
    supabaseFetch(config, 'audit_logs?select=*&order=created_at.desc&limit=100'),
    supabaseFetch(config, 'school_settings?select=*&limit=1').catch(() => null)
  ]);

  return {
    tenants: (Array.isArray(rawTenants) ? rawTenants : []).map(rowToTenant),
    users: (Array.isArray(rawUsers) ? rawUsers : []).map(rowToUser),
    masterClasses: (Array.isArray(rawClasses) ? rawClasses : []).map(rowToClass),
    questions: (Array.isArray(rawQuestions) ? rawQuestions : []).map(rowToQuestion),
    exams: (Array.isArray(rawExams) ? rawExams : []).map(rowToExam),
    attempts: (Array.isArray(rawAttempts) ? rawAttempts : []).map(rowToAttempt),
    remedials: (Array.isArray(rawRemedials) ? rawRemedials : []).map(rowToRemedial),
    auditLogs: (Array.isArray(rawAudits) ? rawAudits : []).map(rowToAudit),
    settings: Array.isArray(rawSettings) && rawSettings[0] ? rowToSettings(rawSettings[0]) : undefined
  };
}

export async function pushAllToSupabase(
  config: SupabaseConfig,
  data: FullAppPayload
): Promise<void> {
  await upsertSupabaseRows(config, 'tenants', data.tenants.map(tenantToRow));
  await upsertSupabaseRows(config, 'users', data.users.map(userToRow));
  await upsertSupabaseRows(config, 'master_classes', data.masterClasses.map(classToRow));
  await upsertSupabaseRows(
    config,
    'questions',
    data.questions.map((q) => questionToRow(q))
  );
  await upsertSupabaseRows(config, 'exams', data.exams.map(examToRow));
  await upsertSupabaseRows(config, 'exam_attempts', data.attempts.map(attemptToRow));
  await upsertSupabaseRows(config, 'remedial_sessions', data.remedials.map(remedialToRow));
  await upsertSupabaseRows(config, 'audit_logs', data.auditLogs.map(auditToRow));
  if (data.settings) {
    try {
      await upsertSupabaseRows(config, 'school_settings', [settingsToRow(data.settings)]);
    } catch {
      // Ignore if school_settings table has not yet been created in an older Supabase SQL setup
    }
  }
}

export const syncMappers = {
  tenantToRow,
  userToRow,
  classToRow,
  questionToRow,
  examToRow,
  attemptToRow,
  remedialToRow,
  auditToRow,
  settingsToRow
};
