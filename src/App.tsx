import React, { useState, useEffect } from 'react';
import { Sidebar } from './components/Sidebar';
import { Header } from './components/Header';
import { DashboardOverview } from './components/DashboardOverview';
import { DeveloperView } from './components/developerView/DeveloperView';
import { SchoolAdminView } from './components/schoolAdminView/SchoolAdminView';
import { TeacherView } from './components/teacherView/TeacherView';
import { StudentPortalView } from './components/studentView/StudentPortalView';
import { LiveProctoringView } from './components/LiveProctoringView';
import { GradesReportView } from './components/GradesReportView';
import { ExamRoom } from './components/ExamRoom';
import { ExamResults } from './components/ExamResults';
import { LoginScreen } from './components/LoginScreen';
import { 
  MOCK_USERS, 
  MOCK_EXAMS, 
  MOCK_ATTEMPTS, 
  MOCK_LIVE_VIOLATIONS, 
  MOCK_NOTIFICATIONS, 
  MOCK_SYSTEM_SETTINGS,
  MOCK_TENANTS,
  MOCK_SERVER_HEALTH,
  MOCK_AUDIT_LOGS,
  MOCK_MASTER_CLASSES,
  MOCK_REMEDIALS
} from './mockData';
import { 
  User, 
  UserRole, 
  Exam, 
  Question, 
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
import {
  SupabaseConfig,
  SupabaseSyncStatus,
  loadSavedSupabaseConfig,
  saveSupabaseConfig,
  clearSupabaseConfig,
  testSupabaseConnection,
  pullAllFromSupabase,
  pushAllToSupabase,
  upsertSupabaseRows,
  deleteSupabaseRow,
  syncMappers
} from './services/supabaseSync';

const extractSchoolSlugFromLocation = (): string | null => {
  if (typeof window === 'undefined') return null;
  const pathMatch = window.location.pathname.match(/^\/sekolah\/([^/?#]+)/i);
  if (pathMatch && pathMatch[1]) {
    return decodeURIComponent(pathMatch[1]).toLowerCase();
  }
  const params = new URLSearchParams(window.location.search);
  const querySlug = params.get('school');
  return querySlug ? querySlug.trim().toLowerCase() : null;
};

export default function App() {
  const initialSlug = extractSchoolSlugFromLocation();
  const [activeSchoolSlug, setActiveSchoolSlug] = useState<string | null>(initialSlug);

  // If accessed via a dedicated school URL (/sekolah/:slug), land directly on that school's login page
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => !initialSlug);
  const [currentUser, setCurrentUser] = useState<User>(MOCK_USERS[0]); 
  const [currentTab, setCurrentTab] = useState<string>('dashboard');

  // Core Data States
  const [users, setUsers] = useState<User[]>(MOCK_USERS);
  const [tenants, setTenants] = useState<SchoolTenant[]>(MOCK_TENANTS);
  const [serverHealth, setServerHealth] = useState<ServerHealthMetric>(MOCK_SERVER_HEALTH);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>(MOCK_AUDIT_LOGS);
  const [masterClasses, setMasterClasses] = useState<MasterClass[]>(MOCK_MASTER_CLASSES);
  const [remedials, setRemedials] = useState<RemedialSession[]>(MOCK_REMEDIALS);
  const [exams, setExams] = useState<Exam[]>(MOCK_EXAMS);
  const [attempts, setAttempts] = useState<ExamAttempt[]>(MOCK_ATTEMPTS);
  const [violations, setViolations] = useState<ViolationLog[]>(MOCK_LIVE_VIOLATIONS);
  const [settings, setSettings] = useState<SystemSettings>(MOCK_SYSTEM_SETTINGS);
  const [notifications, setNotifications] = useState<AppNotification[]>(MOCK_NOTIFICATIONS);
  const [isDarkMode, setIsDarkMode] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Questions Pool (with Bloom's taxonomy & subjects)
  const [questions, setQuestions] = useState<Question[]>(() => {
    const list: Question[] = [];
    MOCK_EXAMS.forEach((e) => {
      e.questions.forEach((q) => {
        list.push({ ...q, subject: e.subject });
      });
    });
    return list;
  });

  // Active Exam Taking & Result Certificate View
  const [activeExamTaking, setActiveExamTaking] = useState<Exam | null>(null);
  const [viewingResult, setViewingResult] = useState<ExamAttempt | null>(null);

  // Supabase Integration State
  const [supabaseConfig, setSupabaseConfig] = useState<SupabaseConfig>(() => loadSavedSupabaseConfig());
  const [supabaseStatus, setSupabaseStatus] = useState<SupabaseSyncStatus>(() => {
    const saved = loadSavedSupabaseConfig();
    if (saved.url && saved.anonKey) {
      return {
        state: 'syncing',
        message: 'Menghubungkan ke project Supabase tersimpan...'
      };
    }
    return {
      state: 'unconfigured',
      message: 'Masukkan URL Project & Anon Key Supabase untuk mengaktifkan sinkronisasi database otomatis.'
    };
  });

  const applyPulledSupabaseData = (remote: Awaited<ReturnType<typeof pullAllFromSupabase>>) => {
    if (remote.tenants.length > 0 || remote.users.length > 0) {
      setTenants(remote.tenants);
      // Always guarantee Developer super-admin login remains available
      const hasDev = remote.users.some((u) => u.role === 'developer');
      setUsers(hasDev ? remote.users : [...MOCK_USERS, ...remote.users]);
    }
    if (remote.masterClasses.length > 0) setMasterClasses(remote.masterClasses);
    if (remote.questions.length > 0) setQuestions(remote.questions);
    if (remote.exams.length > 0) setExams(remote.exams);
    if (remote.attempts.length > 0) setAttempts(remote.attempts);
    if (remote.remedials.length > 0) setRemedials(remote.remedials);
    if (remote.auditLogs.length > 0) setAuditLogs(remote.auditLogs);
  };

  const syncRowsBackground = async (
    table: string,
    rows: Record<string, any>[],
    cfgOverride?: SupabaseConfig
  ) => {
    const cfg = cfgOverride || supabaseConfig;
    if (!cfg.url || !cfg.anonKey || !cfg.autoSync) return;
    setSupabaseStatus((prev) => ({ ...prev, state: 'syncing' }));
    try {
      await upsertSupabaseRows(cfg, table, rows);
      setSupabaseStatus({
        state: 'connected',
        message: `Tersinkronisasi otomatis ke ${cfg.url}`,
        lastSyncedAt: new Date().toLocaleTimeString()
      });
    } catch (err: any) {
      setSupabaseStatus({
        state: 'error',
        message: err.message || 'Gagal sinkronisasi otomatis ke Supabase.'
      });
    }
  };

  const deleteRowBackground = async (table: string, id: string) => {
    if (!supabaseConfig.url || !supabaseConfig.anonKey || !supabaseConfig.autoSync) return;
    try {
      await deleteSupabaseRow(supabaseConfig, table, id);
      setSupabaseStatus({
        state: 'connected',
        message: `Tersinkronisasi otomatis ke ${supabaseConfig.url}`,
        lastSyncedAt: new Date().toLocaleTimeString()
      });
    } catch (err: any) {
      setSupabaseStatus({
        state: 'error',
        message: err.message || 'Gagal menghapus data di Supabase.'
      });
    }
  };

  // Auto-connect & pull on app startup if Supabase config exists (localStorage or server env)
  useEffect(() => {
    let cancelled = false;
    const initSupabase = async () => {
      let cfg = loadSavedSupabaseConfig();
      if (!cfg.url || !cfg.anonKey) {
        try {
          const envRes = await fetch('/api/supabase/env');
          if (envRes.ok) {
            const envData = await envRes.json();
            if (envData.url && envData.anonKey) {
              cfg = { url: envData.url, anonKey: envData.anonKey, autoSync: true };
              saveSupabaseConfig(cfg);
              if (!cancelled) setSupabaseConfig(cfg);
            }
          }
        } catch {
          // ignore
        }
      }

      if (!cfg.url || !cfg.anonKey) return;

      try {
        if (!cancelled) {
          setSupabaseStatus({ state: 'syncing', message: 'Mengambil data terbaru dari Supabase...' });
        }
        const remote = await pullAllFromSupabase(cfg);
        if (cancelled) return;
        applyPulledSupabaseData(remote);
        setSupabaseStatus({
          state: 'connected',
          message: `Tersinkronisasi otomatis ke ${cfg.url}`,
          lastSyncedAt: new Date().toLocaleTimeString()
        });
      } catch (err: any) {
        if (!cancelled) {
          setSupabaseStatus({
            state: 'error',
            message: err.message || 'Gagal terhubung ke Supabase.'
          });
        }
      }
    };
    initSupabase();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleSaveAndTestSupabase = async (cfg: SupabaseConfig) => {
    setSupabaseStatus({ state: 'syncing', message: 'Menguji koneksi dan memeriksa tabel Supabase...' });
    try {
      await testSupabaseConnection(cfg);
      saveSupabaseConfig(cfg);
      setSupabaseConfig(cfg);
      const remote = await pullAllFromSupabase(cfg);
      // If remote is completely empty and local has developer or newly created data, push local developer user
      if (remote.tenants.length === 0 && remote.users.length === 0) {
        await pushAllToSupabase(cfg, {
          tenants,
          users,
          masterClasses,
          questions,
          exams,
          attempts,
          remedials,
          auditLogs
        });
      } else {
        applyPulledSupabaseData(remote);
      }
      setSupabaseStatus({
        state: 'connected',
        message: `Terhubung & tersinkronisasi otomatis dengan ${cfg.url}`,
        lastSyncedAt: new Date().toLocaleTimeString()
      });
      addNotification('Supabase Terhubung', 'Database berhasil tersinkronisasi otomatis dengan Supabase.', 'success');
    } catch (err: any) {
      setSupabaseStatus({
        state: 'error',
        message: err.message || 'Gagal menghubungkan ke Supabase.'
      });
      throw err;
    }
  };

  const handlePullFromSupabase = async () => {
    setSupabaseStatus({ state: 'syncing', message: 'Menarik data terbaru dari Supabase...' });
    try {
      const remote = await pullAllFromSupabase(supabaseConfig);
      applyPulledSupabaseData(remote);
      setSupabaseStatus({
        state: 'connected',
        message: `Tersinkronisasi otomatis ke ${supabaseConfig.url}`,
        lastSyncedAt: new Date().toLocaleTimeString()
      });
    } catch (err: any) {
      setSupabaseStatus({ state: 'error', message: err.message });
      throw err;
    }
  };

  const handlePushAllToSupabase = async () => {
    setSupabaseStatus({ state: 'syncing', message: 'Mengirim seluruh data ke Supabase...' });
    try {
      await pushAllToSupabase(supabaseConfig, {
        tenants,
        users,
        masterClasses,
        questions,
        exams,
        attempts,
        remedials,
        auditLogs
      });
      setSupabaseStatus({
        state: 'connected',
        message: `Tersinkronisasi otomatis ke ${supabaseConfig.url}`,
        lastSyncedAt: new Date().toLocaleTimeString()
      });
    } catch (err: any) {
      setSupabaseStatus({ state: 'error', message: err.message });
      throw err;
    }
  };

  const handleDisconnectSupabase = () => {
    clearSupabaseConfig();
    setSupabaseConfig({ url: '', anonKey: '', autoSync: true });
    setSupabaseStatus({
      state: 'unconfigured',
      message: 'Koneksi Supabase diputuskan. Masukkan URL Project & Anon Key untuk menyambungkan kembali.'
    });
  };

  // Listen to browser back/forward navigation
  useEffect(() => {
    const onPopState = () => {
      const slug = extractSchoolSlugFromLocation();
      setActiveSchoolSlug(slug);
      if (slug) {
        setIsAuthenticated(false);
        setActiveExamTaking(null);
        setViewingResult(null);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const activeSchoolTenant = activeSchoolSlug
    ? tenants.find((t) => t.slug.toLowerCase() === activeSchoolSlug.toLowerCase()) || null
    : null;
  const unknownSchoolSlug = activeSchoolSlug && !activeSchoolTenant ? activeSchoolSlug : null;

  const navigateToSchoolPortal = (slug: string | null) => {
    if (slug) {
      window.history.pushState({}, '', `/sekolah/${slug}`);
      setActiveSchoolSlug(slug.toLowerCase());
      setIsAuthenticated(false);
      setActiveExamTaking(null);
      setViewingResult(null);
      setCurrentTab('dashboard');
    } else {
      window.history.pushState({}, '', '/');
      setActiveSchoolSlug(null);
      setIsAuthenticated(false);
      setActiveExamTaking(null);
      setViewingResult(null);
      setCurrentTab('dashboard');
    }
  };

  // Sync Dark mode with HTML document
  useEffect(() => {
    if (isDarkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [isDarkMode]);

  // Switch role handler (stays inside active school tenant if currently viewing a school portal)
  const handleSwitchRole = (role: UserRole) => {
    const targetSchoolId = activeSchoolTenant?.id || (currentUser.role !== 'developer' ? currentUser.schoolId : undefined);
    const found =
      (role !== 'developer' && targetSchoolId
        ? users.find((u) => u.role === role && u.schoolId === targetSchoolId)
        : undefined) || users.find((u) => u.role === role);

    if (found) {
      if (role === 'developer' && activeSchoolSlug) {
        window.history.pushState({}, '', '/');
        setActiveSchoolSlug(null);
      }
      setCurrentUser(found);
      setActiveExamTaking(null);
      setViewingResult(null);
      setCurrentTab('dashboard');
      addNotification('Peran Dialihkan', `Beralih ke akun ${found.name} (${found.role.replace('_', ' ')}).`, 'info');
    }
  };

  // Notification helper
  const addNotification = (title: string, message: string, type: AppNotification['type']) => {
    const newNotif: AppNotification = {
      id: `notif-${Date.now()}`,
      title,
      message,
      time: 'Baru saja',
      read: false,
      type
    };
    setNotifications((prev) => [newNotif, ...prev]);
  };

  const handleMarkNotificationRead = (id: string) => {
    setNotifications((prev) => prev.map((n) => n.id === id ? { ...n, read: true } : n));
  };

  const handleClearAllNotifications = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  };

  // Audit Log helper
  const handleRecordAudit = (action: string, target: string, details: string) => {
    const log: AuditLog = {
      id: `aud-${Date.now()}`,
      timestamp: new Date().toISOString().replace('T', ' ').substring(0, 19),
      actor: currentUser.name,
      role: currentUser.role,
      action,
      target,
      details
    };
    setAuditLogs((prev) => [log, ...prev]);
    syncRowsBackground('audit_logs', [syncMappers.auditToRow(log)]);
  };

  // ===================== DEVELOPER HANDLERS =====================
  const handleAddTenant = (tenant: SchoolTenant, adminPassword?: string) => {
    setTenants((prev) => [tenant, ...prev]);
    // Also create initial school admin user account with Developer-assigned password
    const newAdminUser: User = {
      id: `user-admin-${Date.now()}`,
      name: tenant.adminName,
      email: tenant.adminEmail,
      nip: tenant.adminNip || `NIP-${Date.now()}`,
      password: adminPassword || 'admin123',
      role: 'school_admin',
      school: tenant.name,
      schoolId: tenant.id,
      avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150',
      status: 'active',
      phone: '+62 812-0000-1111'
    };
    setUsers((prev) => [newAdminUser, ...prev]);
    syncRowsBackground('tenants', [syncMappers.tenantToRow(tenant)]);
    syncRowsBackground('users', [syncMappers.userToRow(newAdminUser)]);
    addNotification('Sekolah Berhasil Didaftarkan', `Tenant ${tenant.name}, URL /sekolah/${tenant.slug}, dan akun Admin (${tenant.adminEmail}) aktif.`, 'success');
  };

  const handleUpdateTenant = (updated: SchoolTenant, adminPassword?: string) => {
    const existing = tenants.find((t) => t.id === updated.id);
    setTenants((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
    syncRowsBackground('tenants', [syncMappers.tenantToRow(updated)]);

    // Sync Admin Sekolah account info if changed by Developer
    const mapUserForTenant = (u: User): User => {
      if (u.role === 'school_admin' && u.schoolId === updated.id) {
        return {
          ...u,
          name: updated.adminName,
          email: updated.adminEmail,
          nip: updated.adminNip || u.nip,
          school: updated.name,
          ...(adminPassword ? { password: adminPassword } : {})
        };
      }
      if (u.schoolId === updated.id) {
        return { ...u, school: updated.name };
      }
      return u;
    };

    const updatedUsersList = users
      .filter((u) => u.schoolId === updated.id)
      .map(mapUserForTenant);

    setUsers((prev) => prev.map(mapUserForTenant));
    if (updatedUsersList.length > 0) {
      syncRowsBackground('users', updatedUsersList.map(syncMappers.userToRow));
    }

    if (existing && existing.slug !== updated.slug) {
      handleRecordAudit('UPDATE_SCHOOL_URL', updated.name, `URL Portal Sekolah diubah dari /sekolah/${existing.slug} menjadi /sekolah/${updated.slug}.`);
      if (activeSchoolSlug === existing.slug) {
        window.history.replaceState({}, '', `/sekolah/${updated.slug}`);
        setActiveSchoolSlug(updated.slug);
      }
    }
    addNotification('Data Sekolah Diperbarui', `Pengaturan, logo, dan URL sekolah ${updated.name} berhasil disimpan.`, 'info');
  };

  const handleDeleteTenant = (id: string) => {
    const target = tenants.find((t) => t.id === id);
    setTenants((prev) => prev.filter((t) => t.id !== id));
    deleteRowBackground('tenants', id);
    if (target) {
      addNotification('Sekolah Dihapus', `Tenant sekolah ${target.name} telah dinonaktifkan dari platform.`, 'warning');
    }
  };

  // ===================== SCHOOL ADMIN HANDLERS =====================
  const handleApproveExam = (examId: string) => {
    const targetExam = exams.find((e) => e.id === examId);
    setExams((prev) =>
      prev.map((e) =>
        e.id === examId
          ? { ...e, approvedByAdmin: true, status: 'active' }
          : e
      )
    );
    if (targetExam) {
      syncRowsBackground('exams', [
        syncMappers.examToRow({ ...targetExam, approvedByAdmin: true, status: 'active' })
      ]);
    }
    handleRecordAudit(
      'APPROVE_EXAM',
      targetExam?.title || examId,
      `Admin Sekolah menyetujui jadwal ujian dan mengaktifkan token pengerjaan.`
    );
    addNotification('Ujian Disetujui', `Ujian "${targetExam?.title || examId}" telah disetujui dan siap dikerjakan siswa.`, 'success');
  };

  const handleRejectExam = (examId: string) => {
    const targetExam = exams.find((e) => e.id === examId);
    setExams((prev) =>
      prev.map((e) =>
        e.id === examId
          ? { ...e, approvedByAdmin: false, status: 'draft' }
          : e
      )
    );
    if (targetExam) {
      syncRowsBackground('exams', [
        syncMappers.examToRow({ ...targetExam, approvedByAdmin: false, status: 'draft' })
      ]);
    }
    handleRecordAudit(
      'REJECT_EXAM',
      targetExam?.title || examId,
      `Admin Sekolah mengembalikan draf ujian untuk revisi guru.`
    );
    addNotification('Ujian Dikembalikan', `Ujian "${targetExam?.title || examId}" dikembalikan ke draf guru untuk diperbaiki.`, 'warning');
  };

  const handleAddClass = (newClass: MasterClass) => {
    setMasterClasses((prev) => [newClass, ...prev]);
    syncRowsBackground('master_classes', [syncMappers.classToRow(newClass)]);
    handleRecordAudit('ADD_MASTER_CLASS', newClass.name, `Menambahkan kelas baru pada tahun ajaran ${newClass.academicYear}.`);
    addNotification('Kelas Baru Ditambahkan', `Kelas ${newClass.name} (${newClass.major}) berhasil didaftarkan.`, 'success');
  };

  const handleAddUser = (user: User) => {
    setUsers((prev) => [...prev, user]);
    syncRowsBackground('users', [syncMappers.userToRow(user)]);
    handleRecordAudit('ADD_USER', `${user.name} (${user.role})`, `Menambahkan akun baru ke sistem sekolah.`);
    addNotification('Pengguna Ditambahkan', `${user.name} (${user.role}) berhasil didaftarkan.`, 'success');
  };

  const handleUpdateUser = (updatedUser: User) => {
    setUsers((prev) => prev.map((u) => (u.id === updatedUser.id ? updatedUser : u)));
    syncRowsBackground('users', [syncMappers.userToRow(updatedUser)]);
    handleRecordAudit('UPDATE_USER', updatedUser.name, `Memperbarui data / reset perangkat akun.`);
    addNotification('Akun Diperbarui', `Data akun ${updatedUser.name} berhasil diperbarui.`, 'info');
  };

  // ===================== TEACHER HANDLERS =====================
  const handleAddQuestion = (q: Question) => {
    setQuestions((prev) => [q, ...prev]);
    syncRowsBackground('questions', [syncMappers.questionToRow(q, currentUser.schoolId)]);
    addNotification('Bank Soal Diperbarui', `Soal baru level ${q.cognitiveLevel || 'C3'} untuk materi ${q.subject || 'Umum'} disimpan.`, 'success');
  };

  const handleDeleteQuestion = (id: string) => {
    setQuestions((prev) => prev.filter((q) => q.id !== id));
    deleteRowBackground('questions', id);
  };

  const handleUpdateQuestion = (updated: Question) => {
    setQuestions((prev) => prev.map((q) => (q.id === updated.id ? updated : q)));
    syncRowsBackground('questions', [syncMappers.questionToRow(updated, currentUser.schoolId)]);
  };

  const handleAddExam = (exam: Exam) => {
    setExams((prev) => [exam, ...prev]);
    syncRowsBackground('exams', [syncMappers.examToRow(exam)]);
    handleRecordAudit('CREATE_EXAM', exam.title, `Guru ${exam.teacherName} mengajukan ujian baru dengan KKM ${exam.passingScore || 75}.`);
    addNotification('Ujian Diajukan ke Admin', `Ujian "${exam.title}" berhasil disusun dan menunggu persetujuan Admin Sekolah.`, 'info');
  };

  const handleAddRemedial = (rem: RemedialSession) => {
    setRemedials((prev) => [rem, ...prev]);
    syncRowsBackground('remedial_sessions', [syncMappers.remedialToRow(rem)]);
    handleRecordAudit('CREATE_REMEDIAL', rem.examTitle, `Membuka sesi remedial untuk ${rem.studentNames.length} siswa dengan token ${rem.token}.`);
    addNotification('Sesi Remedial Dibuka', `Remedial "${rem.examTitle}" aktif dengan token ${rem.token}.`, 'success');
  };

  // ===================== STUDENT & EXAM ROOM HANDLERS =====================
  const handleStartExamFromStudent = (exam: Exam, tokenEntered: string) => {
    setActiveExamTaking(exam);
    handleRecordAudit('START_EXAM', exam.title, `Siswa ${currentUser.name} memasuki ruang ujian dengan token terverifikasi.`);
    addNotification('Ujian Dimulai', `Ruang ujian ${exam.title} terbuka dalam mode penguncian layar penuh.`, 'info');
  };

  const handleSubmitExamAttempt = (attempt: ExamAttempt) => {
    setAttempts((prev) => [attempt, ...prev]);
    syncRowsBackground('exam_attempts', [syncMappers.attemptToRow(attempt)]);
    if (attempt.violations.length > 0) {
      setViolations((prev) => [...attempt.violations, ...prev]);
    }
    setActiveExamTaking(null);
    setViewingResult(attempt);
    handleRecordAudit('SUBMIT_EXAM', attempt.examTitle, `Siswa ${attempt.studentName} menyelesaikan ujian dengan nilai ${attempt.score}/${attempt.maxScore}.`);
    addNotification('Ujian Selesai', `Lembar ujian Anda telah terkoreksi otomatis dengan nilai ${attempt.score}.`, 'success');
  };

  // Live Proctoring Actions
  const handleSendWarning = (studentName: string) => {
    const warningViolation: ViolationLog = {
      id: `v-warn-${Date.now()}`,
      timestamp: new Date().toLocaleTimeString(),
      type: 'tab_switch',
      details: `Peringatan pengawas ruang dikirim ke layar ${studentName}`,
      severity: 'medium',
      studentName,
      examTitle: 'Matematika Peminatan'
    };
    setViolations((prev) => [warningViolation, ...prev]);
    addNotification('Peringatan Dikirim', `Peringatan proctoring dikirimkan ke layar ${studentName}.`, 'warning');
  };

  const handleDisqualify = (studentName: string) => {
    const disqViolation: ViolationLog = {
      id: `v-disq-${Date.now()}`,
      timestamp: new Date().toLocaleTimeString(),
      type: 'face_absent',
      details: `Siswa didiskualifikasi secara manual oleh dewan pengawas.`,
      severity: 'high',
      studentName,
      examTitle: 'Matematika Peminatan'
    };
    setViolations((prev) => [disqViolation, ...prev]);
    addNotification('Siswa Didiskualifikasi', `Siswa ${studentName} dikeluarkan dari sesi ujian aktif.`, 'warning');
  };

  // If not logged in, render the dedicated Login Screen (platform or school-specific URL)
  if (!isAuthenticated) {
    return (
      <LoginScreen
        users={users}
        activeSchoolTenant={activeSchoolTenant}
        unknownSchoolSlug={unknownSchoolSlug}
        tenants={tenants}
        onSelectSchoolPortal={navigateToSchoolPortal}
        onLoginSuccess={(user) => {
          setCurrentUser(user);
          setIsAuthenticated(true);
          setCurrentTab('dashboard');
          addNotification('Login Berhasil', `Selamat datang, ${user.name} (${user.role.replace('_', ' ')}).`, 'success');
        }}
      />
    );
  }

  // If taking exam full screen (locked mode with autosave & webcam proctoring)
  if (activeExamTaking) {
    return (
      <ExamRoom
        exam={activeExamTaking}
        studentName={currentUser.name}
        studentClass={currentUser.className || 'XII MIPA 1'}
        onSubmitAttempt={handleSubmitExamAttempt}
        onCancel={() => setActiveExamTaking(null)}
      />
    );
  }

  // If viewing exam score & certificate results
  if (viewingResult) {
    return (
      <div className="min-h-screen bg-[#E5EFF3] dark:bg-[#0E1A22] p-4 sm:p-8 flex flex-col font-sans">
        <main className="flex-1 max-w-4xl mx-auto w-full">
          <ExamResults
            attempt={viewingResult}
            onBackToDashboard={() => setViewingResult(null)}
          />
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#DDE8ED] dark:bg-[#0B151C] p-2 sm:p-6 lg:p-8 flex flex-col justify-center items-center font-sans antialiased text-slate-800 dark:text-slate-100 transition-colors">
      {/* Outer App Frame (Exact presentation from uploaded Nirmal Kumar UI Designer photo) */}
      <div className="w-full max-w-[1440px] bg-white dark:bg-[#152733] border border-slate-300/80 dark:border-slate-800 rounded-3xl shadow-2xl overflow-hidden flex flex-col md:flex-row min-h-[880px] transition-colors">
        {/* Left Sidebar */}
        <Sidebar
          currentTab={currentTab}
          setCurrentTab={setCurrentTab}
          currentUser={currentUser}
          onLogout={() => setIsAuthenticated(false)}
        />

        {/* Right Main Body */}
        <div className="flex-1 flex flex-col min-w-0 bg-[#F3F7F9] dark:bg-[#162731] transition-colors">
          {/* Top Header */}
          <Header
            currentUser={currentUser}
            onSwitchRole={handleSwitchRole}
            isDarkMode={isDarkMode}
            onToggleDarkMode={() => setIsDarkMode(!isDarkMode)}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            notifications={notifications}
            onMarkNotificationAsRead={handleMarkNotificationRead}
            onClearAllNotifications={handleClearAllNotifications}
            onLogout={() => setIsAuthenticated(false)}
          />

          {/* Dynamic Content View Area mapped to 4 Roles & Respective Tasks */}
          <main className="flex-1 p-6 sm:p-8 overflow-y-auto">
            {/* ROLE 1: DEVELOPER (SUPER ADMIN PLATFORM) */}
            {currentUser.role === 'developer' && (
              <DeveloperView
                tenants={tenants}
                onAddTenant={handleAddTenant}
                onUpdateTenant={handleUpdateTenant}
                onDeleteTenant={handleDeleteTenant}
                serverHealth={serverHealth}
                auditLogs={auditLogs}
                onRecordAudit={handleRecordAudit}
                activeTabKey={currentTab}
                onOpenSchoolPortal={(t) => navigateToSchoolPortal(t.slug)}
                supabaseConfig={supabaseConfig}
                supabaseStatus={supabaseStatus}
                onSaveAndTestSupabase={handleSaveAndTestSupabase}
                onPullFromSupabase={handlePullFromSupabase}
                onPushAllToSupabase={handlePushAllToSupabase}
                onDisconnectSupabase={handleDisconnectSupabase}
              />
            )}

            {/* ROLE 2: ADMIN SEKOLAH */}
            {currentUser.role === 'school_admin' && (
              <SchoolAdminView
                currentUser={currentUser}
                tenant={tenants.find((t) => t.id === currentUser.schoolId) || tenants[0]}
                users={users}
                onAddUser={handleAddUser}
                onUpdateUser={handleUpdateUser}
                exams={exams}
                onApproveExam={handleApproveExam}
                onRejectExam={handleRejectExam}
                masterClasses={masterClasses}
                onAddClass={handleAddClass}
                settings={settings}
                onUpdateSettings={(newSet) => {
                  setSettings(newSet);
                  handleRecordAudit('UPDATE_SCHOOL_POLICY', 'Kebijakan Anti-Nyontek', 'Memperbarui aturan batas pelanggaran dan Wi-Fi sekolah.');
                  addNotification('Kebijakan Diperbarui', 'Aturan anti-nyontek sekolah telah diterapkan.', 'success');
                }}
                attempts={attempts}
                violations={violations}
                activeTabKey={currentTab}
              />
            )}

            {/* ROLE 3: GURU */}
            {currentUser.role === 'teacher' && (
              <>
                {/* Live Proctoring View for Teacher */}
                {currentTab === 'proctoring' && (
                  <LiveProctoringView
                    violations={violations}
                    onSendWarning={handleSendWarning}
                    onDisqualify={handleDisqualify}
                  />
                )}

                {/* Grades & Item Discrimination Report */}
                {currentTab === 'grades' && (
                  <GradesReportView
                    attempts={attempts}
                  />
                )}

                {/* Question Bank, AI Generator Approval, Exam Composition, Remedial */}
                {currentTab !== 'proctoring' && currentTab !== 'grades' && (
                  <TeacherView
                    currentUser={currentUser}
                    questions={questions}
                    onAddQuestion={handleAddQuestion}
                    onUpdateQuestion={handleUpdateQuestion}
                    onDeleteQuestion={handleDeleteQuestion}
                    exams={exams.filter((e) => !currentUser.schoolId || !e.schoolId || e.schoolId === currentUser.schoolId)}
                    onAddExam={(exam) => handleAddExam({ ...exam, schoolId: currentUser.schoolId || 'sch-1' })}
                    masterClasses={masterClasses.filter((c) => !currentUser.schoolId || !c.schoolId || c.schoolId === currentUser.schoolId)}
                    remedials={remedials}
                    onAddRemedial={handleAddRemedial}
                    activeTabKey={currentTab}
                  />
                )}
              </>
            )}

            {/* ROLE 4: SISWA */}
            {currentUser.role === 'student' && (
              <StudentPortalView
                currentUser={currentUser}
                exams={exams.filter((e) => e.approvedByAdmin && (!currentUser.schoolId || !e.schoolId || e.schoolId === currentUser.schoolId))}
                onStartExam={handleStartExamFromStudent}
                attempts={attempts}
                onViewResult={(attempt) => setViewingResult(attempt)}
              />
            )}
          </main>
        </div>
      </div>
    </div>
  );
}
