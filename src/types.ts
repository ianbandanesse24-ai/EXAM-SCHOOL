export type UserRole = 'developer' | 'school_admin' | 'teacher' | 'student';

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  avatar: string;
  className?: string; // For students e.g. "XII MIPA 1"
  school?: string;
  schoolId?: string;
  phone?: string;
  status?: 'active' | 'inactive';
  nip?: string; // For developer, school admin, teacher
  nisn?: string; // For students
  password?: string;
  deviceRegistered?: string; // Device binding identifier
}

export type QuestionType = 'multiple_choice' | 'essay' | 'true_false' | 'fill_blank' | 'matching';

export type CognitiveLevel = 'C1 (Mengingat)' | 'C2 (Memahami)' | 'C3 (Menerapkan)' | 'C4 (Menganalisis)' | 'C5 (Mengevaluasi)' | 'C6 (Mencipta)';

export interface Question {
  id: string;
  type: QuestionType;
  question: string;
  options?: string[];
  correctAnswer: string;
  explanation: string;
  points: number;
  subject?: string;
  topic?: string;
  grade?: string;
  cognitiveLevel?: CognitiveLevel;
  difficulty?: 'Mudah' | 'Sedang' | 'Sulit';
  approvedByTeacher?: boolean;
  rubricCriteria?: string[]; // For essay grading
  packageVariant?: 'A' | 'B' | 'C' | 'Semua';
  imageUrl?: string; // Uploaded image or AI-generated educational diagram
  imageCaption?: string;
}

export interface Exam {
  id: string;
  title: string;
  subject: string;
  grade: string;
  targetClasses?: string[]; // e.g. ["XII MIPA 1", "XII MIPA 2"]
  durationMinutes: number;
  startTime: string;
  endTime: string;
  teacherId: string;
  teacherName: string;
  questions: Question[];
  status: 'draft' | 'pending_approval' | 'active' | 'upcoming' | 'completed';
  antiCheatLevel: 'strict' | 'standard' | 'relaxed';
  token?: string;
  enrolledStudentsCount?: number;
  passingScore?: number; // KKM e.g. 75
  shuffleQuestions?: boolean;
  shuffleOptions?: boolean;
  packageType?: 'Tunggal' | 'Paket A & B' | 'Paket Acak';
  approvedByAdmin?: boolean;
  allowReviewAfterExam?: boolean; // Siswa boleh lihat pembahasan setelah ujian selesai
  schoolId?: string;
}

export interface ExamAttempt {
  id: string;
  examId: string;
  examTitle: string;
  studentId: string;
  studentName: string;
  studentClass: string;
  startTime: string;
  endTime?: string;
  answers: Record<string, string>; // questionId -> answer
  score?: number;
  maxScore: number;
  violations: ViolationLog[];
  status: 'in_progress' | 'submitted' | 'auto_submitted' | 'disqualified';
  isRemedial?: boolean;
  lastSavedAt?: string;
  packageAssigned?: 'A' | 'B';
}

export interface ViolationLog {
  id: string;
  timestamp: string;
  type: 'tab_switch' | 'fullscreen_exit' | 'multiple_faces' | 'face_absent' | 'copy_paste_attempt' | 'ip_mismatch';
  details: string;
  severity: 'low' | 'medium' | 'high';
  studentName?: string;
  examTitle?: string;
}

export interface SystemSettings {
  maxViolationsAllowed: number;
  requireCamera: boolean;
  requireFullscreen: boolean;
  preventCopyPaste: boolean;
  autoSubmitOnTimeout: boolean;
  antiCheatSensitivity: 'Tinggi (Ketat)' | 'Sedang (Standar)' | 'Rendah (Fleksibel)';
  defaultExamToken: string;
  cameraCheckIntervalSeconds: number;
  restrictSchoolWiFi?: boolean;
  allowedIpSubnet?: string;
}

export interface SchoolTenant {
  id: string;
  name: string;
  code: string;
  slug: string; // Dedicated login URL slug e.g. "sman1-jakarta" -> /sekolah/sman1-jakarta
  logoUrl?: string; // School emblem / logo configured by Developer
  portalTagline?: string; // Custom portal welcome/tagline configured by Developer
  address: string;
  adminName: string;
  adminEmail: string;
  adminNip: string;
  plan: 'Starter' | 'Pro' | 'Enterprise';
  studentQuota: number;
  usedStudents: number;
  aiQuotaTokens: number;
  usedAiTokens: number;
  licenseExpiry: string;
  status: 'active' | 'inactive' | 'suspended';
  serverRegion: string;
  ipRestrictions?: string;
}

export interface ServerHealthMetric {
  cpuUsage: number;
  memoryUsage: number;
  activeSockets: number;
  storageUsedGb: number;
  latencyMs: number;
  status: 'Normal' | 'High Load' | 'Critical';
}

export interface AuditLog {
  id: string;
  timestamp: string;
  actor: string;
  role: UserRole;
  action: string;
  target: string;
  details: string;
}

export interface MasterClass {
  id: string;
  schoolId?: string;
  name: string;
  grade: string;
  major: string;
  academicYear: string;
  homeroomTeacher: string;
  studentCount: number;
}

export interface RemedialSession {
  id: string;
  examId: string;
  examTitle: string;
  studentIds: string[];
  studentNames: string[];
  durationMinutes: number;
  token: string;
  status: 'scheduled' | 'active' | 'completed';
}

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  time: string;
  read: boolean;
  type: 'warning' | 'info' | 'success';
}
