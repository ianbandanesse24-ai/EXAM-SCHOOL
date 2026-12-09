import React from 'react';
import { 
  LayoutDashboard, 
  Building2, 
  Server, 
  Database, 
  Sliders, 
  CheckCircle2, 
  Building, 
  Users, 
  ShieldAlert, 
  FileSpreadsheet, 
  BookOpen, 
  Sparkles, 
  Layers, 
  RotateCcw, 
  Power,
  Play,
  Award,
  FileUp,
  PenSquare
} from 'lucide-react';
import { User, UserRole } from '../types';

interface SidebarProps {
  currentTab: string;
  setCurrentTab: (tab: string) => void;
  currentUser: User;
  canTeacherMonitor?: boolean;
  onLogout: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ 
  currentTab, 
  setCurrentTab, 
  currentUser,
  canTeacherMonitor = false,
  onLogout 
}) => {
  const getNavItems = (role: UserRole) => {
    switch (role) {
      case 'developer':
        return [
          { id: 'dashboard', label: 'Dashboard Platform', icon: LayoutDashboard },
          { id: 'dev_tenants', label: 'Kelola Sekolah / Tenant', icon: Building2 },
          { id: 'dev_schema', label: 'Supabase SQL Schema', icon: Database, badge: 'SQL' },
          { id: 'dev_health', label: 'Kesehatan Server', icon: Server, badge: 'Live' },
          { id: 'dev_backup', label: 'Backup & Audit Log', icon: Database },
          { id: 'dev_ai_config', label: 'Kebijakan Engine AI', icon: Sliders },
        ];
      case 'school_admin':
        return [
          { id: 'dashboard', label: 'Dashboard Sekolah', icon: LayoutDashboard },
          { id: 'admin_approvals', label: 'Persetujuan & Progres Ujian', icon: CheckCircle2, badge: 'Penting' },
          { id: 'admin_proctoring', label: 'Monitoring Ujian Live', icon: ShieldAlert, badge: 'Live' },
          { id: 'admin_master', label: 'Data Master & Kelas', icon: Building },
          { id: 'admin_users', label: 'Guru & Siswa (Reset)', icon: Users },
          { id: 'admin_policy', label: 'Kebijakan Anti-Nyontek', icon: ShieldAlert },
          { id: 'admin_reports', label: 'Laporan Rekap Nilai', icon: FileSpreadsheet },
        ];
      case 'teacher':
        return [
          { id: 'dashboard', label: 'Dashboard Guru', icon: LayoutDashboard },
          { id: 'teacher_pdf_import', label: 'Upload Soal File (Lengkap)', icon: FileUp, badge: 'File' },
          { id: 'teacher_manual', label: 'Buat Soal Manual', icon: PenSquare },
          { id: 'teacher_exams', label: 'Susun & Ajukan Ujian', icon: Layers },
          ...(canTeacherMonitor
            ? [{ id: 'proctoring', label: 'Monitoring Ujian Mapel', icon: ShieldAlert, badge: 'Diizinkan' }]
            : []),
          { id: 'teacher_remedial', label: 'Remedial & Susulan', icon: RotateCcw },
          { id: 'grades', label: 'Nilai & Analisis', icon: Award },
        ];
      case 'student':
      default:
        return [
          { id: 'dashboard', label: 'Dashboard Siswa', icon: LayoutDashboard },
          { id: 'student_exams', label: 'Ujian Aktif (Token)', icon: Play, badge: 'Aktif' },
          { id: 'student_history', label: 'Riwayat & Sertifikat', icon: Award },
        ];
    }
  };

  const navItems = getNavItems(currentUser.role);

  return (
    <aside className="w-64 bg-[#1B3644] dark:bg-[#11242E] text-white flex flex-col justify-between py-6 shrink-0 transition-colors select-none relative z-20">
      <div>
        {/* Profile Section */}
        <div className="flex flex-col items-center text-center px-4 mb-7">
          <div className="relative mb-2.5">
            <img
              src={currentUser.avatar}
              alt={currentUser.name}
              className="w-16 h-16 rounded-full object-cover border-2 border-white/80 shadow-md ring-4 ring-white/10"
            />
            <span className="absolute bottom-0 right-0 w-3.5 h-3.5 bg-emerald-400 border-2 border-[#1B3644] rounded-full"></span>
          </div>
          <h3 className="font-semibold text-sm text-white tracking-wide truncate max-w-[200px]">{currentUser.name}</h3>
          <p className="text-[11px] text-[#8FA7B5] mt-0.5 truncate max-w-[200px]">
            {currentUser.role === 'teacher'
              ? `NIP: ${currentUser.nip || '-'}${currentUser.subject ? ` · ${currentUser.subject}` : ''}`
              : currentUser.role === 'student'
              ? `NISN/NIS: ${currentUser.nisn || '-'}${currentUser.className ? ` · ${currentUser.className}` : ''}`
              : currentUser.email || currentUser.nip || ''}
          </p>
          <span className="mt-2 text-[10px] font-semibold tracking-wider uppercase px-2.5 py-0.5 rounded-full bg-white/10 text-teal-200">
            {currentUser.role === 'developer' 
              ? 'Super Admin Platform' 
              : currentUser.role === 'school_admin' 
              ? 'Admin Sekolah' 
              : currentUser.role === 'teacher' 
              ? 'Guru Pengajar' 
              : 'Siswa Peserta'}
          </span>
        </div>

        {/* Navigation Items */}
        <nav className="space-y-1 pl-4">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = currentTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setCurrentTab(item.id)}
                className={`w-full flex items-center justify-between px-4 py-2.5 rounded-l-2xl text-xs font-medium transition-all duration-150 group relative cursor-pointer ${
                  isActive
                    ? 'bg-[#F3F7F9] dark:bg-[#162731] text-[#1B3644] dark:text-teal-300 font-bold shadow-md'
                    : 'text-[#9EB5C4] hover:text-white hover:bg-white/5'
                }`}
              >
                <div className="flex items-center gap-3">
                  <Icon className={`w-4 h-4 transition-transform group-hover:scale-110 ${
                    isActive ? 'text-[#1B3644] dark:text-teal-300' : 'text-[#8EA5B5]'
                  }`} />
                  <span className="truncate">{item.label}</span>
                </div>

                {item.badge && !isActive && (
                  <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-md shrink-0 ${
                    item.badge === 'Live' ? 'bg-rose-500/80 text-white' : item.badge === 'Penting' ? 'bg-amber-500/80 text-white' : 'bg-teal-500/20 text-teal-200'
                  }`}>
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Logout button at bottom */}
      <div className="px-6 pt-4 border-t border-white/10">
        <button
          onClick={onLogout}
          className="w-full flex items-center gap-3 py-2 text-xs font-semibold text-[#8FA7B5] hover:text-white transition-colors group cursor-pointer"
        >
          <div className="w-6 h-6 rounded-full border border-[#8FA7B5] group-hover:border-white flex items-center justify-center transition-colors">
            <Power className="w-3 h-3 text-[#8FA7B5] group-hover:text-white transition-colors" />
          </div>
          <span>Keluar Akun</span>
        </button>
      </div>
    </aside>
  );
};
