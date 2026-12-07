import {
  SchoolTenant,
  User,
  MasterClass,
  Question,
  Exam,
  ExamAttempt,
  RemedialSession,
  AuditLog
} from '../types';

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
  email TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('developer', 'school_admin', 'teacher', 'student')),
  nip TEXT,
  nisn TEXT,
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
  options JSONB,
  correct_answer TEXT NOT NULL,
  explanation TEXT,
  points INTEGER DEFAULT 10,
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

-- Nonaktifkan RLS sementara atau atur policy akses agar sinkronisasi via Anon Key berjalan lancar
ALTER TABLE tenants DISABLE ROW LEVEL SECURITY;
ALTER TABLE users DISABLE ROW LEVEL SECURITY;
ALTER TABLE master_classes DISABLE ROW LEVEL SECURITY;
ALTER TABLE questions DISABLE ROW LEVEL SECURITY;
ALTER TABLE exams DISABLE ROW LEVEL SECURITY;
ALTER TABLE exam_attempts DISABLE ROW LEVEL SECURITY;
ALTER TABLE remedial_sessions DISABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs DISABLE ROW LEVEL SECURITY;`;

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

const normalizeBaseUrl = (url: string) => url.trim().replace(/\/+$/, '');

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

  const res = await fetch(`${baseUrl}/rest/v1/${path}`, {
    ...init,
    headers: buildHeaders(config.anonKey, (init?.headers as Record<string, string>) || {})
  });

  if (!res.ok) {
    let errDetail = `${res.status} ${res.statusText}`;
    try {
      const errJson = await res.json();
      errDetail = errJson.message || errJson.hint || errJson.error || errDetail;
    } catch {
      // ignore parse failure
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

  const text = await res.text();
  return text ? JSON.parse(text) : null;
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
  email: u.email,
  role: u.role,
  nip: u.nip || null,
  nisn: u.nisn || null,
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
  email: r.email,
  role: r.role,
  nip: r.nip || undefined,
  nisn: r.nisn || undefined,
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
  options: q.options || null,
  correct_answer: q.correctAnswer,
  explanation: q.explanation || '',
  points: q.points || 10,
  subject: q.subject || null,
  topic: q.topic || null,
  grade: q.grade || null,
  cognitive_level: q.cognitiveLevel || null,
  difficulty: q.difficulty || null,
  approved_by_teacher: q.approvedByTeacher ?? true,
  rubric_criteria: q.rubricCriteria || null,
  package_variant: q.packageVariant || null,
  image_url: q.imageUrl || null,
  image_caption: q.imageCaption || null
});

const rowToQuestion = (r: any): Question => ({
  id: r.id,
  type: r.type,
  question: r.question,
  options: Array.isArray(r.options) ? r.options : undefined,
  correctAnswer: r.correct_answer,
  explanation: r.explanation || '',
  points: Number(r.points) || 10,
  subject: r.subject || undefined,
  topic: r.topic || undefined,
  grade: r.grade || undefined,
  cognitiveLevel: r.cognitive_level || undefined,
  difficulty: r.difficulty || undefined,
  approvedByTeacher: r.approved_by_teacher ?? true,
  rubricCriteria: Array.isArray(r.rubric_criteria) ? r.rubric_criteria : undefined,
  packageVariant: r.package_variant || undefined,
  imageUrl: r.image_url || undefined,
  imageCaption: r.image_caption || undefined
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

// ===================== SYNC OPERATIONS =====================
export async function upsertSupabaseRows(
  config: SupabaseConfig,
  table: string,
  rows: Record<string, any>[]
): Promise<void> {
  if (!rows.length) return;
  await supabaseFetch(config, `${table}?on_conflict=id`, {
    method: 'POST',
    headers: {
      Prefer: 'resolution=merge-duplicates,return=minimal'
    },
    body: JSON.stringify(rows)
  });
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
    rawAudits
  ] = await Promise.all([
    supabaseFetch(config, 'tenants?select=*&order=created_at.desc'),
    supabaseFetch(config, 'users?select=*&order=created_at.desc'),
    supabaseFetch(config, 'master_classes?select=*&order=created_at.desc'),
    supabaseFetch(config, 'questions?select=*&order=created_at.desc'),
    supabaseFetch(config, 'exams?select=*&order=created_at.desc'),
    supabaseFetch(config, 'exam_attempts?select=*&order=created_at.desc'),
    supabaseFetch(config, 'remedial_sessions?select=*&order=created_at.desc'),
    supabaseFetch(config, 'audit_logs?select=*&order=created_at.desc&limit=100')
  ]);

  return {
    tenants: (rawTenants || []).map(rowToTenant),
    users: (rawUsers || []).map(rowToUser),
    masterClasses: (rawClasses || []).map(rowToClass),
    questions: (rawQuestions || []).map(rowToQuestion),
    exams: (rawExams || []).map(rowToExam),
    attempts: (rawAttempts || []).map(rowToAttempt),
    remedials: (rawRemedials || []).map(rowToRemedial),
    auditLogs: (rawAudits || []).map(rowToAudit)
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
}

export const syncMappers = {
  tenantToRow,
  userToRow,
  classToRow,
  questionToRow,
  examToRow,
  attemptToRow,
  remedialToRow,
  auditToRow
};
