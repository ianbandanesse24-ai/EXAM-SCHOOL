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
  CheckCircle
} from 'lucide-react';
import { User, Exam, MasterClass, SystemSettings, ExamAttempt, ViolationLog, SchoolTenant } from '../../types';

interface SchoolAdminViewProps {
  currentUser: User;
  tenant?: SchoolTenant;
  users: User[];
  onAddUser: (u: User) => void;
  onUpdateUser: (u: User) => void;
  exams: Exam[];
  onApproveExam: (examId: string) => void;
  onRejectExam: (examId: string) => void;
  masterClasses: MasterClass[];
  onAddClass: (c: MasterClass) => void;
  settings: SystemSettings;
  onUpdateSettings: (s: SystemSettings) => void;
  attempts: ExamAttempt[];
  violations: ViolationLog[];
  activeTabKey?: string;
}

export const SchoolAdminView: React.FC<SchoolAdminViewProps> = ({
  currentUser,
  tenant,
  users,
  onAddUser,
  onUpdateUser,
  exams,
  onApproveExam,
  onRejectExam,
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
  const [notification, setNotification] = useState<string | null>(null);

  // Modals
  const [showAddClassModal, setShowAddClassModal] = useState(false);
  const [showAddUserModal, setShowAddUserModal] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [isImportingUsers, setIsImportingUsers] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);

  // New Class Form
  const [newClassName, setNewClassName] = useState('XII MIPA 3');
  const [newClassGrade, setNewClassGrade] = useState('XII');
  const [newClassMajor, setNewClassMajor] = useState('MIPA');
  const [newHomeroom, setNewHomeroom] = useState('Siti Rahmawati, S.Pd');

  // New User Form
  const [newUserName, setNewUserName] = useState('');
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserRole, setNewUserRole] = useState<'teacher' | 'student'>('student');
  const [newUserNipNisn, setNewUserNipNisn] = useState('');
  const [newUserClass, setNewUserClass] = useState('XII MIPA 1');

  // School Anti-Cheat policy settings
  const [policyForm, setPolicyForm] = useState<SystemSettings>(settings);

  // Tenant-scoped filtering so Admin Sekolah only sees their own school data
  const schoolId = currentUser.schoolId || tenant?.id;
  const schoolUsers = users.filter((u) => u.role !== 'developer' && (!schoolId || !u.schoolId || u.schoolId === schoolId));
  const schoolExams = exams.filter((e) => !schoolId || !e.schoolId || e.schoolId === schoolId);
  const schoolClasses = masterClasses.filter((c) => !schoolId || !c.schoolId || c.schoolId === schoolId);

  const pendingExams = schoolExams.filter((e) => e.status === 'pending_approval' || !e.approvedByAdmin);
  const approvedExams = schoolExams.filter((e) => e.approvedByAdmin);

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
    const created: User = {
      id: `usr-${Date.now()}`,
      name: newUserName,
      email: newUserEmail,
      role: newUserRole,
      nip: newUserRole === 'teacher' ? newUserNipNisn : undefined,
      nisn: newUserRole === 'student' ? newUserNipNisn : undefined,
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
    setNotification(`Pengguna ${created.name} (${created.role}) berhasil ditambahkan.`);
    setTimeout(() => setNotification(null), 3000);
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

      {/* TAB 1: Approval Ujian yang Diajukan Guru */}
      {activeTab === 'approvals' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Daftar Pengajuan Jadwal Ujian dari Guru ({pendingExams.length} Menunggu Persetujuan)
            </h3>
            <span className="text-xs text-slate-500">Ujian hanya dapat diakses siswa setelah disetujui Admin Sekolah</span>
          </div>

          {pendingExams.length === 0 ? (
            <div className="p-10 bg-white dark:bg-[#1A2E3B] rounded-2xl border border-slate-200/80 dark:border-slate-800 text-center space-y-2">
              <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto" />
              <h4 className="font-bold text-sm text-slate-800 dark:text-slate-200">Semua Jadwal Ujian Telah Disetujui</h4>
              <p className="text-xs text-slate-400">Tidak ada pengajuan jadwal ujian yang tertunda saat ini.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {pendingExams.map((ex) => (
                <div key={ex.id} className="p-5 bg-white dark:bg-[#1A2E3B] rounded-2xl border border-amber-300 dark:border-amber-800 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300">
                      {ex.subject} · {ex.grade} · Guru: {ex.teacherName}
                    </span>
                    <span className="text-[10px] font-bold text-amber-600">Menunggu Review</span>
                  </div>

                  <h4 className="font-bold text-sm text-slate-900 dark:text-white">{ex.title}</h4>

                  <div className="grid grid-cols-2 gap-2 text-xs text-slate-500">
                    <div>Durasi: {ex.durationMinutes} Menit</div>
                    <div>KKM: {ex.passingScore || 75}</div>
                    <div>Jumlah Soal: {ex.questions.length} Butir</div>
                    <div>Token: <span className="font-mono font-bold text-slate-700 dark:text-slate-200">{ex.token}</span></div>
                  </div>

                  <div className="flex items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <button
                      onClick={() => onApproveExam(ex.id)}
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
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: Data Master & Kelas */}
      {activeTab === 'master' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">Manajemen Kelas & Rombel</h3>
            <button
              onClick={() => setShowAddClassModal(true)}
              className="px-3.5 py-2 bg-teal-600 hover:bg-teal-500 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Tambah Kelas Baru</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {schoolClasses.map((cls) => (
              <div key={cls.id} className="p-5 bg-white dark:bg-[#1A2E3B] rounded-2xl border border-slate-200/80 dark:border-slate-800 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-teal-50 dark:bg-teal-900/30 text-teal-700 dark:text-teal-300">
                    {cls.grade} · {cls.major}
                  </span>
                  <span className="text-xs text-slate-400">{cls.academicYear}</span>
                </div>
                <h4 className="font-bold text-base text-slate-900 dark:text-white mt-1">{cls.name}</h4>
                <p className="text-xs text-slate-500">Wali Kelas: <span className="font-semibold text-slate-700 dark:text-slate-300">{cls.homeroomTeacher}</span></p>
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-400">
                  <span>Kapasitas Peserta:</span>
                  <span className="font-bold text-teal-600">{cls.studentCount} Siswa</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: Manajemen Guru & Siswa + Reset Perangkat */}
      {activeTab === 'users' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Direktori Pengguna & Kontrol Perangkat</h3>
              <p className="text-xs text-slate-400">Reset device binding dan password guru/siswa yang mengalami kendala masuk.</p>
            </div>
            <div className="flex items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari nama / email..."
                  className="pl-8 pr-3 py-1.5 bg-white dark:bg-[#1A2E3B] border border-slate-200 dark:border-slate-700 rounded-xl text-xs w-52"
                />
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setShowImportModal(true)}
                  className="px-3.5 py-2 bg-[#1B3644] hover:bg-[#132833] text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
                >
                  <Upload className="w-3.5 h-3.5 text-teal-400" />
                  <span>Upload File Guru / Siswa (PDF/Doc/Excel)</span>
                </button>
                <button
                  onClick={() => setShowAddUserModal(true)}
                  className="px-3.5 py-2 bg-teal-600 hover:bg-teal-500 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Tambah Akun</span>
                </button>
              </div>
            </div>
          </div>

          <div className="bg-white dark:bg-[#1A2E3B] rounded-2xl border border-slate-200/80 dark:border-slate-800 overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-[#152733] border-b border-slate-200 dark:border-slate-700 text-slate-500 font-bold uppercase tracking-wider">
                  <tr>
                    <th className="p-3.5">Nama & Email</th>
                    <th className="p-3.5">Peran</th>
                    <th className="p-3.5">Kelas / NIP</th>
                    <th className="p-3.5">Status Perangkat</th>
                    <th className="p-3.5 text-right">Aksi Admin</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {schoolUsers
                    .filter((u) => u.name.toLowerCase().includes(search.toLowerCase()) || u.email.toLowerCase().includes(search.toLowerCase()))
                    .map((u) => (
                      <tr key={u.id} className="hover:bg-slate-50/50 dark:hover:bg-[#162731]">
                        <td className="p-3.5 flex items-center gap-3">
                          <img src={u.avatar} alt={u.name} className="w-9 h-9 rounded-full object-cover border border-slate-200" />
                          <div>
                            <p className="font-bold text-slate-900 dark:text-white">{u.name}</p>
                            <p className="text-[11px] text-slate-400">{u.email}</p>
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
                          {u.className || u.nip || u.nisn || '-'}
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

      {/* TAB 4: Kebijakan Anti-Nyontek Sekolah */}
      {activeTab === 'anti_cheat' && (
        <form onSubmit={handleSavePolicy} className="bg-white dark:bg-[#1A2E3B] p-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-5 max-w-2xl">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
            <ShieldAlert className="w-5 h-5 text-teal-600" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">Aturan & Batas Keamanan Ujian Sekolah</h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="block font-semibold mb-1 text-slate-700 dark:text-slate-300">Batas Pelanggaran Sebelum Dikunci</label>
              <input
                type="number"
                min={1}
                max={10}
                value={policyForm.maxViolationsAllowed}
                onChange={(e) => setPolicyForm({ ...policyForm, maxViolationsAllowed: Number(e.target.value) })}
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
          </div>

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex justify-end">
            <button
              type="submit"
              className="px-5 py-2.5 bg-teal-600 hover:bg-teal-500 text-white rounded-xl text-xs font-bold cursor-pointer shadow-xs"
            >
              Simpan Kebijakan Sekolah
            </button>
          </div>
        </form>
      )}

      {/* TAB 5: Laporan & Analisis */}
      {activeTab === 'reports' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Rekapitulasi Nilai & Laporan Pelanggaran</h3>
              <p className="text-xs text-slate-400">Analisis tingkat kelulusan KKM dan rekap insiden keamanan ujian sekolah.</p>
            </div>
            <button
              onClick={() => setNotification('Laporan rekap nilai berhasil diekspor ke file Excel (.xlsx)!')}
              className="px-3.5 py-2 bg-teal-600 hover:bg-teal-500 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Ekspor ke Excel / PDF</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-5 bg-white dark:bg-[#1A2E3B] rounded-2xl border border-slate-200/80 dark:border-slate-800 space-y-1">
              <span className="text-xs text-slate-400">Rata-rata Nilai Sekolah</span>
              <p className="text-2xl font-bold text-slate-900 dark:text-white">84.5 / 100</p>
              <span className="text-[10px] text-emerald-600 font-bold">↑ 3.2% dari ujian sebelumnya</span>
            </div>
            <div className="p-5 bg-white dark:bg-[#1A2E3B] rounded-2xl border border-slate-200/80 dark:border-slate-800 space-y-1">
              <span className="text-xs text-slate-400">Tingkat Kelulusan KKM</span>
              <p className="text-2xl font-bold text-emerald-600">92.4%</p>
              <span className="text-[10px] text-slate-400">3 Siswa memerlukan remedial</span>
            </div>
            <div className="p-5 bg-white dark:bg-[#1A2E3B] rounded-2xl border border-slate-200/80 dark:border-slate-800 space-y-1">
              <span className="text-xs text-slate-400">Total Insiden Pelanggaran</span>
              <p className="text-2xl font-bold text-amber-600">{violations.length}</p>
              <span className="text-[10px] text-slate-400">Tercatat dalam audit log</span>
            </div>
          </div>
        </div>
      )}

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

      {/* Modal Tambah Akun Guru / Siswa */}
      {showAddUserModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#1A2E3B] rounded-2xl max-w-sm w-full p-6 shadow-2xl border border-slate-200 dark:border-slate-700 space-y-4">
            <h3 className="font-bold text-sm text-slate-900 dark:text-white">Tambah Akun Pengguna Baru</h3>
            <form onSubmit={handleCreateUser} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">Nama Lengkap</label>
                <input
                  type="text"
                  required
                  value={newUserName}
                  onChange={(e) => setNewUserName(e.target.value)}
                  placeholder="cth: Dra. Nur Hidayah"
                  className="w-full bg-slate-50 dark:bg-[#152733] border rounded-lg p-2"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Email</label>
                <input
                  type="email"
                  required
                  value={newUserEmail}
                  onChange={(e) => setNewUserEmail(e.target.value)}
                  placeholder="cth: nur@sekolah.sch.id"
                  className="w-full bg-slate-50 dark:bg-[#152733] border rounded-lg p-2"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-semibold mb-1">Peran</label>
                  <select
                    value={newUserRole}
                    onChange={(e) => setNewUserRole(e.target.value as any)}
                    className="w-full bg-slate-50 dark:bg-[#152733] border rounded-lg p-2"
                  >
                    <option value="student">Siswa</option>
                    <option value="teacher">Guru</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">{newUserRole === 'teacher' ? 'NIP' : 'NISN'}</label>
                  <input
                    type="text"
                    required
                    value={newUserNipNisn}
                    onChange={(e) => setNewUserNipNisn(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-[#152733] border rounded-lg p-2"
                  />
                </div>
              </div>
              {newUserRole === 'student' && (
                <div>
                  <label className="block font-semibold mb-1">Kelas</label>
                  <select
                    value={newUserClass}
                    onChange={(e) => setNewUserClass(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-[#152733] border rounded-lg p-2"
                  >
                    {masterClasses.map((cls) => (
                      <option key={cls.id} value={cls.name}>{cls.name}</option>
                    ))}
                  </select>
                </div>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowAddUserModal(false)} className="px-3 py-1.5 bg-slate-100 dark:bg-slate-800 rounded-lg cursor-pointer">Batal</button>
                <button type="submit" className="px-4 py-1.5 bg-teal-600 text-white rounded-lg font-bold cursor-pointer">Daftarkan Akun</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Upload & Import File Guru / Siswa (PDF, Doc, Excel) */}
      {showImportModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#1A2E3B] rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 dark:border-slate-700 space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-700">
              <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                Upload Data Roster (PDF / Doc / Excel / CSV)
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

              <div>
                <label className="block font-semibold mb-1">Target Peran Pengguna</label>
                <select
                  id="import-role-select"
                  defaultValue="student"
                  disabled={isImportingUsers}
                  className="w-full bg-slate-50 dark:bg-[#152733] border rounded-lg p-2 font-medium disabled:opacity-60"
                >
                  <option value="student">Siswa (Otomatis ekstrak Nama, NISN, Kelas, Email)</option>
                  <option value="teacher">Guru (Otomatis ekstrak Nama, NIP, Email)</option>
                </select>
              </div>

              <div
                onClick={() => {
                  if (isImportingUsers) return;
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
                    const roleSelect = (document.getElementById('import-role-select') as HTMLSelectElement)?.value || 'student';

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
                            role: roleSelect
                          })
                        });
                        const data = await res.json();
                        if (!res.ok || !data.success) {
                          throw new Error(data.error || 'Gagal membaca file roster.');
                        }
                        const importedUsers: User[] = data.users || [];
                        importedUsers.forEach((u) => {
                          onAddUser({
                            ...u,
                            school: currentUser.school,
                            schoolId: currentUser.schoolId
                          });
                        });
                        setShowImportModal(false);
                        setImportError(null);
                        setNotification(`Berhasil mengimpor ${importedUsers.length} akun ${roleSelect === 'teacher' ? 'Guru' : 'Siswa'} dari file ${file.name}!`);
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
                <p className="text-[11px] text-slate-400">AI akan otomatis membaca nama, NIP/NISN, kelas, dan email.</p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
