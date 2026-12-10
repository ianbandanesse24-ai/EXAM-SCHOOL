import React, { useState, useEffect } from 'react';
import { Sidebar } from './components/Sidebar';
import { Header, AutoSaveStatus } from './components/Header';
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
import { safeParseResponseJson } from './utils/safeFetchJson';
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
  syncMappers,
  loadPersistedAppState,
  savePersistedAppState
} from './services/supabaseSync';

const mergeById = <T extends { id: string }>(local: T[], remote: T[]): T[] => {
  const map = new Map<string, T>();
  for (const item of local) {
    if (item?.id) map.set(item.id, item);
  }
  for (const item of remote) {
    if (item?.id) {
      const prev = map.get(item.id);
      map.set(item.id, prev ? { ...prev, ...item } : item);
    }
  }
  return Array.from(map.values());
};

const ensureDeveloperUser = (list: User[]): User[] => {
  const hasDev = list.some(
    (u) => u.role === 'developer' && (u.email || '').toLowerCase() === (MOCK_USERS[0].email || '').toLowerCase()
  );
  return hasDev ? list : [MOCK_USERS[0], ...list];
};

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

const ACTIVE_STUDENT_SESSION_KEY = 'examguard_active_student_session_v1';

interface ActiveStudentSession {
  userId: string;
  examId: string;
  token: string;
}

const loadActiveStudentSession = (): ActiveStudentSession | null => {
  try {
    const raw = localStorage.getItem(ACTIVE_STUDENT_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed?.userId && parsed?.examId) return parsed as ActiveStudentSession;
  } catch {
    // ignore
  }
  return null;
};

const saveActiveStudentSession = (session: ActiveStudentSession | null) => {
  try {
    if (!session) {
      localStorage.removeItem(ACTIVE_STUDENT_SESSION_KEY);
    } else {
      localStorage.setItem(ACTIVE_STUDENT_SESSION_KEY, JSON.stringify(session));
    }
  } catch {
    // ignore
  }
};

const stripExamAnswerKeys = (exam: Exam): Exam => ({
  ...exam,
  questions: Array.isArray(exam.questions)
    ? exam.questions.map((q) => {
        const { correctAnswer: _ca, explanation: _ex, rubricCriteria: _rc, ...safeQ } = q;
        return safeQ as Question;
      })
    : [],
});

const ACTIVE_AUTH_SESSION_KEY = 'examguard_active_auth_session_v1';
const DARK_MODE_STORAGE_KEY = 'examguard_dark_mode_v1';

interface SavedAuthSession {
  userId: string;
  isAuthenticated: boolean;
  currentTab: string;
}

const loadSavedAuthSession = (): SavedAuthSession | null => {
  try {
    const raw = localStorage.getItem(ACTIVE_AUTH_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') return parsed as SavedAuthSession;
  } catch {
    // ignore
  }
  return null;
};

const saveAuthSession = (session: SavedAuthSession) => {
  try {
    localStorage.setItem(ACTIVE_AUTH_SESSION_KEY, JSON.stringify(session));
  } catch {
    // ignore
  }
};

export default function App() {
  const initialSlug = extractSchoolSlugFromLocation();
  const [activeSchoolSlug, setActiveSchoolSlug] = useState<string | null>(initialSlug);
  const [initialPersisted] = useState(() => loadPersistedAppState());
  const [initialAuthSession] = useState(() => loadSavedAuthSession());
  const hasHydratedServerRef = React.useRef(false);

  // Core Data States (hydrated synchronously from localStorage so saved schools & rules never vanish on reload)
  const [users, setUsers] = useState<User[]>(() =>
    ensureDeveloperUser(initialPersisted?.users?.length ? initialPersisted.users : MOCK_USERS)
  );
  const [tenants, setTenants] = useState<SchoolTenant[]>(() =>
    initialPersisted?.tenants?.length ? initialPersisted.tenants : MOCK_TENANTS
  );
  const [serverHealth, setServerHealth] = useState<ServerHealthMetric>(MOCK_SERVER_HEALTH);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>(() =>
    initialPersisted?.auditLogs?.length ? initialPersisted.auditLogs : MOCK_AUDIT_LOGS
  );
  const [masterClasses, setMasterClasses] = useState<MasterClass[]>(() =>
    initialPersisted?.masterClasses?.length ? initialPersisted.masterClasses : MOCK_MASTER_CLASSES
  );
  const [remedials, setRemedials] = useState<RemedialSession[]>(() =>
    initialPersisted?.remedials?.length ? initialPersisted.remedials : MOCK_REMEDIALS
  );
  const [exams, setExams] = useState<Exam[]>(() =>
    initialPersisted?.exams?.length ? initialPersisted.exams : MOCK_EXAMS
  );
  const [attempts, setAttempts] = useState<ExamAttempt[]>(() =>
    initialPersisted?.attempts?.length ? initialPersisted.attempts : MOCK_ATTEMPTS
  );
  const [violations, setViolations] = useState<ViolationLog[]>(() =>
    initialPersisted?.violations?.length ? initialPersisted.violations : MOCK_LIVE_VIOLATIONS
  );
  const [settings, setSettings] = useState<SystemSettings>(() =>
    initialPersisted?.settings ? { ...MOCK_SYSTEM_SETTINGS, ...initialPersisted.settings } : MOCK_SYSTEM_SETTINGS
  );
  const [notifications, setNotifications] = useState<AppNotification[]>(MOCK_NOTIFICATIONS);
  const [isDarkMode, setIsDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem(DARK_MODE_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [autoSaveStatus, setAutoSaveStatus] = useState<AutoSaveStatus>({ state: 'saved' });

  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => {
    if (initialAuthSession && typeof initialAuthSession.isAuthenticated === 'boolean') {
      return initialAuthSession.isAuthenticated;
    }
    return !initialSlug;
  });
  const [currentUser, setCurrentUser] = useState<User>(() => {
    const baseUsers = ensureDeveloperUser(initialPersisted?.users?.length ? initialPersisted.users : MOCK_USERS);
    if (initialAuthSession?.userId) {
      const matched = baseUsers.find((u) => u.id === initialAuthSession.userId);
      if (matched) return matched;
    }
    return baseUsers[0];
  });
  const [currentTab, setCurrentTab] = useState<string>(() => initialAuthSession?.currentTab || 'dashboard');

  // Questions Pool (respect explicit empty state once initialized so deletions persist across reload)
  const [questions, setQuestions] = useState<Question[]>(() => {
    if (initialPersisted?.questionsInitialized && Array.isArray(initialPersisted.questions)) {
      return initialPersisted.questions;
    }
    if (initialPersisted?.questions?.length) return initialPersisted.questions;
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
  const [activeAttemptTaking, setActiveAttemptTaking] = useState<ExamAttempt | null>(null);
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

  // Non-destructive merge: NEVER wipe saved schools, users, policies, or exam records
  const applyPulledSupabaseData = (remote: Awaited<ReturnType<typeof pullAllFromSupabase>>) => {
    if (remote.tenants.length > 0) {
      setTenants((prev) => mergeById(prev, remote.tenants));
    }
    if (remote.users.length > 0) {
      setUsers((prev) => ensureDeveloperUser(mergeById(prev, remote.users)));
    }
    if (remote.masterClasses.length > 0) {
      setMasterClasses((prev) => mergeById(prev, remote.masterClasses));
    }
    if (remote.questions.length > 0) {
      setQuestions((prev) => mergeById(prev, remote.questions));
    }
    if (remote.exams.length > 0) {
      setExams((prev) => mergeById(prev, remote.exams));
    }
    if (remote.attempts.length > 0) {
      setAttempts((prev) => mergeById(prev, remote.attempts));
    }
    if (remote.remedials.length > 0) {
      setRemedials((prev) => mergeById(prev, remote.remedials));
    }
    if (remote.auditLogs.length > 0) {
      setAuditLogs((prev) => mergeById(prev, remote.auditLogs));
    }
    if (remote.settings) {
      setSettings((prev) => ({ ...prev, ...remote.settings }));
    }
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

  // Hydrate persisted app state from server disk (/api/state) on mount
  useEffect(() => {
    let cancelled = false;
    const loadServerState = async () => {
      try {
        const roleQuery = currentUser.role === 'student' ? '?role=student' : '';
        const res = await fetch(`/api/state${roleQuery}`);
        if (res.ok) {
          const data = await safeParseResponseJson(res);
          if (!cancelled && data?.exists && data?.state) {
            const s = data.state;
            const localUpdated = String(initialPersisted?.updatedAt || '');
            const serverUpdated = String(s.updatedAt || '');
            const preferServer = !localUpdated || (serverUpdated && serverUpdated >= localUpdated);

            if (Array.isArray(s.tenants) && (s.tenants.length > 0 || preferServer)) {
              setTenants((prev) => (preferServer ? s.tenants : mergeById(prev, s.tenants)));
            }
            if (Array.isArray(s.users) && (s.users.length > 0 || preferServer)) {
              setUsers((prev) =>
                ensureDeveloperUser(preferServer ? s.users : mergeById(prev, s.users))
              );
            }
            if (Array.isArray(s.masterClasses) && (s.masterClasses.length > 0 || preferServer)) {
              setMasterClasses((prev) => (preferServer ? s.masterClasses : mergeById(prev, s.masterClasses)));
            }
            if (Array.isArray(s.questions)) {
              setQuestions((prev) => (preferServer ? s.questions : mergeById(prev, s.questions)));
            }
            if (Array.isArray(s.exams) && (s.exams.length > 0 || preferServer)) {
              setExams((prev) => (preferServer ? s.exams : mergeById(prev, s.exams)));
            }
            if (Array.isArray(s.attempts) && s.attempts.length > 0) {
              setAttempts((prev) => mergeById(prev, s.attempts));
            }
            if (Array.isArray(s.violations) && s.violations.length > 0) {
              setViolations((prev) => mergeById(prev, s.violations));
            }
            if (Array.isArray(s.remedials) && (s.remedials.length > 0 || preferServer)) {
              setRemedials((prev) => (preferServer ? s.remedials : mergeById(prev, s.remedials)));
            }
            if (Array.isArray(s.auditLogs) && s.auditLogs.length > 0) {
              setAuditLogs((prev) => mergeById(prev, s.auditLogs));
            }
            if (s.settings && typeof s.settings === 'object') {
              setSettings((prev) => ({ ...prev, ...s.settings }));
            }
          } else if (!cancelled && data && data.exists === false && currentUser.role !== 'student') {
            // Seed server disk on first run so student exam delivery & server grading have baseline exams
            fetch('/api/state', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                __replaceCollections: true,
                tenants,
                users,
                masterClasses,
                questions,
                exams,
                attempts,
                violations,
                remedials,
                auditLogs,
                settings,
              }),
            }).catch(() => {});
          }
        }
      } catch {
        // ignore network error cleanly
      } finally {
        if (!cancelled) {
          hasHydratedServerRef.current = true;
        }
      }
    };
    loadServerState();
    return () => {
      cancelled = true;
    };
  }, []);

  // Automatically restore active student exam session if page was reloaded mid-exam
  const hasRestoredStudentSessionRef = React.useRef(false);
  useEffect(() => {
    if (hasRestoredStudentSessionRef.current) return;
    const savedSession = loadActiveStudentSession();
    if (!savedSession) {
      hasRestoredStudentSessionRef.current = true;
      return;
    }
    const targetUser = users.find((u) => u.id === savedSession.userId);
    if (!targetUser) return;
    hasRestoredStudentSessionRef.current = true;

    (async () => {
      try {
        const res = await fetch(`/api/student/exams/${encodeURIComponent(savedSession.examId)}/start`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            studentId: targetUser.id,
            studentName: targetUser.name,
            studentClass: targetUser.className || 'XII MIPA 1',
            token: savedSession.token,
          }),
        });
        const data = await safeParseResponseJson(res);
        if (res.ok && data?.success && data?.exam) {
          setCurrentUser(targetUser);
          setIsAuthenticated(true);
          if (data.attempt && data.attempt.status !== 'in_progress') {
            saveActiveStudentSession(null);
            setAttempts((prev) => mergeById(prev, [data.attempt]));
            setViewingResult(data.attempt);
          } else {
            setActiveAttemptTaking(data.attempt || null);
            setActiveExamTaking(stripExamAnswerKeys(data.exam));
            if (data.attempt) {
              setAttempts((prev) => mergeById(prev, [data.attempt]));
            }
          }
        } else {
          saveActiveStudentSession(null);
        }
      } catch {
        // Keep session info for next manual retry if transient network issue
      }
    })();
  }, [users]);

  // Automatically persist core app state to localStorage + server disk (/api/state) whenever it changes.
  // CRITICAL: When acting as student, NEVER overwrite server exams/questions with stripped objects!
  const latestServerSyncPayloadRef = React.useRef<Record<string, any> | null>(null);
  useEffect(() => {
    if (currentUser.role !== 'student') {
      const fullPayload = {
        __replaceCollections: true,
        tenants,
        users,
        masterClasses,
        questions,
        exams,
        attempts,
        violations,
        remedials,
        auditLogs,
        settings,
      };
      savePersistedAppState(fullPayload);
      latestServerSyncPayloadRef.current = fullPayload;

      if (!hasHydratedServerRef.current) return;
      setAutoSaveStatus((prev) => ({ ...prev, state: 'saving' }));
      const timer = setTimeout(() => {
        fetch('/api/state', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(fullPayload),
        })
          .then((r) => {
            if (r.ok) {
              setAutoSaveStatus({ state: 'saved', lastSavedAt: new Date().toLocaleTimeString() });
            } else {
              setAutoSaveStatus((prev) => ({ ...prev, state: 'error' }));
            }
          })
          .catch(() => {
            setAutoSaveStatus((prev) => ({ ...prev, state: 'error' }));
          });
      }, 300);

      return () => clearTimeout(timer);
    }

    if (!hasHydratedServerRef.current) return;
    const studentSafePayload = {
      attempts,
      violations,
    };
    latestServerSyncPayloadRef.current = studentSafePayload;
    const timer = setTimeout(() => {
      fetch('/api/state', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(studentSafePayload),
      })
        .then((r) => {
          if (r.ok) {
            setAutoSaveStatus({ state: 'saved', lastSavedAt: new Date().toLocaleTimeString() });
          }
        })
        .catch(() => {});
    }, 450);
    return () => clearTimeout(timer);
  }, [currentUser.role, tenants, users, masterClasses, questions, exams, attempts, violations, remedials, auditLogs, settings]);

  // Flush any pending unsaved changes immediately when closing/reloading tab
  useEffect(() => {
    const flushPendingState = () => {
      if (!hasHydratedServerRef.current || !latestServerSyncPayloadRef.current) return;
      if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
        try {
          navigator.sendBeacon(
            '/api/state',
            new Blob([JSON.stringify(latestServerSyncPayloadRef.current)], { type: 'application/json' })
          );
        } catch {
          // ignore
        }
      }
    };
    window.addEventListener('beforeunload', flushPendingState);
    window.addEventListener('pagehide', flushPendingState);
    return () => {
      window.removeEventListener('beforeunload', flushPendingState);
      window.removeEventListener('pagehide', flushPendingState);
    };
  }, []);

  // Automatically persist active auth session & tab across reloads
  useEffect(() => {
    saveAuthSession({
      userId: currentUser.id,
      isAuthenticated,
      currentTab,
    });
  }, [currentUser.id, isAuthenticated, currentTab]);

  // Auto-connect & pull on app startup (prefer server Secrets if configured, else saved localStorage config)
  useEffect(() => {
    let cancelled = false;
    const initSupabase = async () => {
      let cfg = loadSavedSupabaseConfig();
      try {
        const envRes = await fetch('/api/supabase/env');
        if (envRes.ok) {
          const envData = await safeParseResponseJson(envRes);
          if (envData.url && envData.anonKey) {
            cfg = { url: envData.url, anonKey: envData.anonKey, autoSync: cfg.autoSync ?? true };
            saveSupabaseConfig(cfg);
            if (!cancelled) setSupabaseConfig(cfg);
          }
        }
      } catch {
        // ignore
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
      // If remote is completely empty and local has developer or registered schools/rules, push local data
      if (remote.tenants.length === 0 && remote.users.length === 0) {
        await pushAllToSupabase(cfg, {
          tenants,
          users,
          masterClasses,
          questions,
          exams,
          attempts,
          remedials,
          auditLogs,
          settings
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
        auditLogs,
        settings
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

  // Sync Dark mode with HTML document & localStorage
  useEffect(() => {
    try {
      localStorage.setItem(DARK_MODE_STORAGE_KEY, String(isDarkMode));
    } catch {
      // ignore
    }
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

  // Registered schools are NEVER deleted permanently; instead, they are archived/deactivated safely
  const handleDeleteTenant = (id: string) => {
    const target = tenants.find((t) => t.id === id);
    if (!target) return;
    const archived: SchoolTenant = { ...target, status: 'inactive' };
    setTenants((prev) => prev.map((t) => (t.id === id ? archived : t)));
    syncRowsBackground('tenants', [syncMappers.tenantToRow(archived)]);
    addNotification(
      'Sekolah Dinonaktifkan (Data Tetap Tersimpan)',
      `Data & peraturan sekolah ${target.name} tetap tersimpan aman dan status portal diubah ke nonaktif.`,
      'info'
    );
  };

  // ===================== SCHOOL ADMIN HANDLERS =====================
  const handleApproveExam = (examId: string, updatedSchedule?: Partial<Exam>) => {
    const targetExam = exams.find((e) => e.id === examId);
    const approvedExam = targetExam ? { ...targetExam, ...(updatedSchedule || {}), approvedByAdmin: true, status: 'active' as const } : null;
    setExams((prev) =>
      prev.map((e) =>
        e.id === examId
          ? { ...e, ...(updatedSchedule || {}), approvedByAdmin: true, status: 'active' }
          : e
      )
    );
    if (approvedExam) {
      syncRowsBackground('exams', [syncMappers.examToRow(approvedExam)]);
      fetch('/api/state', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ exams: [approvedExam] }),
      }).catch(() => {});
    }
    handleRecordAudit(
      'APPROVE_EXAM',
      targetExam?.title || examId,
      `Admin Sekolah mengatur jadwal ujian dan menyetujui pengaktifan.`
    );
    addNotification('Ujian Disetujui', `Ujian "${targetExam?.title || examId}" telah dijadwalkan, disetujui, dan aktif untuk siswa.`, 'success');
  };

  const handleRejectExam = (examId: string) => {
    const targetExam = exams.find((e) => e.id === examId);
    setExams((prev) =>
      prev.map((e) =>
        e.id === examId
          ? { ...e, approvedByAdmin: false, allowTeacherMonitoring: false, status: 'draft' }
          : e
      )
    );
    if (targetExam) {
      syncRowsBackground('exams', [
        syncMappers.examToRow({ ...targetExam, approvedByAdmin: false, allowTeacherMonitoring: false, status: 'draft' })
      ]);
    }
    handleRecordAudit(
      'REJECT_EXAM',
      targetExam?.title || examId,
      `Admin Sekolah mengembalikan draf ujian untuk revisi guru.`
    );
    addNotification('Ujian Dikembalikan', `Ujian "${targetExam?.title || examId}" dikembalikan ke draf guru untuk diperbaiki.`, 'warning');
  };

  const handleToggleExamTeacherMonitoring = (examId: string, allow: boolean) => {
    const targetExam = exams.find((e) => e.id === examId);
    setExams((prev) =>
      prev.map((e) =>
        e.id === examId ? { ...e, allowTeacherMonitoring: allow } : e
      )
    );
    if (targetExam) {
      syncRowsBackground('exams', [
        syncMappers.examToRow({ ...targetExam, allowTeacherMonitoring: allow })
      ]);
    }
    handleRecordAudit(
      'TOGGLE_TEACHER_MONITORING',
      targetExam?.title || examId,
      allow
        ? `Admin Sekolah mengizinkan Guru Mapel ${targetExam?.subject || ''} memonitoring ujian.`
        : `Admin Sekolah mencabut izin monitoring Guru Mapel pada ujian ${targetExam?.title || examId}.`
    );
    addNotification(
      allow ? 'Izin Monitoring Guru Mapel Aktif' : 'Izin Monitoring Guru Mapel Dinonaktifkan',
      allow
        ? `Guru mata pelajaran ${targetExam?.subject || ''} kini dapat memonitoring "${targetExam?.title || examId}".`
        : `Monitoring "${targetExam?.title || examId}" kini dikembalikan khusus untuk Admin Sekolah.`,
      allow ? 'success' : 'info'
    );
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

  const handleAddUsersBulk = (newUsers: User[]) => {
    if (!newUsers.length) return;
    setUsers((prev) => mergeById(prev, newUsers));
    syncRowsBackground('users', newUsers.map(syncMappers.userToRow));
    handleRecordAudit('IMPORT_USERS', `${newUsers.length} Akun Roster`, `Mengimpor ${newUsers.length} akun pengguna secara massal.`);
    addNotification('Import Roster Berhasil', `${newUsers.length} akun pengguna berhasil disimpan.`, 'success');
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

  const handleAddQuestionsBulk = (qs: Question[]) => {
    if (!qs.length) return;
    setQuestions((prev) => [...qs.slice().reverse(), ...prev]);
    syncRowsBackground(
      'questions',
      qs.map((q) => syncMappers.questionToRow(q, currentUser.schoolId))
    );
    addNotification('Bank Soal Diperbarui', `${qs.length} butir soal terverifikasi berhasil disimpan otomatis.`, 'success');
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
    fetch('/api/state', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ exams: [exam] }),
    }).catch(() => {});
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
  const handleStartExamFromStudent = async (exam: Exam, tokenEntered: string) => {
    // Call server endpoint to verify token, start/resume attempt, and fetch sanitized questions WITHOUT answer keys
    const res = await fetch(`/api/student/exams/${encodeURIComponent(exam.id)}/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        studentId: currentUser.id,
        studentName: currentUser.name,
        studentClass: currentUser.className || 'XII MIPA 1',
        token: tokenEntered,
      }),
    });
    const data = await safeParseResponseJson(res);
    if (!res.ok || !data?.success || !data?.exam) {
      throw new Error(data?.error || 'Token ujian salah atau ujian belum siap di server.');
    }

    if (data.attempt && data.attempt.status !== 'in_progress') {
      setAttempts((prev) => mergeById(prev, [data.attempt]));
      setViewingResult(data.attempt);
      return;
    }

    saveActiveStudentSession({
      userId: currentUser.id,
      examId: exam.id,
      token: tokenEntered,
    });
    if (data.attempt) {
      setAttempts((prev) => mergeById(prev, [data.attempt]));
      setActiveAttemptTaking(data.attempt);
    } else {
      setActiveAttemptTaking(null);
    }
    setActiveExamTaking(stripExamAnswerKeys(data.exam));
    handleRecordAudit('START_EXAM', exam.title, `Siswa ${currentUser.name} memasuki ruang ujian dengan token terverifikasi.`);
    addNotification('Ujian Dimulai', `Ruang ujian ${exam.title} terbuka dalam mode penguncian layar penuh.`, 'info');
  };

  const handleSubmitExamAttempt = (attempt: ExamAttempt) => {
    saveActiveStudentSession(null);
    setAttempts((prev) => mergeById(prev, [attempt]));
    syncRowsBackground('exam_attempts', [syncMappers.attemptToRow(attempt)]);
    if (attempt.violations.length > 0) {
      setViolations((prev) => mergeById(prev, attempt.violations));
    }
    setActiveExamTaking(null);
    setActiveAttemptTaking(null);
    setViewingResult(attempt);
    handleRecordAudit('SUBMIT_EXAM', attempt.examTitle, `Siswa ${attempt.studentName} menyelesaikan ujian dengan nilai ${attempt.score}/${attempt.maxScore}.`);
    addNotification('Ujian Selesai', `Lembar ujian Anda telah terkoreksi otomatis di server dengan nilai ${attempt.score}.`, 'success');
  };

  // Live Proctoring Actions
  const handleSendWarning = (studentName: string, examTitle?: string) => {
    const warningViolation: ViolationLog = {
      id: `v-warn-${Date.now()}`,
      timestamp: new Date().toLocaleTimeString(),
      type: 'tab_switch',
      details: `Peringatan pengawas ruang dikirim ke layar ${studentName}`,
      severity: 'medium',
      studentName,
      examTitle: examTitle || 'Ujian Sekolah'
    };
    setViolations((prev) => [warningViolation, ...prev]);
    addNotification('Peringatan Dikirim', `Peringatan proctoring dikirimkan ke layar ${studentName}.`, 'warning');
  };

  const handleDisqualify = (studentName: string, examTitle?: string) => {
    const disqViolation: ViolationLog = {
      id: `v-disq-${Date.now()}`,
      timestamp: new Date().toLocaleTimeString(),
      type: 'face_absent',
      details: `Siswa didiskualifikasi secara manual oleh pengawas.`,
      severity: 'high',
      studentName,
      examTitle: examTitle || 'Ujian Sekolah'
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
          if (user.role === 'student') {
            setExams((prev) => prev.map(stripExamAnswerKeys));
            setQuestions((prev) =>
              prev.map((q) => {
                const { correctAnswer: _ca, explanation: _ex, rubricCriteria: _rc, ...safeQ } = q;
                return safeQ as Question;
              })
            );
            fetch('/api/state?role=student')
              .then((r) => (r.ok ? safeParseResponseJson(r) : null))
              .then((d) => {
                if (d?.exists && d?.state?.exams) {
                  setExams((prev) => mergeById(prev, d.state.exams).map(stripExamAnswerKeys));
                }
              })
              .catch(() => {});
          }
          addNotification('Login Berhasil', `Selamat datang, ${user.name} (${user.role.replace('_', ' ')}).`, 'success');
        }}
      />
    );
  }

  // If taking exam full screen (locked mode with autosave & webcam proctoring; NO answer keys inside activeExamTaking)
  if (activeExamTaking) {
    return (
      <ExamRoom
        exam={stripExamAnswerKeys(activeExamTaking)}
        studentId={currentUser.id}
        studentName={currentUser.name}
        studentClass={currentUser.className || 'XII MIPA 1'}
        settings={settings}
        initialAttempt={activeAttemptTaking}
        onSubmitAttempt={handleSubmitExamAttempt}
        onCancel={() => {
          saveActiveStudentSession(null);
          setActiveExamTaking(null);
          setActiveAttemptTaking(null);
        }}
      />
    );
  }

  // If viewing exam score & certificate results
  if (viewingResult) {
    const matchedExam = exams.find((e) => e.id === viewingResult.examId);
    return (
      <div className="min-h-screen bg-[#E5EFF3] dark:bg-[#0E1A22] p-4 sm:p-8 flex flex-col font-sans">
        <main className="flex-1 max-w-4xl mx-auto w-full">
          <ExamResults
            attempt={viewingResult}
            passingScore={matchedExam?.passingScore ?? 75}
            onBackToDashboard={() => setViewingResult(null)}
          />
        </main>
      </div>
    );
  }

  const canTeacherMonitor =
    currentUser.role === 'teacher' &&
    exams.some((ex) => {
      const sameSchool = !currentUser.schoolId || !ex.schoolId || ex.schoolId === currentUser.schoolId;
      if (!sameSchool || !ex.approvedByAdmin || !ex.allowTeacherMonitoring) return false;
      const ownerMatch = ex.teacherId === currentUser.id;
      const subjectMatch =
        Boolean(currentUser.subject) &&
        ex.subject.trim().toLowerCase() === currentUser.subject!.trim().toLowerCase();
      return ownerMatch || subjectMatch;
    });

  return (
    <div className="min-h-screen bg-[#DDE8ED] dark:bg-[#0B151C] p-2 sm:p-6 lg:p-8 flex flex-col justify-center items-center font-sans antialiased text-slate-800 dark:text-slate-100 transition-colors">
      {/* Outer App Frame (Exact presentation from uploaded Nirmal Kumar UI Designer photo) */}
      <div className="w-full max-w-[1440px] bg-white dark:bg-[#152733] border border-slate-300/80 dark:border-slate-800 rounded-3xl shadow-2xl overflow-hidden flex flex-col md:flex-row min-h-[880px] transition-colors">
        {/* Left Sidebar */}
        <Sidebar
          currentTab={currentTab}
          setCurrentTab={setCurrentTab}
          currentUser={currentUser}
          canTeacherMonitor={canTeacherMonitor}
          onLogout={() => setIsAuthenticated(false)}
        />

        {/* Right Main Body */}
        <div className="flex-1 flex flex-col min-w-0 bg-[#F3F7F9] dark:bg-[#162731] transition-colors">
          {/* Top Header */}
          <Header
            currentUser={currentUser}
            users={users}
            onSwitchRole={handleSwitchRole}
            isDarkMode={isDarkMode}
            onToggleDarkMode={() => setIsDarkMode(!isDarkMode)}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            notifications={notifications}
            onMarkNotificationAsRead={handleMarkNotificationRead}
            onClearAllNotifications={handleClearAllNotifications}
            onLogout={() => setIsAuthenticated(false)}
            autoSaveStatus={autoSaveStatus}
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
              currentTab === 'admin_proctoring' ? (
                <LiveProctoringView
                  currentUser={currentUser}
                  exams={exams}
                  users={users}
                  attempts={attempts}
                  violations={violations}
                  onSendWarning={handleSendWarning}
                  onDisqualify={handleDisqualify}
                  onToggleExamTeacherMonitoring={handleToggleExamTeacherMonitoring}
                />
              ) : (
                <SchoolAdminView
                  currentUser={currentUser}
                  tenant={tenants.find((t) => t.id === currentUser.schoolId) || tenants[0]}
                  users={users}
                  onAddUser={handleAddUser}
                  onAddUsersBulk={handleAddUsersBulk}
                  onUpdateUser={handleUpdateUser}
                  exams={exams}
                  onApproveExam={handleApproveExam}
                  onRejectExam={handleRejectExam}
                  onToggleExamTeacherMonitoring={handleToggleExamTeacherMonitoring}
                  onOpenProctoring={() => setCurrentTab('admin_proctoring')}
                  masterClasses={masterClasses}
                  onAddClass={handleAddClass}
                  settings={settings}
                  onUpdateSettings={(newSet, silent) => {
                    setSettings(newSet);
                    syncRowsBackground('school_settings', [syncMappers.settingsToRow(newSet)]);
                    if (!silent) {
                      handleRecordAudit('UPDATE_SCHOOL_POLICY', 'Kebijakan Anti-Nyontek', 'Memperbarui aturan batas pelanggaran, pengawasan kamera, dan Wi-Fi sekolah.');
                      addNotification('Kebijakan Diperbarui', 'Seluruh peraturan ujian sekolah telah disimpan secara permanen.', 'success');
                    }
                  }}
                  attempts={attempts}
                  violations={violations}
                  activeTabKey={currentTab}
                />
              )
            )}

            {/* ROLE 3: GURU */}
            {currentUser.role === 'teacher' && (
              <>
                {/* Live Proctoring View for Teacher (Only permitted subject exams) */}
                {currentTab === 'proctoring' && (
                  <LiveProctoringView
                    currentUser={currentUser}
                    exams={exams}
                    users={users}
                    attempts={attempts}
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
                    onAddQuestionsBulk={handleAddQuestionsBulk}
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

            {/* ROLE 4: SISWA (Answer keys stripped — NEVER sent to student view) */}
            {currentUser.role === 'student' && (
              <StudentPortalView
                currentUser={currentUser}
                exams={exams
                  .filter((e) => e.approvedByAdmin && (!currentUser.schoolId || !e.schoolId || e.schoolId === currentUser.schoolId))
                  .map(stripExamAnswerKeys)}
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
