import React, { useState } from 'react';
import { 
  GraduationCap, 
  Users, 
  Layers, 
  CheckCircle2, 
  FileSpreadsheet, 
  ShieldAlert, 
  RotateCcw, 
  Plus, 
  Search, 
  Filter, 
  Check, 
  X, 
  Upload, 
  Download, 
  Building,
  School,
  Lock,
  Unlock,
  Sliders,
  UserX,
  CheckCircle,
  Eye
} from 'lucide-react';
import { User, Exam, MasterClass, SystemSettings, ExamAttempt, ViolationLog, SchoolTenant } from '../../types';
import { safeParseResponseJson } from '../../utils/safeFetchJson';

interface SchoolAdminViewProps {
  currentUser: User;
  tenant?: SchoolTenant;
  users: User[];
  onAddUser: (u: User) => void;
  onAddUsersBulk?: (users: User[]) => void;
  onUpdateUser: (u: User) => void;
  exams: Exam[];
  onApproveExam: (examId: string, updatedSchedule?: Partial<Exam>) => void;
  onRejectExam: (examId: string) => void;
  onToggleExamTeacherMonitoring: (examId: string, allow: boolean) => void;
  onOpenProctoring?: () => void;
  masterClasses: MasterClass[];
  onAddClass: (c: MasterClass) => void;
  settings: SystemSettings;
  onUpdateSettings: (s: SystemSettings, silent?: boolean) => void;
  attempts: ExamAttempt[];
  violations: ViolationLog[];
  activeTabKey?: string;
}

export const SchoolAdminView: React.FC<SchoolAdminViewProps> = ({
  currentUser,
  tenant,
  users,
  onAddUser,
  onAddUsersBulk,
  onUpdateUser,
  exams,
  onApproveExam,
  onRejectExam,
  onToggleExamTeacherMonitoring,
  onOpenProctoring,
  masterClasses,
  onAddClass,
  settings,
  onUpdateSettings,
  attempts,
  violations,
  activeTabKey,
}) => {
  const [activeTab, setActiveTab] = useState<'approvals' | 'master' | 'users' | 'anti_cheat' | 'reports'>('approvals');

  React.useEffect(() => {
    if (activeTabKey === 'admin_approvals') setActiveTab('approvals');
    else if (activeTabKey === 'admin_master') setActiveTab('master');
    else if (activeTabKey === 'admin_users') setActiveTab('users');
    else if (activeTabKey === 'admin_policy') setActiveTab('anti_cheat');
    else if (activeTabKey === 'admin_reports') setActiveTab('reports');
    else if (activeTabKey === 'dashboard') setActiveTab('approvals');
  }, [activeTabKey]);
  const [search, setSearch] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState<'all' | 'teacher' | 'student'>('all');
  const [notification, setNotification] = useState<string | null>(null);

  // Modals
  const [showAddClassModal, setShowAddClassModal] = useState(false);
  const [showAddUserModal, setShowAddUserModal] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [selectedClassRoster, setSelectedClassRoster] = useState<MasterClass | null>(null);
  const [classRosterSearch, setClassRosterSearch] = useState('');
  const [importRole, setImportRole] = useState<'student' | 'teacher'>('teacher');
  const [importTargetClass, setImportTargetClass] = useState<string>('');
  const [isImportingUsers, setIsImportingUsers] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);

  // New Class Form
  const [newClassName, setNewClassName] = useState('XII MIPA 3');
  const [newClassGrade, setNewClassGrade] = useState('XII');
  const [newClassMajor, setNewClassMajor] = useState('MIPA');
  const [newHomeroom, setNewHomeroom] = useState('Siti Rahmawati, S.Pd');

  // New User Form (Teacher from Guru & Siswa tab, Student from Daftar Kelas)
  const [newUserName, setNewUserName] = useState('');
  const [newUserRole, setNewUserRole] = useState<'teacher' | 'student'>('teacher');
  const [newUserNipNisn, setNewUserNipNisn] = useState('');
  const [newUserClass, setNewUserClass] = useState('XII MIPA 1');
  const [newUserSubject, setNewUserSubject] = useState('');

  // School Anti-Cheat policy settings (synced & auto-saved automatically)
  const [policyForm, setPolicyForm] = useState<SystemSettings>(settings);
  const [adminSchedules, setAdminSchedules] = useState<Record<string, { durationMinutes: number; startTime: string }>>({});
  const policyInitializedRef = React.useRef(false);
  const lastSavedPolicyJsonRef = React.useRef(JSON.stringify(settings));
  React.useEffect(() => {
    setPolicyForm(settings);
    lastSavedPolicyJsonRef.current = JSON.stringify(settings);
  }, [settings]);

  React.useEffect(() => {
    if (!policyInitializedRef.current) {
      policyInitializedRef.current = true;
      return;
    }
    const serialized = JSON.stringify(policyForm);
    if (serialized === lastSavedPolicyJsonRef.current) return;
    const timer = setTimeout(() => {
      lastSavedPolicyJsonRef.current = serialized;
      onUpdateSettings(policyForm, true);
    }, 500);
    return () => clearTimeout(timer);
  }, [policyForm, onUpdateSettings]);

  // Tenant-scoped filtering so Admin Sekolah only sees their own school data
  const schoolId = currentUser.schoolId || tenant?.id;
  const schoolUsers = users.filter((u) => u.role !== 'developer' && (!schoolId || !u.schoolId || u.schoolId === schoolId));
  const schoolExams = exams.filter((e) => !schoolId || !e.schoolId || e.schoolId === schoolId);
  const schoolClasses = masterClasses.filter((c) => !schoolId || !c.schoolId || c.schoolId === schoolId);

  const pendingExams = schoolExams.filter((e) => e.status === 'pending_approval' || !e.approvedByAdmin);
  const approvedExams = schoolExams.filter((e) => e.approvedByAdmin);

  const openAddTeacherModal = () => {
    setNewUserRole('teacher');
    setNewUserName('');
    setNewUserNipNisn('');
    setNewUserSubject('');
    setShowAddUserModal(true);
  };

  const openAddStudentModal = (targetClassName: string) => {
    setNewUserRole('student');
    setNewUserClass(targetClassName);
    setNewUserName('');
    setNewUserNipNisn('');
    setNewUserSubject('');
    setShowAddUserModal(true);
  };

  const openImportModal = (role: 'student' | 'teacher' = 'teacher', targetClassName = '') => {
    setImportRole(role);
    setImportTargetClass(role === 'student' ? (targetClassName || schoolClasses[0]?.name || 'XII MIPA 1') : '');
    setImportError(null);
    setShowImportModal(true);
  };

  const handleCreateClass = (e: React.FormEvent) => {
    e.preventDefault();
    const created: MasterClass = {
      id: `cls-${Date.now()}`,
      schoolId: schoolId || 'sch-1',
      name: newClassName,
      grade: newClassGrade,
      major: newClassMajor,
      academicYear: '2026/2027',
      homeroomTeacher: newHomeroom,
      studentCount: 36
    };
    onAddClass(created);
    setShowAddClassModal(false);
    setNotification(`Kelas baru "${created.name}" berhasil ditambahkan.`);
    setTimeout(() => setNotification(null), 3000);
  };

  const handleCreateUser = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = newUserName.trim();
    const trimmedId = newUserNipNisn.trim();
    const trimmedSubject = newUserSubject.trim();

    if (!trimmedName || !trimmedId) {
      setNotification(
        newUserRole === 'teacher'
          ? 'Nama lengkap dan NIP guru wajib diisi.'
          : 'Nama lengkap dan NISN / NIS siswa wajib diisi.'
      );
      setTimeout(() => setNotification(null), 3000);
      return;
    }

    if (newUserRole === 'teacher' && !trimmedSubject) {
      setNotification('Mata pelajaran yang diampu wajib diisi untuk akun guru.');
      setTimeout(() => setNotification(null), 3000);
      return;
    }

    const duplicateExists = schoolUsers.some((u) => {
      if (newUserRole === 'teacher' && u.role === 'teacher') {
        return (u.nip || '').trim().toLowerCase() === trimmedId.toLowerCase();
      }
      if (newUserRole === 'student' && u.role === 'student') {
        return (u.nisn || '').trim().toLowerCase() === trimmedId.toLowerCase();
      }
      return false;
    });

    if (duplicateExists) {
      setNotification(
        newUserRole === 'teacher'
          ? `NIP "${trimmedId}" sudah terdaftar pada guru lain di sekolah ini.`
          : `NISN / NIS "${trimmedId}" sudah terdaftar pada siswa lain di sekolah ini.`
      );
      setTimeout(() => setNotification(null), 3500);
      return;
    }

    const created: User = {
      id: `usr-${Date.now()}`,
      name: trimmedName,
      email: '',
      role: newUserRole,
      nip: newUserRole === 'teacher' ? trimmedId : undefined,
      nisn: newUserRole === 'student' ? trimmedId : undefined,
      subject: newUserRole === 'teacher' ? trimmedSubject : undefined,
      className: newUserRole === 'student' ? newUserClass : undefined,
      school: currentUser.school,
      schoolId: currentUser.schoolId,
      status: 'active',
      password: newUserRole === 'teacher' ? 'guru123' : 'siswa123',
      avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150',
      deviceRegistered: 'DEVICE-INITIALIZED'
    };
    onAddUser(created);
    setShowAddUserModal(false);
    setNewUserName('');
    setNewUserNipNisn('');
    setNewUserSubject('');
    setNotification(
      created.role === 'teacher'
        ? `Akun guru ${created.name} (NIP: ${created.nip} · Mapel: ${created.subject}) berhasil ditambahkan.`
        : `Siswa ${created.name} (NISN/NIS: ${created.nisn}) berhasil ditambahkan ke kelas ${created.className}.`
    );
    setTimeout(() => setNotification(null), 3500);
  };

  const handleResetDevice = (u: User) => {
    onUpdateUser({ ...u, deviceRegistered: undefined });
    setNotification(`Device binding untuk ${u.name} berhasil di-reset. Siswa kini bisa login dari perangkat baru.`);
    setTimeout(() => setNotification(null), 3500);
  };

  const handleResetPassword = (u: User) => {
    const defaultPass = u.role === 'teacher' ? 'guru123' : 'siswa123';
    onUpdateUser({ ...u, password: defaultPass });
    setNotification(`Password akun ${u.name} berhasil di-reset ke default (${defaultPass}).`);
    setTimeout(() => setNotification(null), 3500);
  };

  const handleSavePolicy = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateSettings(policyForm);
    setNotification('Kebijakan keamanan anti-nyontek sekolah berhasil disimpan dan diterapkan!');
    setTimeout(() => setNotification(null), 3000);
  };

  return (
    <div className="space-y-6 animate-fadeIn pb-12">
      {/* Admin Sekolah Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200/80 dark:border-slate-800 pb-4">
        <div>
          <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-teal-50 dark:bg-teal-900/30 text-teal-700 dark:text-teal-300">
            {currentUser.school || 'SMA Negeri 1 Jakarta'} · Portal Admin Sekolah
          </span>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight mt-1">
            Pusat Operasional Ujian & Master Data
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Manajemen kelas, persetujuan jadwal ujian guru, kontrol perangkat peserta, dan kebijakan anti-nyontek sekolah.
          </p>
        </div>

        {/* Tab Buttons */}
        <div className="flex flex-wrap items-center gap-1.5 p-1 bg-white dark:bg-[#1A2E3B] border border-slate-200 dark:border-slate-800 rounded-xl">
          <button
            onClick={() => setActiveTab('approvals')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'approvals' ? 'bg-[#1B3644] text-white shadow-xs' : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Persetujuan Ujian ({pendingExams.length})</span>
          </button>
          <button
            onClick={() => setActiveTab('master')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'master' ? 'bg-[#1B3644] text-white shadow-xs' : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <Building className="w-3.5 h-3.5" />
            <span>Data Master & Kelas</span>
          </button>
          <button
            onClick={() => setActiveTab('users')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'users' ? 'bg-[#1B3644] text-white shadow-xs' : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Guru & Siswa</span>
          </button>
          <button
            onClick={() => setActiveTab('anti_cheat')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'anti_cheat' ? 'bg-[#1B3644] text-white shadow-xs' : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            <span>Kebijakan Anti-Nyontek</span>
          </button>
          <button
            onClick={() => setActiveTab('reports')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'reports' ? 'bg-[#1B3644] text-white shadow-xs' : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Laporan & Analisis</span>
          </button>
        </div>
      </div>

      {notification && (
        <div className="p-3.5 rounded-xl bg-teal-50 dark:bg-teal-950/40 text-teal-800 dark:text-teal-200 text-xs font-medium border border-teal-200 dark:border-teal-800 flex items-center justify-between animate-fadeIn">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-teal-600 shrink-0" />
            <span>{notification}</span>
          </div>
          <button onClick={() => setNotification(null)} className="text-slate-400 hover:text-slate-600">✕</button>
        </div>
      )}

      {/* TAB 1: Approval Ujian & Progres Monitoring */}
      {activeTab === 'approvals' && (
        <div className="space-y-8">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Daftar Pengajuan Jadwal Ujian dari Guru ({pendingExams.length} Menunggu Persetujuan)
              </h3>
              <span className="text-xs text-slate-500">Ujian hanya dapat diakses siswa setelah disetujui Admin Sekolah</span>
            </div>

            {pendingExams.length === 0 ? (
              <div className="p-8 bg-white dark:bg-[#1A2E3B] rounded-2xl border border-slate-200/80 dark:border-slate-800 text-center space-y-2">
                <CheckCircle2 className="w-9 h-9 text-emerald-500 mx-auto" />
                <h4 className="font-bold text-sm text-slate-800 dark:text-slate-200">Semua Jadwal Ujian Telah Disetujui</h4>
                <p className="text-xs text-slate-400">Tidak ada pengajuan jadwal ujian yang tertunda saat ini.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {pendingExams.map((ex) => {
                  const sched = adminSchedules[ex.id] || {
                    durationMinutes: ex.durationMinutes || 90,
                    startTime: ex.startTime ? new Date(ex.startTime).toISOString().slice(0, 16) : new Date().toISOString().slice(0, 16)
                  };

                  return (
                    <div key={ex.id} className="p-5 bg-white dark:bg-[#1A2E3B] rounded-2xl border border-amber-300 dark:border-amber-800 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300">
                          {ex.subject} · {ex.grade} · Guru: {ex.teacherName}
                        </span>
                        <span className="text-[10px] font-bold text-amber-600">Atur Jadwal & Review</span>
                      </div>

                      <h4 className="font-bold text-sm text-slate-900 dark:text-white">{ex.title}</h4>

                      <div className="grid grid-cols-2 gap-2 text-xs text-slate-500">
                        <div>KKM: {ex.passingScore || 75}</div>
                        <div>Jumlah Soal: {ex.questions.length} Butir</div>
                        <div className="col-span-2">Token: <span className="font-mono font-bold text-slate-700 dark:text-slate-200">{ex.token}</span></div>
                      </div>

                      {/* Admin Schedule Configuration */}
                      <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#152733] border border-slate-200 dark:border-slate-700 space-y-2.5">
                        <span className="text-xs font-bold text-slate-700 dark:text-slate-200 block">Atur Jadwal Pelaksanaan Ujian:</span>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <div>
                            <label className="text-[10px] font-medium text-slate-500 block mb-1">Durasi (Menit)</label>
                            <input
                              type="number"
                              min={10}
                              max={300}
                              value={sched.durationMinutes}
                              onChange={(e) => setAdminSchedules({
                                ...adminSchedules,
                                [ex.id]: { ...sched, durationMinutes: parseInt(e.target.value, 10) || 90 }
                              })}
                              className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#1A2E3B] text-slate-900 dark:text-white font-medium"
                            />
                          </div>
                          <div>
                            <label className="text-[10px] font-medium text-slate-500 block mb-1">Waktu Mulai Ujian</label>
                            <input
                              type="datetime-local"
                              value={sched.startTime}
                              onChange={(e) => setAdminSchedules({
                                ...adminSchedules,
                                [ex.id]: { ...sched, startTime: e.target.value }
                              })}
                              className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#1A2E3B] text-slate-900 dark:text-white font-medium"
                            />
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                        <button
                          onClick={() => {
                            const dur = Number(sched.durationMinutes) || 90;
                            const start = sched.startTime ? new Date(sched.startTime).toISOString() : new Date().toISOString();
                            const end = new Date(new Date(start).getTime() + dur * 60000).toISOString();
                            onApproveExam(ex.id, { durationMinutes: dur, startTime: start, endTime: end });
                          }}
                          className="flex-1 py-2 bg-teal-600 hover:bg-teal-500 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Setujui & Aktifkan Ujian</span>
                        </button>
                        <button
                          onClick={() => onRejectExam(ex.id)}
                          className="px-4 py-2 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 text-rose-600 rounded-xl text-xs font-bold cursor-pointer"
                        >
                          Tolak
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Progres Ujian Berlangsung & Izin Monitoring Guru Mapel */}
          <div className="space-y-4 pt-4 border-t border-slate-200/80 dark:border-slate-800">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Progres Ujian Berlangsung &amp; Hak Monitoring ({approvedExams.length} Ujian Aktif)
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Hak memonitoring seluruh ujian berada pada Admin Sekolah. Centang opsi izin di bawah jika Guru Mapel diperbolehkan memonitoring ujian sesuai mapelnya.
                </p>
              </div>
              {onOpenProctoring && (
                <button
                  onClick={onOpenProctoring}
                  className="px-4 py-2 bg-[#1B3644] hover:bg-[#132833] text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs shrink-0"
                >
                  <Eye className="w-3.5 h-3.5 text-teal-400" />
                  <span>Buka Monitoring Live Sekolah</span>
                </button>
              )}
            </div>

            {approvedExams.length === 0 ? (
              <div className="p-8 bg-white dark:bg-[#1A2E3B] rounded-2xl border border-slate-200/80 dark:border-slate-800 text-center space-y-1">
                <p className="font-bold text-sm text-slate-700 dark:text-slate-200">Belum Ada Ujian Aktif Berlangsung</p>
                <p className="text-xs text-slate-400">Ujian yang sudah disetujui akan muncul di sini beserta progres dan pengaturan izin monitoring Guru Mapel.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {approvedExams.map((ex) => {
                  const examAttempts = attempts.filter((a) => a.examId === ex.id);
                  const targetStudents = schoolUsers.filter(
                    (u) =>
                      u.role === 'student' &&
                      (!ex.targetClasses?.length || ex.targetClasses.includes(u.className || ''))
                  );
                  const totalTarget = Math.max(targetStudents.length, ex.enrolledStudentsCount || 0, examAttempts.length);
                  const progressPct = totalTarget > 0 ? Math.min(100, Math.round((examAttempts.length / totalTarget) * 100)) : 0;
                  const examViolationsCount = violations.filter((v) => v.examTitle === ex.title).length;
                  const teacherCanMonitor = Boolean(ex.allowTeacherMonitoring);

                  return (
                    <div
                      key={ex.id}
                      className="p-5 bg-white dark:bg-[#1A2E3B] rounded-2xl border border-slate-200/80 dark:border-slate-800 space-y-3.5 shadow-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-teal-50 dark:bg-teal-900/30 text-teal-700 dark:text-teal-300">
                          Mapel: {ex.subject} · {ex.grade} {ex.targetClasses?.length ? `(${ex.targetClasses.join(', ')})` : ''}
                        </span>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300">
                          Berlangsung
                        </span>
                      </div>

                      <div>
                        <h4 className="font-bold text-sm text-slate-900 dark:text-white">{ex.title}</h4>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          Guru Mapel: <span className="font-semibold text-slate-600 dark:text-slate-300">{ex.teacherName}</span> · Token:{' '}
                          <span className="font-mono font-bold text-teal-600">{ex.token}</span>
                        </p>
                      </div>

                      {/* Progress Bar */}
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-slate-500">
                            Progres Pengumpulan: <strong className="text-slate-800 dark:text-slate-200">{examAttempts.length}</strong> / {totalTarget} Siswa ({progressPct}%)
                          </span>
                          <span className={`font-bold ${examViolationsCount > 0 ? 'text-amber-600' : 'text-emerald-600'}`}>
                            {examViolationsCount} Pelanggaran
                          </span>
                        </div>
                        <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-teal-600 rounded-full transition-all"
                            style={{ width: `${progressPct}%` }}
                          />
                        </div>
                      </div>

                      {/* Admin Sekolah Checkbox to allow Guru Mapel monitoring */}
                      <label
                        className={`flex items-start gap-2.5 p-3 rounded-xl border text-xs cursor-pointer transition-colors ${
                          teacherCanMonitor
                            ? 'bg-teal-50/70 dark:bg-teal-950/30 border-teal-300 dark:border-teal-800'
                            : 'bg-slate-50 dark:bg-[#152733] border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={teacherCanMonitor}
                          onChange={(e) => onToggleExamTeacherMonitoring(ex.id, e.target.checked)}
                          className="mt-0.5 w-4 h-4 text-teal-600 rounded cursor-pointer"
                        />
                        <div className="space-y-0.5">
                          <span className="font-bold text-slate-800 dark:text-slate-100 block">
                            Izinkan Guru Mapel memonitoring ujian sesuai mapelnya
                          </span>
                          <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                            {teacherCanMonitor
                              ? `Diizinkan: Guru mapel ${ex.subject} dapat memantau ujian ini.`
                              : `Hanya Admin Sekolah: Guru mapel ${ex.subject} tidak memiliki akses monitoring.`}
                          </span>
                        </div>
                      </label>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: Data Master & Daftar Kelas (Tambah & Upload Siswa per Kelas) */}
      {activeTab === 'master' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Daftar Kelas &amp; Manajemen Siswa per Kelas</h3>
              <p className="text-xs text-slate-400">Tambahkan atau upload data siswa langsung di dalam masing-masing kelas agar otomatis masuk ke rombel yang tepat.</p>
            </div>
            <button
              onClick={() => setShowAddClassModal(true)}
              className="px-3.5 py-2 bg-teal-600 hover:bg-teal-500 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Tambah Kelas Baru</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {schoolClasses.map((cls) => {
              const registeredInClass = schoolUsers.filter(
                (u) => u.role === 'student' && (u.className || '').trim().toLowerCase() === cls.name.trim().toLowerCase()
              ).length;

              return (
                <div key={cls.id} className="p-5 bg-white dark:bg-[#1A2E3B] rounded-2xl border border-slate-200/80 dark:border-slate-800 space-y-3 flex flex-col justify-between">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-teal-50 dark:bg-teal-900/30 text-teal-700 dark:text-teal-300">
                        {cls.grade} · {cls.major}
                      </span>
                      <span className="text-xs text-slate-400">{cls.academicYear}</span>
                    </div>
                    <h4 className="font-bold text-base text-slate-900 dark:text-white mt-1">{cls.name}</h4>
                    <p className="text-xs text-slate-500">Wali Kelas: <span className="font-semibold text-slate-700 dark:text-slate-300">{cls.homeroomTeacher}</span></p>
                  </div>

                  <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
                    <div className="flex items-center justify-between text-xs text-slate-400">
                      <span>Siswa Terdaftar / Kapasitas:</span>
                      <span className="font-bold text-teal-600">{registeredInClass} / {cls.studentCount} Siswa</span>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        onClick={() => openAddStudentModal(cls.name)}
                        className="py-2 px-2.5 bg-teal-600 hover:bg-teal-500 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1 cursor-pointer transition-colors"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Tambah Siswa</span>
                      </button>
                      <button
                        onClick={() => openImportModal('student', cls.name)}
                        className="py-2 px-2.5 bg-[#1B3644] hover:bg-[#132833] text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1 cursor-pointer transition-colors"
                      >
                        <Upload className="w-3.5 h-3.5 text-teal-400" />
                        <span>Upload Siswa</span>
                      </button>
                    </div>
                    <button
                      onClick={() => {
                        setClassRosterSearch('');
                        setSelectedClassRoster(cls);
                      }}
                      className="w-full py-1.5 px-3 bg-slate-50 dark:bg-[#152733] hover:bg-slate-100 dark:hover:bg-[#1D3342] text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <Users className="w-3.5 h-3.5 text-teal-600" />
                      <span>Lihat Daftar Siswa ({registeredInClass})</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 3: Manajemen Guru & Siswa (Tambah/Upload khusus Guru, Reset Perangkat & Password semua) */}
      {activeTab === 'users' && (
        <div className="space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Direktori Guru &amp; Siswa · Tambah / Upload Khusus Guru</h3>
              <p className="text-xs text-slate-400">
                Tambah atau upload akun di menu ini khusus untuk <strong className="text-slate-600 dark:text-slate-300">Guru</strong>. Untuk menambah atau mengunggah siswa baru, lakukan langsung di dalam{' '}
                <button
                  type="button"
                  onClick={() => setActiveTab('master')}
                  className="text-teal-600 dark:text-teal-400 font-semibold underline cursor-pointer"
                >
                  Daftar Kelas
                </button>.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center p-0.5 bg-white dark:bg-[#1A2E3B] border border-slate-200 dark:border-slate-700 rounded-xl text-[11px] font-semibold">
                {(['all', 'teacher', 'student'] as const).map((roleKey) => (
                  <button
                    key={roleKey}
                    type="button"
                    onClick={() => setUserRoleFilter(roleKey)}
                    className={`px-2.5 py-1 rounded-lg cursor-pointer transition-colors ${
                      userRoleFilter === roleKey
                        ? 'bg-[#1B3644] text-white'
                        : 'text-slate-500 dark:text-slate-300 hover:text-slate-800'
                    }`}
                  >
                    {roleKey === 'all' ? 'Semua' : roleKey === 'teacher' ? 'Guru' : 'Siswa'}
                  </button>
                ))}
              </div>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari nama / NIP / NISN / mapel..."
                  className="pl-8 pr-3 py-1.5 bg-white dark:bg-[#1A2E3B] border border-slate-200 dark:border-slate-700 rounded-xl text-xs w-52"
                />
              </div>
              <button
                onClick={() => openImportModal('teacher')}
                className="px-3.5 py-2 bg-[#1B3644] hover:bg-[#132833] text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                <Upload className="w-3.5 h-3.5 text-teal-400" />
                <span>Upload Data Guru (PDF/Doc/Excel)</span>
              </button>
              <button
                onClick={openAddTeacherModal}
                className="px-3.5 py-2 bg-teal-600 hover:bg-teal-500 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tambah Akun Guru</span>
              </button>
            </div>
          </div>

          <div className="bg-white dark:bg-[#1A2E3B] rounded-2xl border border-slate-200/80 dark:border-slate-800 overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-[#152733] border-b border-slate-200 dark:border-slate-700 text-slate-500 font-bold uppercase tracking-wider">
                  <tr>
                    <th className="p-3.5">Nama &amp; Identitas</th>
                    <th className="p-3.5">Peran</th>
                    <th className="p-3.5">Mata Pelajaran / Kelas</th>
                    <th className="p-3.5">Status Perangkat</th>
                    <th className="p-3.5 text-right">Aksi Admin</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {schoolUsers
                    .filter((u) => {
                      if (userRoleFilter === 'teacher' && u.role !== 'teacher') return false;
                      if (userRoleFilter === 'student' && u.role !== 'student') return false;
                      const q = search.toLowerCase();
                      if (!q) return true;
                      return (
                        u.name.toLowerCase().includes(q) ||
                        (u.email || '').toLowerCase().includes(q) ||
                        (u.className || '').toLowerCase().includes(q) ||
                        (u.subject || '').toLowerCase().includes(q) ||
                        (u.nip || '').toLowerCase().includes(q) ||
                        (u.nisn || '').toLowerCase().includes(q)
                      );
                    })
                    .map((u) => (
                      <tr key={u.id} className="hover:bg-slate-50/50 dark:hover:bg-[#162731]">
                        <td className="p-3.5 flex items-center gap-3">
                          <img src={u.avatar} alt={u.name} className="w-9 h-9 rounded-full object-cover border border-slate-200" />
                          <div>
                            <p className="font-bold text-slate-900 dark:text-white">{u.name}</p>
                            <p className="text-[11px] text-slate-400 font-mono">
                              {u.role === 'teacher'
                                ? `NIP: ${u.nip || '-'}`
                                : u.role === 'student'
                                ? `NISN/NIS: ${u.nisn || '-'}`
                                : u.email || (u.nip ? `NIP: ${u.nip}` : '-')}
                            </p>
                          </div>
                        </td>
                        <td className="p-3.5">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            u.role === 'school_admin' ? 'bg-indigo-50 text-indigo-700' : u.role === 'teacher' ? 'bg-teal-50 text-teal-700' : 'bg-sky-50 text-sky-700'
                          }`}>
                            {u.role === 'school_admin' ? 'Admin Sekolah' : u.role === 'teacher' ? 'Guru' : 'Siswa'}
                          </span>
                        </td>
                        <td className="p-3.5 text-slate-600 dark:text-slate-300">
                          {u.role === 'teacher' ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-teal-50 dark:bg-teal-900/30 text-teal-700 dark:text-teal-300 font-semibold text-[11px]">
                              {u.subject || 'Mapel belum diatur'}
                            </span>
                          ) : u.role === 'student' ? (
                            u.className || '-'
                          ) : (
                            u.nip ? `NIP: ${u.nip}` : '-'
                          )}
                        </td>
                        <td className="p-3.5">
                          {u.deviceRegistered ? (
                            <span className="inline-flex items-center gap-1 text-emerald-600 font-semibold text-[11px]">
                              <Lock className="w-3 h-3" /> Terikat Perangkat
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-amber-600 font-semibold text-[11px]">
                              <Unlock className="w-3 h-3" /> Belum Terikat
                            </span>
                          )}
                        </td>
                        <td className="p-3.5 text-right space-x-1.5">
                          {u.deviceRegistered && (
                            <button
                              onClick={() => handleResetDevice(u)}
                              className="px-2.5 py-1 bg-amber-50 hover:bg-amber-100 text-amber-700 rounded-lg text-[11px] font-semibold cursor-pointer"
                            >
                              Reset Device
                            </button>
                          )}
                          <button
                            onClick={() => handleResetPassword(u)}
                            className="px-2.5 py-1 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-300 rounded-lg text-[11px] font-semibold cursor-pointer"
                          >
                            Reset Password
                          </button>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: Kebijakan Anti-Nyontek Sekolah (Semua Peraturan Tersimpan Permanen) */}
      {activeTab === 'anti_cheat' && (
        <form onSubmit={handleSavePolicy} className="bg-white dark:bg-[#1A2E3B] p-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-5 max-w-3xl">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-5 h-5 text-teal-600" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Semua Peraturan &amp; Kebijakan Ujian Sekolah</h3>
            </div>
            <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300">
              Tersimpan Permanen
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="block font-semibold mb-1 text-slate-700 dark:text-slate-300">Batas Pelanggaran Sebelum Diskualifikasi</label>
              <input
                type="number"
                min={1}
                max={10}
                value={policyForm.maxViolationsAllowed}
                onChange={(e) => setPolicyForm({ ...policyForm, maxViolationsAllowed: Math.max(1, Number(e.target.value) || 1) })}
                className="w-full bg-slate-50 dark:bg-[#152733] border border-slate-200 dark:border-slate-700 rounded-xl p-2.5 font-bold"
              />
            </div>

            <div>
              <label className="block font-semibold mb-1 text-slate-700 dark:text-slate-300">Sensitivitas AI Proctoring</label>
              <select
                value={policyForm.antiCheatSensitivity}
                onChange={(e) => setPolicyForm({ ...policyForm, antiCheatSensitivity: e.target.value as any })}
                className="w-full bg-slate-50 dark:bg-[#152733] border border-slate-200 dark:border-slate-700 rounded-xl p-2.5"
              >
                <option value="Tinggi (Ketat)">Tinggi (Ketat)</option>
                <option value="Sedang (Standar)">Sedang (Standar)</option>
                <option value="Rendah (Fleksibel)">Rendah (Fleksibel)</option>
              </select>
            </div>

            <div>
              <label className="block font-semibold mb-1 text-slate-700 dark:text-slate-300">Token Ujian Default Sekolah</label>
              <input
                type="text"
                value={policyForm.defaultExamToken}
                onChange={(e) => setPolicyForm({ ...policyForm, defaultExamToken: e.target.value.toUpperCase() })}
                placeholder="EXAM-GUARD-2026"
                className="w-full bg-slate-50 dark:bg-[#152733] border border-slate-200 dark:border-slate-700 rounded-xl p-2.5 font-mono font-bold"
              />
            </div>

            <div>
              <label className="block font-semibold mb-1 text-slate-700 dark:text-slate-300">Interval Pemindaian Kamera (Detik)</label>
              <input
                type="number"
                min={1}
                max={60}
                value={policyForm.cameraCheckIntervalSeconds}
                onChange={(e) => setPolicyForm({ ...policyForm, cameraCheckIntervalSeconds: Math.max(1, Number(e.target.value) || 3) })}
                className="w-full bg-slate-50 dark:bg-[#152733] border border-slate-200 dark:border-slate-700 rounded-xl p-2.5 font-bold"
              />
            </div>
          </div>

          <div className="space-y-3 pt-2">
            <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={policyForm.requireCamera}
                onChange={(e) => setPolicyForm({ ...policyForm, requireCamera: e.target.checked })}
                className="w-4 h-4 text-teal-600 rounded"
              />
              <span>Wajibkan Kamera Pengawas (Proctoring) saat Ujian Berlangsung</span>
            </label>

            <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={policyForm.requireFullscreen}
                onChange={(e) => setPolicyForm({ ...policyForm, requireFullscreen: e.target.checked })}
                className="w-4 h-4 text-teal-600 rounded"
              />
              <span>Wajibkan Layar Penuh (Fullscreen Lock - Tidak boleh keluar layar)</span>
            </label>

            <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={policyForm.preventCopyPaste}
                onChange={(e) => setPolicyForm({ ...policyForm, preventCopyPaste: e.target.checked })}
                className="w-4 h-4 text-teal-600 rounded"
              />
              <span>Blokir Aksi Salin (Copy), Tempel (Paste), dan Klik Kanan</span>
            </label>

            <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={policyForm.autoSubmitOnTimeout}
                onChange={(e) => setPolicyForm({ ...policyForm, autoSubmitOnTimeout: e.target.checked })}
                className="w-4 h-4 text-teal-600 rounded"
              />
              <span>Kumpulkan Jawaban Otomatis Saat Waktu Ujian Habis</span>
            </label>

            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#152733] border border-slate-200 dark:border-slate-700 space-y-2.5">
              <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-slate-700 dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={Boolean(policyForm.restrictSchoolWiFi)}
                  onChange={(e) => setPolicyForm({ ...policyForm, restrictSchoolWiFi: e.target.checked })}
                  className="w-4 h-4 text-teal-600 rounded"
                />
                <span>Batasi Akses Ujian Khusus Jaringan Wi-Fi Sekolah (IP Subnet)</span>
              </label>

              {policyForm.restrictSchoolWiFi && (
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">Subnet IP Sekolah Diizinkan</label>
                  <input
                    type="text"
                    value={policyForm.allowedIpSubnet || ''}
                    onChange={(e) => setPolicyForm({ ...policyForm, allowedIpSubnet: e.target.value })}
                    placeholder="192.168.1.0/24"
                    className="w-full bg-white dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-xl p-2 font-mono text-xs"
                  />
                </div>
              )}
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
              ✓ Setiap perubahan peraturan langsung tersimpan otomatis
            </span>
            <button
              type="submit"
              className="px-5 py-2.5 bg-teal-600 hover:bg-teal-500 text-white rounded-xl text-xs font-bold cursor-pointer shadow-xs"
            >
              Simpan &amp; Catat Log Peraturan
            </button>
          </div>
        </form>
      )}

      {/* TAB 5: Laporan & Analisis */}
      {activeTab === 'reports' && (() => {
        const avgScore =
          attempts.length > 0
            ? (attempts.reduce((acc, a) => acc + (a.score || 0), 0) / attempts.length).toFixed(1)
            : '0.0';
        const passedCount = attempts.filter((a) => (a.score || 0) >= 75 && a.status !== 'disqualified').length;
        const passRate = attempts.length > 0 ? ((passedCount / attempts.length) * 100).toFixed(1) : '0.0';
        const remedialNeed = Math.max(0, attempts.length - passedCount);

        return (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">Rekapitulasi Nilai &amp; Laporan Pelanggaran</h3>
                <p className="text-xs text-slate-400">Analisis tingkat kelulusan KKM dan rekap insiden keamanan ujian sekolah.</p>
              </div>
              <button
                onClick={() => setNotification('Laporan rekap nilai siap diunduh melalui menu Nilai & Hasil Ujian.')}
                className="px-3.5 py-2 bg-teal-600 hover:bg-teal-500 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Ekspor Laporan</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="p-5 bg-white dark:bg-[#1A2E3B] rounded-2xl border border-slate-200/80 dark:border-slate-800 space-y-1">
                <span className="text-xs text-slate-400">Rata-rata Nilai Sekolah</span>
                <p className="text-2xl font-bold text-slate-900 dark:text-white">{avgScore} / 100</p>
                <span className="text-[10px] text-teal-600 font-bold">Dari {attempts.length} pengerjaan ujian</span>
              </div>
              <div className="p-5 bg-white dark:bg-[#1A2E3B] rounded-2xl border border-slate-200/80 dark:border-slate-800 space-y-1">
                <span className="text-xs text-slate-400">Tingkat Kelulusan KKM</span>
                <p className="text-2xl font-bold text-emerald-600">{passRate}%</p>
                <span className="text-[10px] text-slate-400">{remedialNeed} Siswa memerlukan remedial</span>
              </div>
              <div className="p-5 bg-white dark:bg-[#1A2E3B] rounded-2xl border border-slate-200/80 dark:border-slate-800 space-y-1">
                <span className="text-xs text-slate-400">Total Insiden Pelanggaran</span>
                <p className="text-2xl font-bold text-amber-600">{violations.length}</p>
                <span className="text-[10px] text-slate-400">Tercatat dalam audit log</span>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Modal Tambah Kelas */}
      {showAddClassModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#1A2E3B] rounded-2xl max-w-sm w-full p-6 shadow-2xl border border-slate-200 dark:border-slate-700 space-y-4">
            <h3 className="font-bold text-sm text-slate-900 dark:text-white">Tambah Rombel / Kelas Baru</h3>
            <form onSubmit={handleCreateClass} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">Nama Kelas</label>
                <input
                  type="text"
                  required
                  value={newClassName}
                  onChange={(e) => setNewClassName(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-[#152733] border rounded-lg p-2"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-semibold mb-1">Tingkat</label>
                  <select
                    value={newClassGrade}
                    onChange={(e) => setNewClassGrade(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-[#152733] border rounded-lg p-2"
                  >
                    <option value="X">Kelas X</option>
                    <option value="XI">Kelas XI</option>
                    <option value="XII">Kelas XII</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Jurusan</label>
                  <input
                    type="text"
                    value={newClassMajor}
                    onChange={(e) => setNewClassMajor(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-[#152733] border rounded-lg p-2"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold mb-1">Wali Kelas</label>
                <input
                  type="text"
                  required
                  value={newHomeroom}
                  onChange={(e) => setNewHomeroom(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-[#152733] border rounded-lg p-2"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowAddClassModal(false)} className="px-3 py-1.5 bg-slate-100 dark:bg-slate-800 rounded-lg">Batal</button>
                <button type="submit" className="px-4 py-1.5 bg-teal-600 text-white rounded-lg font-bold">Simpan Kelas</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Tambah Akun Guru (dari Guru & Siswa) atau Siswa (dari Daftar Kelas) */}
      {showAddUserModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#1A2E3B] rounded-2xl max-w-sm w-full p-6 shadow-2xl border border-slate-200 dark:border-slate-700 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                {newUserRole === 'teacher' ? 'Tambah Akun Guru Baru' : `Tambah Siswa ke Kelas ${newUserClass}`}
              </h3>
              <button
                type="button"
                onClick={() => setShowAddUserModal(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-3 py-2 rounded-xl bg-teal-50 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-800 text-[11px] font-semibold text-teal-700 dark:text-teal-300">
              {newUserRole === 'teacher'
                ? 'Login Guru menggunakan NIP (tanpa email) · Password default: guru123'
                : `Kelas Tujuan: ${newUserClass} · Login Siswa menggunakan NISN/NIS (tanpa email)`}
            </div>

            <form onSubmit={handleCreateUser} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">Nama Lengkap</label>
                <input
                  type="text"
                  required
                  value={newUserName}
                  onChange={(e) => setNewUserName(e.target.value)}
                  placeholder={newUserRole === 'teacher' ? 'cth: Dra. Nur Hidayah' : 'cth: Ahmad Fauzi'}
                  className="w-full bg-slate-50 dark:bg-[#152733] border rounded-lg p-2"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">
                  {newUserRole === 'teacher' ? 'NIP (Nomor Induk Pegawai)' : 'NISN / NIS'}
                </label>
                <input
                  type="text"
                  required
                  value={newUserNipNisn}
                  onChange={(e) => setNewUserNipNisn(e.target.value)}
                  placeholder={newUserRole === 'teacher' ? 'cth: 198204152010012004' : 'cth: 0074512890'}
                  className="w-full bg-slate-50 dark:bg-[#152733] border rounded-lg p-2 font-mono"
                />
              </div>
              {newUserRole === 'teacher' && (
                <div>
                  <label className="block font-semibold mb-1">Mata Pelajaran Diampu</label>
                  <input
                    type="text"
                    required
                    list="school-subject-suggestions"
                    value={newUserSubject}
                    onChange={(e) => setNewUserSubject(e.target.value)}
                    placeholder="cth: Matematika Peminatan"
                    className="w-full bg-slate-50 dark:bg-[#152733] border rounded-lg p-2"
                  />
                  <datalist id="school-subject-suggestions">
                    <option value="Matematika" />
                    <option value="Matematika Peminatan" />
                    <option value="Bahasa Indonesia" />
                    <option value="Bahasa Inggris" />
                    <option value="Fisika" />
                    <option value="Kimia" />
                    <option value="Biologi" />
                    <option value="Sejarah" />
                    <option value="Ekonomi" />
                    <option value="Geografi" />
                    <option value="Sosiologi" />
                    <option value="Informatika" />
                    <option value="Pendidikan Agama Islam" />
                    <option value="PPKn" />
                    <option value="Seni Budaya" />
                    <option value="PJOK" />
                  </datalist>
                </div>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowAddUserModal(false)} className="px-3 py-1.5 bg-slate-100 dark:bg-slate-800 rounded-lg cursor-pointer">Batal</button>
                <button type="submit" className="px-4 py-1.5 bg-teal-600 text-white rounded-lg font-bold cursor-pointer">
                  {newUserRole === 'teacher' ? 'Daftarkan Guru' : 'Daftarkan Siswa'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Daftar Siswa per Kelas (Langsung di Tab Daftar Kelas) */}
      {selectedClassRoster && (() => {
        const classStudents = schoolUsers.filter(
          (u) =>
            u.role === 'student' &&
            (u.className || '').trim().toLowerCase() === selectedClassRoster.name.trim().toLowerCase()
        );
        const filteredClassStudents = classStudents.filter((u) => {
          const q = classRosterSearch.toLowerCase();
          if (!q) return true;
          return (
            u.name.toLowerCase().includes(q) ||
            (u.email || '').toLowerCase().includes(q) ||
            (u.nisn || '').toLowerCase().includes(q)
          );
        });

        return (
          <div className="fixed inset-0 z-40 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white dark:bg-[#1A2E3B] rounded-2xl max-w-3xl w-full max-h-[85vh] flex flex-col shadow-2xl border border-slate-200 dark:border-slate-700 overflow-hidden">
              <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-teal-50 dark:bg-teal-900/30 text-teal-700 dark:text-teal-300">
                    {selectedClassRoster.grade} · {selectedClassRoster.major} · {selectedClassRoster.academicYear}
                  </span>
                  <h3 className="font-bold text-base text-slate-900 dark:text-white mt-1">
                    Daftar Siswa Kelas {selectedClassRoster.name} ({classStudents.length} Siswa)
                  </h3>
                  <p className="text-xs text-slate-400">Wali Kelas: {selectedClassRoster.homeroomTeacher}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={() => openAddStudentModal(selectedClassRoster.name)}
                    className="px-3 py-1.5 bg-teal-600 hover:bg-teal-500 text-white rounded-xl text-xs font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Tambah Siswa</span>
                  </button>
                  <button
                    onClick={() => openImportModal('student', selectedClassRoster.name)}
                    className="px-3 py-1.5 bg-[#1B3644] hover:bg-[#132833] text-white rounded-xl text-xs font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5 text-teal-400" />
                    <span>Upload Siswa</span>
                  </button>
                  <button
                    onClick={() => setSelectedClassRoster(null)}
                    className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="px-5 py-3 border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-[#152733]/50 flex items-center justify-between gap-2">
                <div className="relative flex-1 max-w-xs">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={classRosterSearch}
                    onChange={(e) => setClassRosterSearch(e.target.value)}
                    placeholder="Cari nama atau NISN / NIS siswa..."
                    className="w-full pl-8 pr-3 py-1.5 bg-white dark:bg-[#1A2E3B] border border-slate-200 dark:border-slate-700 rounded-xl text-xs"
                  />
                </div>
                <span className="text-[11px] text-slate-500">
                  Menampilkan {filteredClassStudents.length} dari {classStudents.length} siswa
                </span>
              </div>

              <div className="overflow-y-auto flex-1">
                {filteredClassStudents.length === 0 ? (
                  <div className="p-10 text-center space-y-2">
                    <Users className="w-8 h-8 text-slate-300 mx-auto" />
                    <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
                      {classStudents.length === 0 ? `Belum Ada Siswa di Kelas ${selectedClassRoster.name}` : 'Siswa tidak ditemukan'}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      Klik &ldquo;Tambah Siswa&rdquo; atau &ldquo;Upload Siswa&rdquo; di atas untuk memasukkan peserta ujian ke kelas ini.
                    </p>
                  </div>
                ) : (
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 dark:bg-[#152733] border-b border-slate-200 dark:border-slate-700 text-slate-500 font-bold uppercase tracking-wider sticky top-0">
                      <tr>
                        <th className="p-3">Siswa</th>
                        <th className="p-3">NISN / NIS</th>
                        <th className="p-3">Perangkat</th>
                        <th className="p-3 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {filteredClassStudents.map((stu) => (
                        <tr key={stu.id} className="hover:bg-slate-50/50 dark:hover:bg-[#162731]">
                          <td className="p-3">
                            <p className="font-bold text-slate-900 dark:text-white">{stu.name}</p>
                            <p className="text-[11px] text-slate-400">Kelas {stu.className || selectedClassRoster.name}</p>
                          </td>
                          <td className="p-3 font-mono text-slate-600 dark:text-slate-300">{stu.nisn || '-'}</td>
                          <td className="p-3">
                            {stu.deviceRegistered ? (
                              <span className="inline-flex items-center gap-1 text-emerald-600 font-semibold text-[11px]">
                                <Lock className="w-3 h-3" /> Terikat
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-amber-600 font-semibold text-[11px]">
                                <Unlock className="w-3 h-3" /> Belum Terikat
                              </span>
                            )}
                          </td>
                          <td className="p-3 text-right space-x-1.5">
                            {stu.deviceRegistered && (
                              <button
                                onClick={() => handleResetDevice(stu)}
                                className="px-2 py-1 bg-amber-50 hover:bg-amber-100 text-amber-700 rounded-lg text-[11px] font-semibold cursor-pointer"
                              >
                                Reset Device
                              </button>
                            )}
                            <button
                              onClick={() => handleResetPassword(stu)}
                              className="px-2 py-1 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-300 rounded-lg text-[11px] font-semibold cursor-pointer"
                            >
                              Reset Password
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* Modal Upload & Import File Khusus Guru (Tab Guru & Siswa) atau Khusus Siswa per Kelas (Tab Daftar Kelas) */}
      {showImportModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#1A2E3B] rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 dark:border-slate-700 space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-700">
              <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                {importRole === 'teacher'
                  ? 'Upload Data Guru (PDF / Doc / Excel / CSV)'
                  : `Upload Data Siswa Kelas ${importTargetClass}`}
              </h3>
              <button
                onClick={() => {
                  if (!isImportingUsers) {
                    setShowImportModal(false);
                    setImportError(null);
                  }
                }}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              {importError && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-200 text-xs font-medium">
                  {importError}
                </div>
              )}

              <div className="p-3 rounded-xl bg-teal-50/80 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-800 space-y-1">
                <p className="font-bold text-teal-800 dark:text-teal-200">
                  {importRole === 'teacher'
                    ? 'Target Import: Akun Guru Mapel'
                    : `Target Import: Siswa Kelas ${importTargetClass}`}
                </p>
                <p className="text-[11px] text-teal-700 dark:text-teal-300">
                  {importRole === 'teacher'
                    ? 'AI akan mengekstrak Nama, NIP, dan Mata Pelajaran (tanpa email) lalu mendaftarkannya sebagai akun Guru.'
                    : `AI akan mengekstrak Nama dan NISN / NIS (tanpa email), lalu seluruh siswa langsung terdaftar ke kelas "${importTargetClass}".`}
                </p>
              </div>

              <div
                onClick={() => {
                  if (isImportingUsers) return;
                  const resolvedTargetClass = importRole === 'student' ? importTargetClass.trim() : '';

                  const fileInput = document.createElement('input');
                  fileInput.type = 'file';
                  fileInput.accept = '.pdf,.doc,.docx,.xls,.xlsx,.csv,.txt';
                  fileInput.onchange = async (evt: any) => {
                    const file = evt.target.files?.[0];
                    if (!file) return;
                    if (file.size === 0) {
                      setImportError(`File "${file.name}" kosong (0 byte). Silakan pilih file yang berisi data.`);
                      return;
                    }

                    setImportError(null);
                    setIsImportingUsers(true);

                    const reader = new FileReader();
                    reader.onerror = () => {
                      setIsImportingUsers(false);
                      setImportError(`Gagal membaca file "${file.name}" dari perangkat.`);
                    };
                    reader.onload = async () => {
                      const base64 = String(reader.result || '');
                      setNotification(`Memproses dan membaca file ${file.name} dengan AI...`);
                      try {
                        const res = await fetch('/api/gemini/parse-users-file', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({
                            fileBase64: base64,
                            fileName: file.name,
                            mimeType: file.type || '',
                            role: importRole,
                            targetClassName: resolvedTargetClass || undefined
                          })
                        });
                        const data = await safeParseResponseJson(res);
                        if (!res.ok || !data.success) {
                          throw new Error(data.error || 'Gagal membaca file roster.');
                        }
                        const importedUsers: User[] = (data.users || []).map((u: User) => ({
                          ...u,
                          email: '',
                          role: importRole,
                          subject:
                            importRole === 'teacher'
                              ? (u.subject && u.subject.trim() ? u.subject.trim() : 'Mata Pelajaran Umum')
                              : undefined,
                          className:
                            importRole === 'student'
                              ? resolvedTargetClass || u.className || 'XII MIPA 1'
                              : undefined,
                          school: currentUser.school,
                          schoolId: currentUser.schoolId
                        }));
                        if (onAddUsersBulk) {
                          onAddUsersBulk(importedUsers);
                        } else {
                          importedUsers.forEach((u) => onAddUser(u));
                        }
                        setShowImportModal(false);
                        setImportError(null);
                        setNotification(
                          importRole === 'student' && resolvedTargetClass
                            ? `Berhasil mengimpor ${importedUsers.length} siswa langsung ke kelas ${resolvedTargetClass}!`
                            : `Berhasil mengimpor ${importedUsers.length} akun Guru dari file ${file.name}!`
                        );
                      } catch (err: any) {
                        const msg = err.message || 'Gagal memproses file roster.';
                        setImportError(msg);
                        setNotification(`Gagal import file: ${msg}`);
                      } finally {
                        setIsImportingUsers(false);
                      }
                    };
                    reader.readAsDataURL(file);
                  };
                  fileInput.click();
                }}
                className={`border-2 border-dashed border-teal-300 dark:border-teal-800 hover:border-teal-500 bg-teal-50/40 dark:bg-teal-950/20 rounded-2xl p-6 text-center transition-colors space-y-2 ${
                  isImportingUsers ? 'opacity-60 cursor-wait' : 'cursor-pointer'
                }`}
              >
                <div className="w-10 h-10 rounded-2xl bg-teal-100 dark:bg-teal-900/50 text-teal-700 dark:text-teal-300 flex items-center justify-center mx-auto">
                  <Upload className={`w-5 h-5 ${isImportingUsers ? 'animate-bounce' : ''}`} />
                </div>
                <p className="font-bold text-slate-800 dark:text-slate-100">
                  {isImportingUsers ? 'Sedang membaca & mengekstrak data file...' : 'Klik untuk Pilih File (PDF, Word, Excel, CSV)'}
                </p>
                <p className="text-[11px] text-slate-400">
                  {importRole === 'student'
                    ? `AI akan otomatis membaca Nama dan NISN / NIS siswa lalu menempatkannya ke kelas ${importTargetClass} (tanpa email).`
                    : 'AI akan otomatis membaca Nama, NIP, dan Mata Pelajaran yang diampu guru (tanpa email).'}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
