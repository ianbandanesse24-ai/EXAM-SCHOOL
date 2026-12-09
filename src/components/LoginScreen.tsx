import React, { useState, useEffect } from 'react';
import { 
  Shield, 
  User as UserIcon, 
  BookOpen, 
  GraduationCap, 
  Eye, 
  EyeOff, 
  AlertCircle, 
  ArrowRight,
  KeyRound,
  Globe,
  Building2,
  ArrowLeft
} from 'lucide-react';
import { User, UserRole, SchoolTenant } from '../types';

interface LoginScreenProps {
  onLoginSuccess: (user: User) => void;
  users: User[];
  activeSchoolTenant?: SchoolTenant | null;
  unknownSchoolSlug?: string | null;
  tenants?: SchoolTenant[];
  onSelectSchoolPortal?: (slug: string | null) => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({ 
  onLoginSuccess, 
  users,
  activeSchoolTenant = null,
  unknownSchoolSlug = null,
  tenants = [],
  onSelectSchoolPortal,
}) => {
  const [selectedRole, setSelectedRole] = useState<UserRole>(
    activeSchoolTenant ? 'school_admin' : 'developer'
  );
  const [userInput, setUserInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  // Dynamically find demo credentials matching the active school (or global fallback)
  const getDemoAccountForRole = (role: UserRole) => {
    if (role === 'developer') {
      return users.find((u) => u.role === 'developer');
    }
    if (activeSchoolTenant) {
      return users.find((u) => u.role === role && u.schoolId === activeSchoolTenant.id);
    }
    return users.find((u) => u.role === role);
  };

  // Tab configurations
  const allRoleTabs: { 
    id: UserRole; 
    label: string; 
    icon: any; 
    userPlaceholder: string;
    description: string;
    fallbackPass: string;
  }[] = [
    {
      id: 'developer',
      label: 'Developer',
      icon: Shield,
      userPlaceholder: 'NIP / Email (e.g. Ian.bandanesse24@gmail.com)',
      description: 'Akses penuh arsitektur platform, kelola sekolah tenant, dan audit log keamanan.',
      fallbackPass: 'Abiyan2025'
    },
    {
      id: 'school_admin',
      label: 'Admin Sekolah',
      icon: UserIcon,
      userPlaceholder: 'NIP / Email Admin Sekolah',
      description: 'Pemegang URL portal sekolah, data master, persetujuan ujian, dan kontrol perangkat.',
      fallbackPass: 'admin123'
    },
    {
      id: 'teacher',
      label: 'Guru / Pengajar',
      icon: BookOpen,
      userPlaceholder: 'Masukkan NIP Guru (cth: 198204152010012004)',
      description: 'Masuk dengan NIP untuk pembuatan bank soal AI, manajemen ujian, dan monitoring mapel.',
      fallbackPass: 'guru123'
    },
    {
      id: 'student',
      label: 'Siswa',
      icon: GraduationCap,
      userPlaceholder: 'Masukkan NISN / NIS Siswa (cth: 0074512890)',
      description: 'Masuk dengan NISN / NIS untuk pengerjaan ujian terproteksi kamera & anti-nyontek.',
      fallbackPass: 'siswa123'
    }
  ];

  // When inside a dedicated school URL, Developer tab is hidden so only school roles appear
  const visibleRoleTabs = activeSchoolTenant
    ? allRoleTabs.filter((t) => t.id !== 'developer')
    : allRoleTabs;

  const getLoginIdentifier = (acc: User | undefined, role: UserRole) => {
    if (!acc) return '';
    if (role === 'teacher') return acc.nip || acc.email || '';
    if (role === 'student') return acc.nisn || acc.email || '';
    return acc.email || acc.nip || '';
  };

  // Sync default role and autofill credentials when switching between main portal & school URL
  useEffect(() => {
    const defaultRole: UserRole = activeSchoolTenant ? 'school_admin' : 'developer';
    setSelectedRole(defaultRole);
    setErrorMessage(null);
    const demoAcc = getDemoAccountForRole(defaultRole);
    if (demoAcc) {
      setUserInput(getLoginIdentifier(demoAcc, defaultRole));
      setPasswordInput(demoAcc.password || (defaultRole === 'developer' ? 'Abiyan2025' : 'admin123'));
    } else {
      setUserInput('');
      setPasswordInput('');
    }
  }, [activeSchoolTenant?.id]);

  const currentTabConfig = visibleRoleTabs.find((t) => t.id === selectedRole) || visibleRoleTabs[0];
  const currentDemoAccount = getDemoAccountForRole(selectedRole);

  const handleSelectRole = (role: UserRole) => {
    setSelectedRole(role);
    setErrorMessage(null);
    const demoAcc = getDemoAccountForRole(role);
    const tab = allRoleTabs.find((t) => t.id === role)!;
    if (demoAcc) {
      setUserInput(getLoginIdentifier(demoAcc, role));
      setPasswordInput(demoAcc.password || tab.fallbackPass);
    } else {
      setUserInput('');
      setPasswordInput('');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (activeSchoolTenant && activeSchoolTenant.status !== 'active') {
      setErrorMessage(`Portal sekolah "${activeSchoolTenant.name}" sedang dinonaktifkan. Hubungi Developer platform.`);
      return;
    }

    setIsLoading(true);
    setErrorMessage(null);

    setTimeout(() => {
      const cleanUser = userInput.trim().toLowerCase();

      // Find user matching role and identifier
      const matchedUser = users.find((u) => {
        if (u.role !== selectedRole || !cleanUser) return false;

        const nipMatch = Boolean(u.nip && u.nip.trim().toLowerCase() === cleanUser);
        const nisnMatch = Boolean(u.nisn && u.nisn.trim().toLowerCase() === cleanUser);
        const emailMatch = Boolean(u.email && u.email.trim().toLowerCase() === cleanUser);

        if (selectedRole === 'teacher') return nipMatch || emailMatch;
        if (selectedRole === 'student') return nisnMatch || emailMatch;
        return emailMatch || nipMatch || nisnMatch;
      });

      if (!matchedUser) {
        setIsLoading(false);
        const idHint =
          selectedRole === 'teacher'
            ? 'NIP Anda'
            : selectedRole === 'student'
            ? 'NISN / NIS Anda'
            : 'NIP / Email Anda';
        setErrorMessage(`User "${userInput}" tidak terdaftar sebagai ${currentTabConfig.label}. Silakan periksa kembali ${idHint}.`);
        return;
      }

      // Enforce school tenant isolation when entering via a school's dedicated URL
      if (activeSchoolTenant && matchedUser.schoolId !== activeSchoolTenant.id) {
        setIsLoading(false);
        setErrorMessage(
          `Akses ditolak: Akun "${matchedUser.name}" terdaftar di ${matchedUser.school || 'sekolah lain'}, bukan di ${activeSchoolTenant.name}. Silakan masuk melalui URL resmi sekolah Anda.`
        );
        return;
      }

      if (matchedUser.password && matchedUser.password !== passwordInput) {
        setIsLoading(false);
        setErrorMessage('Password yang Anda masukkan salah. Silakan coba lagi.');
        return;
      }

      setIsLoading(false);
      onLoginSuccess(matchedUser);
    }, 350);
  };

  const handleQuickFill = () => {
    if (currentDemoAccount) {
      setUserInput(getLoginIdentifier(currentDemoAccount, selectedRole));
      setPasswordInput(currentDemoAccount.password || currentTabConfig.fallbackPass);
      setErrorMessage(null);
    }
  };

  // Unknown school slug screen
  if (unknownSchoolSlug) {
    return (
      <div className="min-h-screen bg-[#DDE8ED] dark:bg-[#0B151C] flex items-center justify-center p-4 font-sans">
        <div className="max-w-md w-full bg-white dark:bg-[#152733] border border-slate-300/80 dark:border-slate-800 rounded-3xl shadow-2xl p-8 text-center space-y-5">
          <div className="w-14 h-14 rounded-2xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 flex items-center justify-center mx-auto">
            <AlertCircle className="w-7 h-7" />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">URL Sekolah Tidak Ditemukan</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Alamat portal <span className="font-mono font-bold text-rose-600">/sekolah/{unknownSchoolSlug}</span> belum terdaftar atau telah dihapus.
            </p>
          </div>
          {tenants.length > 0 && (
            <div className="text-left space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <p className="text-[11px] font-bold text-slate-500 uppercase">Portal Sekolah Aktif:</p>
              <div className="space-y-1.5">
                {tenants.map((t) => (
                  <button
                    key={t.id}
                    onClick={() => onSelectSchoolPortal?.(t.slug)}
                    className="w-full flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-[#1A2E3B] hover:bg-teal-50 dark:hover:bg-teal-950/30 border border-slate-200 dark:border-slate-700 text-xs cursor-pointer transition-colors"
                  >
                    <span className="font-semibold text-slate-800 dark:text-slate-100">{t.name}</span>
                    <span className="font-mono text-[10px] text-teal-600">/sekolah/{t.slug}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
          <button
            onClick={() => onSelectSchoolPortal?.(null)}
            className="w-full py-2.5 bg-[#1B3644] hover:bg-[#254A5E] text-white rounded-xl text-xs font-bold cursor-pointer flex items-center justify-center gap-2"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Kembali ke Portal Utama</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#DDE8ED] dark:bg-[#0B151C] flex items-center justify-center p-4 sm:p-6 font-sans">
      <div className="w-full max-w-4xl bg-white dark:bg-[#152733] border border-slate-300/80 dark:border-slate-800 rounded-3xl shadow-2xl overflow-hidden flex flex-col md:flex-row transition-all">
        {/* Left Side: Brand Visual (School-Branded when accessed via /sekolah/:slug) */}
        <div className="md:w-5/12 bg-[#1B3644] text-white p-8 flex flex-col justify-between relative overflow-hidden">
          <div className="absolute -top-16 -right-16 w-56 h-56 bg-teal-500/20 rounded-full blur-3xl pointer-events-none"></div>
          <div className="absolute -bottom-16 -left-16 w-56 h-56 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none"></div>

          <div className="relative z-10 space-y-6">
            {/* Logo */}
            <div className="flex items-center gap-3">
              {activeSchoolTenant?.logoUrl ? (
                <img
                  src={activeSchoolTenant.logoUrl}
                  alt={`Logo ${activeSchoolTenant.name}`}
                  className="w-12 h-12 rounded-xl object-cover border-2 border-teal-300/60 shadow-md bg-white shrink-0"
                />
              ) : (
                <div className="w-11 h-11 rounded-xl bg-teal-400 text-[#1B3644] flex items-center justify-center font-bold text-lg shadow-md shrink-0">
                  {activeSchoolTenant ? <Building2 className="w-5 h-5" /> : '🛡️'}
                </div>
              )}
              <div>
                <h1 className="font-extrabold text-lg tracking-tight text-white">
                  {activeSchoolTenant ? activeSchoolTenant.name : 'ExamGuard ID'}
                </h1>
                <p className="text-[11px] text-teal-200">
                  {activeSchoolTenant
                    ? `Kode Sekolah: ${activeSchoolTenant.code}`
                    : 'Sistem Ujian Sekolah Anti-Nyontek'}
                </p>
              </div>
            </div>

            <div className="space-y-2 pt-2">
              <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-white/10 text-teal-200 inline-flex items-center gap-1.5">
                <Globe className="w-3 h-3" />
                {activeSchoolTenant
                  ? `Portal Resmi: /sekolah/${activeSchoolTenant.slug}`
                  : 'Platform Multi-Sekolah Terintegrasi'}
              </span>
              <h2 className="text-2xl font-bold text-white tracking-tight leading-snug">
                {activeSchoolTenant
                  ? (activeSchoolTenant.portalTagline || `Portal Ujian Resmi ${activeSchoolTenant.name}`)
                  : 'Portal Ujian Terproteksi Kamera & AI'}
              </h2>
              <p className="text-xs text-[#95A8B5] leading-relaxed">
                {activeSchoolTenant
                  ? `Dikelola oleh Admin Sekolah (${activeSchoolTenant.adminName}). Alamat: ${activeSchoolTenant.address}.`
                  : 'Dilengkapi pemantauan kamera real-time, penguncian layar otomatis saat tes berlangsung, dan penyusunan bank soal otomatis berbasis Gemini AI.'}
              </p>
            </div>

            {/* Feature Pills */}
            <div className="space-y-2.5 pt-2">
              <div className="flex items-center gap-2.5 text-xs text-slate-200">
                <div className="w-5 h-5 rounded-md bg-teal-400/20 text-teal-300 flex items-center justify-center shrink-0 text-[10px]">
                  ✓
                </div>
                <span>Sensor Pengawas Wajah Kamera Real-Time</span>
              </div>
              <div className="flex items-center gap-2.5 text-xs text-slate-200">
                <div className="w-5 h-5 rounded-md bg-teal-400/20 text-teal-300 flex items-center justify-center shrink-0 text-[10px]">
                  ✓
                </div>
                <span>Kunci Layar Penuh & Anti-Pindah Tab Browser</span>
              </div>
              <div className="flex items-center gap-2.5 text-xs text-slate-200">
                <div className="w-5 h-5 rounded-md bg-teal-400/20 text-teal-300 flex items-center justify-center shrink-0 text-[10px]">
                  ✓
                </div>
                <span>
                  {activeSchoolTenant
                    ? 'Isolasi Data Ketat Khusus Guru & Siswa Sekolah Ini'
                    : 'URL Masuk Eksklusif untuk Setiap Sekolah Terdaftar'}
                </span>
              </div>
            </div>
          </div>

          <div className="relative z-10 pt-6 border-t border-white/10 mt-6 space-y-2">
            {activeSchoolTenant && onSelectSchoolPortal ? (
              <button
                type="button"
                onClick={() => onSelectSchoolPortal(null)}
                className="text-[11px] text-teal-300 hover:text-white flex items-center gap-1.5 cursor-pointer font-semibold transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Kembali ke Portal Utama Platform</span>
              </button>
            ) : (
              <div className="text-[11px] text-[#8EA5B5]">
                Platform Ujian Sekolah Standar Nasional &copy; 2026
              </div>
            )}
          </div>
        </div>

        {/* Right Side: Role Selector & Login Form */}
        <div className="md:w-7/12 p-8 sm:p-10 bg-[#F3F7F9] dark:bg-[#162731] flex flex-col justify-between">
          <div className="space-y-5">
            <div>
              <h3 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">
                {activeSchoolTenant ? `Masuk ke ${activeSchoolTenant.name}` : 'Pilih Portal Masuk'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {activeSchoolTenant
                  ? 'Pilih peran akun Anda (Admin Sekolah, Guru, atau Siswa) yang terdaftar di sekolah ini.'
                  : 'Silakan pilih jenis akun Anda atau kunjungi URL portal sekolah Anda.'}
              </p>
            </div>

            {activeSchoolTenant && activeSchoolTenant.status !== 'active' && (
              <div className="p-3.5 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-xl text-xs text-rose-800 dark:text-rose-200 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span>
                  Portal ujian sekolah ini sedang berstatus <strong>{activeSchoolTenant.status}</strong>. Silakan hubungi pengelola platform.
                </span>
              </div>
            )}

            {/* Role Selector Tabs */}
            <div className={`grid gap-1.5 p-1 bg-slate-200/70 dark:bg-[#1C3341] rounded-2xl ${
              visibleRoleTabs.length === 3 ? 'grid-cols-3' : 'grid-cols-2 sm:grid-cols-4'
            }`}>
              {visibleRoleTabs.map((tab) => {
                const Icon = tab.icon;
                const isSelected = selectedRole === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => handleSelectRole(tab.id)}
                    className={`flex flex-col items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-white dark:bg-[#152733] text-[#1B3644] dark:text-teal-300 shadow-sm font-bold'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                    }`}
                  >
                    <Icon className={`w-4 h-4 ${isSelected ? 'text-teal-600 dark:text-teal-400' : 'text-slate-400'}`} />
                    <span className="text-[11px] text-center leading-tight">{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Portal Badge & Description */}
            <div className="p-3 bg-white dark:bg-[#1A2E3B] rounded-xl border border-slate-200/80 dark:border-slate-800 text-xs flex items-start gap-2.5">
              <span className="w-2 h-2 rounded-full bg-teal-500 mt-1.5 shrink-0"></span>
              <div>
                <span className="font-bold text-slate-800 dark:text-slate-100">
                  Login Sebagai {currentTabConfig.label}:
                </span>
                <p className="text-slate-500 dark:text-slate-400 text-[11px] mt-0.5">
                  {currentTabConfig.description}
                </p>
              </div>
            </div>

            {/* Error Notification Banner */}
            {errorMessage && (
              <div className="p-3.5 bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200 rounded-xl text-xs flex items-start gap-2 border border-rose-200 dark:border-rose-800 animate-fadeIn">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span className="leading-relaxed">{errorMessage}</span>
              </div>
            )}

            {/* Form */}
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  {selectedRole === 'student'
                    ? 'NISN / NIS Siswa'
                    : selectedRole === 'teacher'
                    ? 'NIP Guru'
                    : 'User : NIP / Email'}
                </label>
                <div className="relative flex items-center">
                  <input
                    type="text"
                    required
                    value={userInput}
                    onChange={(e) => setUserInput(e.target.value)}
                    placeholder={currentTabConfig.userPlaceholder}
                    className="w-full bg-white dark:bg-[#1E3340] border border-slate-300 dark:border-slate-700 rounded-xl px-4 py-2.5 text-xs text-slate-800 dark:text-slate-100 placeholder-slate-400 outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500/20 transition-all"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Password
                </label>
                <div className="relative flex items-center">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    placeholder="Masukkan kata sandi..."
                    className="w-full bg-white dark:bg-[#1E3340] border border-slate-300 dark:border-slate-700 rounded-xl px-4 py-2.5 text-xs text-slate-800 dark:text-slate-100 placeholder-slate-400 outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500/20 pr-10 transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* Quick Fill Demo Helper Button */}
              {currentDemoAccount && (
                <div className="flex items-center justify-between text-[11px] pt-1">
                  <button
                    type="button"
                    onClick={handleQuickFill}
                    className="text-teal-600 dark:text-teal-400 hover:underline font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <KeyRound className="w-3 h-3" />
                    <span>Isi Akun {currentDemoAccount.name.split(',')[0]}</span>
                  </button>

                  <span className="text-slate-400 text-[10px]">
                    Pass: {currentDemoAccount.password || currentTabConfig.fallbackPass}
                  </span>
                </div>
              )}

              <button
                type="submit"
                disabled={isLoading || (!!activeSchoolTenant && activeSchoolTenant.status !== 'active')}
                className="w-full py-3 bg-[#1B3644] hover:bg-[#254A5E] text-white rounded-xl text-xs font-bold transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {isLoading ? (
                  <>
                    <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                    <span>Memverifikasi Akses...</span>
                  </>
                ) : (
                  <>
                    <span>Masuk ke Portal {currentTabConfig.label}</span>
                    <ArrowRight className="w-4 h-4 text-teal-300" />
                  </>
                )}
              </button>
            </form>
          </div>

          {/* Bottom Helper: Quick Portal School URL Switcher on Root URL, or Developer Credential Hint */}
          {!activeSchoolTenant && tenants.length > 0 && onSelectSchoolPortal && (
            <div className="mt-6 pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2">
              <p className="text-[11px] font-bold text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5 text-teal-600" />
                <span>Kunjungi URL Portal Khusus Sekolah:</span>
              </p>
              <div className="flex flex-wrap gap-1.5">
                {tenants.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => onSelectSchoolPortal(t.slug)}
                    className="px-2.5 py-1.5 bg-white dark:bg-[#1A2E3B] hover:bg-teal-50 dark:hover:bg-teal-950/30 border border-slate-200 dark:border-slate-700 rounded-lg text-[10px] font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    {t.logoUrl ? (
                      <img src={t.logoUrl} alt="" className="w-4 h-4 rounded object-cover" />
                    ) : (
                      <span className="w-1.5 h-1.5 rounded-full bg-teal-500"></span>
                    )}
                    <span>{t.name}</span>
                    <span className="font-mono text-teal-600 dark:text-teal-400">/{t.slug}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {!activeSchoolTenant && selectedRole === 'developer' && (
            <div className="mt-4 p-3 bg-teal-50/80 dark:bg-teal-950/30 rounded-xl border border-teal-200 dark:border-teal-800/40 text-[11px] text-teal-800 dark:text-teal-300">
              <span className="font-bold">Kredensial Developer Aktif:</span>
              <div className="font-mono text-[10px] text-slate-600 dark:text-slate-300 mt-0.5">
                User: Ian.bandanesse24@gmail.com | Password: Abiyan2025
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
