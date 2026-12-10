import React, { useState } from 'react';
import { Search, Bell, Sun, Moon, User, Check, X, Shield, BookOpen, GraduationCap } from 'lucide-react';
import { User as UserType, UserRole, AppNotification } from '../types';

export interface AutoSaveStatus {
  state: 'saving' | 'saved' | 'error';
  lastSavedAt?: string;
}

interface HeaderProps {
  currentUser: UserType;
  users?: UserType[];
  onSwitchRole: (role: UserRole) => void;
  isDarkMode: boolean;
  onToggleDarkMode: () => void;
  searchQuery: string;
  onSearchChange: (query: string) => void;
  notifications: AppNotification[];
  onMarkNotificationAsRead: (id: string) => void;
  onClearAllNotifications: () => void;
  onLogout?: () => void;
  autoSaveStatus?: AutoSaveStatus;
}

export const Header: React.FC<HeaderProps> = ({
  currentUser,
  users = [],
  onSwitchRole,
  isDarkMode,
  onToggleDarkMode,
  searchQuery,
  onSearchChange,
  notifications,
  onMarkNotificationAsRead,
  onClearAllNotifications,
  onLogout,
  autoSaveStatus,
}) => {
  const [showNotifications, setShowNotifications] = useState(false);
  const [showRoleMenu, setShowRoleMenu] = useState(false);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const findRoleUser = (role: UserRole) => {
    if (role !== 'developer' && currentUser.schoolId) {
      return users.find((u) => u.role === role && u.schoolId === currentUser.schoolId) || users.find((u) => u.role === role);
    }
    return users.find((u) => u.role === role);
  };

  const roles: { role: UserRole; title: string; icon: any }[] = [
    { role: 'developer', title: 'Developer', icon: Shield },
    { role: 'school_admin', title: 'Admin Sekolah', icon: User },
    { role: 'teacher', title: 'Guru', icon: BookOpen },
    { role: 'student', title: 'Siswa', icon: GraduationCap },
  ];

  const firstName = currentUser.name.split(' ')[0] || 'User';

  return (
    <header className="h-16 px-8 flex items-center justify-between border-b border-slate-200/80 dark:border-slate-800 bg-[#F3F7F9] dark:bg-[#162731] transition-colors relative z-30">
      {/* Left: "Welcome [Name] !" */}
      <div>
        <h1 className="text-xl font-bold text-[#1B3644] dark:text-white tracking-tight">
          Welcome {firstName} !
        </h1>
      </div>

      {/* Right Controls: Auto-save status, Search bar, Dark mode toggle, Notification Bell, Role Switcher */}
      <div className="flex items-center gap-3 sm:gap-4">
        {autoSaveStatus && (
          <div
            title={
              autoSaveStatus.lastSavedAt
                ? `Seluruh perubahan tersimpan otomatis pada ${autoSaveStatus.lastSavedAt}`
                : 'Seluruh perubahan disimpan otomatis ke penyimpanan lokal & server'
            }
            className={`hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors ${
              autoSaveStatus.state === 'saving'
                ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                : autoSaveStatus.state === 'error'
                ? 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800'
                : 'bg-emerald-50/90 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
            }`}
          >
            {autoSaveStatus.state === 'saving' ? (
              <span className="w-2.5 h-2.5 border-2 border-amber-500 border-t-transparent rounded-full animate-spin" />
            ) : (
              <Check className="w-3 h-3" />
            )}
            <span>
              {autoSaveStatus.state === 'saving'
                ? 'Menyimpan...'
                : autoSaveStatus.state === 'error'
                ? 'Simpan Lokal'
                : 'Tersimpan Otomatis'}
            </span>
          </div>
        )}
        {/* Search bar matching photo: rounded pill with search icon on right */}
        <div className="relative flex items-center">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search..."
            className="w-48 sm:w-60 bg-white dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700/80 rounded-full pl-4 pr-9 py-1.5 text-xs text-slate-800 dark:text-slate-100 placeholder-slate-400 outline-none focus:border-teal-600 focus:ring-1 focus:ring-teal-500/20 shadow-xs transition-all"
          />
          <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 pointer-events-none" />
        </div>

        {/* Dark/Light mode toggle switch pill matching photo */}
        <button
          onClick={onToggleDarkMode}
          title={isDarkMode ? 'Beralih ke Mode Terang' : 'Beralih ke Mode Gelap'}
          className="flex items-center justify-between w-14 h-7 p-1 bg-white dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-full shadow-xs cursor-pointer transition-colors relative"
        >
          <div
            className={`w-5 h-5 rounded-full bg-[#1B3644] dark:bg-teal-400 flex items-center justify-center text-white dark:text-[#11242E] transition-transform duration-200 ${
              isDarkMode ? 'translate-x-7' : 'translate-x-0'
            }`}
          >
            {isDarkMode ? <Moon className="w-3 h-3 fill-current" /> : <Sun className="w-3 h-3 text-amber-300" />}
          </div>
          <span className="sr-only">Toggle Theme</span>
        </button>

        {/* Notification Bell matching photo */}
        <div className="relative">
          <button
            onClick={() => setShowNotifications(!showNotifications)}
            className="w-8 h-8 rounded-full bg-white dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white shadow-xs transition-colors relative cursor-pointer"
          >
            <Bell className="w-4 h-4" />
            {unreadCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 bg-rose-500 rounded-full ring-2 ring-white dark:ring-[#162731]"></span>
            )}
          </button>

          {/* Interactive Notifications Modal Dropdown */}
          {showNotifications && (
            <div className="absolute right-0 mt-3 w-80 bg-white dark:bg-[#1E3340] rounded-2xl shadow-xl border border-slate-200 dark:border-slate-700 p-4 z-50">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-700">
                <div className="flex items-center gap-2">
                  <h4 className="font-bold text-xs text-slate-900 dark:text-white">Pemberitahuan Sistem</h4>
                  <span className="text-[10px] font-semibold bg-teal-50 dark:bg-teal-900/40 text-teal-700 dark:text-teal-300 px-1.5 py-0.5 rounded-full">
                    {unreadCount} baru
                  </span>
                </div>
                {unreadCount > 0 && (
                  <button
                    onClick={onClearAllNotifications}
                    className="text-[11px] text-teal-600 hover:underline"
                  >
                    Tandai semua
                  </button>
                )}
              </div>

              <div className="divide-y divide-slate-100 dark:divide-slate-700/60 max-h-72 overflow-y-auto">
                {notifications.length === 0 ? (
                  <p className="text-xs text-slate-400 text-center py-6">Tidak ada notifikasi baru.</p>
                ) : (
                  notifications.map((n) => (
                    <div
                      key={n.id}
                      onClick={() => onMarkNotificationAsRead(n.id)}
                      className={`py-3 px-2 rounded-xl text-xs cursor-pointer transition-colors ${
                        n.read ? 'opacity-70 hover:bg-slate-50 dark:hover:bg-slate-700/40' : 'bg-teal-50/50 dark:bg-teal-900/20 font-medium'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-semibold text-slate-800 dark:text-slate-100">{n.title}</span>
                        <span className="text-[10px] text-slate-400 shrink-0">{n.time}</span>
                      </div>
                      <p className="text-slate-600 dark:text-slate-300 text-[11px] mt-0.5">{n.message}</p>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* Role Switcher Button */}
        <div className="relative">
          <button
            onClick={() => setShowRoleMenu(!showRoleMenu)}
            className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-white dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-teal-500 shadow-xs transition-colors cursor-pointer"
          >
            <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
            <span className="hidden md:inline capitalize">{currentUser.role.replace('_', ' ')}</span>
            <span className="text-[10px] text-slate-400">▼</span>
          </button>

          {showRoleMenu && (
            <div className="absolute right-0 mt-3 w-64 bg-white dark:bg-[#1E3340] rounded-2xl shadow-xl border border-slate-200 dark:border-slate-700 py-2 z-50">
              <div className="px-3 py-1.5 border-b border-slate-100 dark:border-slate-700 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                Ganti Peran Pengguna
              </div>
              {roles.map((r) => {
                const Icon = r.icon;
                const isSelected = currentUser.role === r.role;
                const matched = findRoleUser(r.role);
                const label = matched ? `${r.title} (${matched.name.split(',')[0]})` : `${r.title} (Belum ada akun)`;
                return (
                  <button
                    key={r.role}
                    disabled={!matched}
                    onClick={() => {
                      if (!matched) return;
                      onSwitchRole(r.role);
                      setShowRoleMenu(false);
                    }}
                    className={`w-full flex items-center justify-between px-3 py-2 text-xs transition-colors ${
                      !matched
                        ? 'text-slate-400 opacity-60 cursor-not-allowed'
                        : isSelected
                        ? 'bg-teal-50 dark:bg-teal-900/30 text-teal-700 dark:text-teal-300 font-bold cursor-pointer'
                        : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700/50 cursor-pointer'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{label}</span>
                    </div>
                    {isSelected && <Check className="w-3.5 h-3.5 text-teal-600 shrink-0" />}
                  </button>
                );
              })}
              {onLogout && (
                <div className="pt-1.5 mt-1 border-t border-slate-100 dark:border-slate-700">
                  <button
                    onClick={() => {
                      setShowRoleMenu(false);
                      onLogout();
                    }}
                    className="w-full flex items-center gap-2 px-3 py-2 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors cursor-pointer"
                  >
                    <span>🚪 Keluar ke Halaman Login</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
