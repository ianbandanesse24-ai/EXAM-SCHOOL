import React, { useState } from 'react';
import { Users, Plus, Search, Mail, Phone, School, Check, X, UserCheck } from 'lucide-react';
import { User } from '../types';

interface UserManagementViewProps {
  users: User[];
  onAddUser: (u: User) => void;
}

export const UserManagementView: React.FC<UserManagementViewProps> = ({ users, onAddUser }) => {
  const [search, setSearch] = useState('');
  const [selectedRole, setSelectedRole] = useState<'all' | 'student' | 'teacher'>('all');
  const [showAddModal, setShowAddModal] = useState(false);

  const [formData, setFormData] = useState({
    name: '',
    email: '',
    nip: '',
    nisn: '',
    subject: '',
    role: 'student' as User['role'],
    className: 'XII MIPA 1',
    school: 'SMA Negeri 1 Jakarta',
    phone: ''
  });

  const filteredUsers = users.filter((u) => {
    if (selectedRole !== 'all' && u.role !== selectedRole) return false;
    const q = search.toLowerCase();
    if (
      q &&
      !u.name.toLowerCase().includes(q) &&
      !(u.email || '').toLowerCase().includes(q) &&
      !(u.nip || '').toLowerCase().includes(q) &&
      !(u.nisn || '').toLowerCase().includes(q) &&
      !(u.subject || '').toLowerCase().includes(q)
    ) {
      return false;
    }
    return true;
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const newUser: User = {
      id: `usr-${Date.now()}`,
      name: formData.name.trim(),
      email: formData.role === 'school_admin' || formData.role === 'developer' ? formData.email.trim() : '',
      role: formData.role,
      nip: formData.role === 'teacher' ? formData.nip.trim() : undefined,
      nisn: formData.role === 'student' ? formData.nisn.trim() : undefined,
      subject: formData.role === 'teacher' ? formData.subject.trim() : undefined,
      className: formData.role === 'student' ? formData.className.trim() : undefined,
      school: formData.school,
      phone: formData.phone || '+62 812-0000-1111',
      password: formData.role === 'teacher' ? 'guru123' : formData.role === 'student' ? 'siswa123' : 'admin123',
      avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150',
      status: 'active'
    };
    onAddUser(newUser);
    setShowAddModal(false);
    setFormData({
      name: '',
      email: '',
      nip: '',
      nisn: '',
      subject: '',
      role: 'student',
      className: 'XII MIPA 1',
      school: 'SMA Negeri 1 Jakarta',
      phone: ''
    });
  };

  return (
    <div className="space-y-6 animate-fadeIn pb-12">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200/80 dark:border-slate-800 pb-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">
            Data Siswa & Dewan Pengawas
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Manajemen direktori peserta ujian terdaftar dan dewan pengajar pengawas sekolah.
          </p>
        </div>

        <button
          onClick={() => setShowAddModal(true)}
          className="px-4 py-2 bg-teal-600 hover:bg-teal-500 text-white rounded-xl text-xs font-bold flex items-center gap-2 shadow-xs transition-colors cursor-pointer self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Tambah Siswa / Guru</span>
        </button>
      </div>

      {/* Filter and Search */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 p-1 bg-white dark:bg-[#1A2E3B] border border-slate-200 dark:border-slate-800 rounded-xl">
          <button
            onClick={() => setSelectedRole('all')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              selectedRole === 'all'
                ? 'bg-[#1B3644] text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
            }`}
          >
            Semua ({users.length})
          </button>
          <button
            onClick={() => setSelectedRole('student')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              selectedRole === 'student'
                ? 'bg-[#1B3644] text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
            }`}
          >
            Siswa ({users.filter(u => u.role === 'student').length})
          </button>
          <button
            onClick={() => setSelectedRole('teacher')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              selectedRole === 'teacher'
                ? 'bg-[#1B3644] text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
            }`}
          >
            Guru & Pengawas ({users.filter(u => u.role === 'teacher').length})
          </button>
        </div>

        <div className="relative w-full sm:w-64">
          <input
            type="text"
            placeholder="Cari nama, NIP, NISN, atau mapel..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full bg-white dark:bg-[#1A2E3B] border border-slate-200 dark:border-slate-800 rounded-xl pl-3 pr-8 py-2 text-xs text-slate-800 dark:text-slate-100 outline-none focus:border-teal-500"
          />
          <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-2.5" />
        </div>
      </div>

      {/* Users Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredUsers.map((u) => (
          <div
            key={u.id}
            className="bg-white dark:bg-[#1A2E3B] p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs flex items-center gap-4 hover:shadow-md transition-shadow"
          >
            <div className="relative shrink-0">
              <img
                src={u.avatar}
                alt={u.name}
                className="w-12 h-12 rounded-full object-cover border border-slate-200 dark:border-slate-700"
              />
              <span className="w-3 h-3 bg-emerald-400 border-2 border-white dark:border-[#1A2E3B] rounded-full absolute bottom-0 right-0"></span>
            </div>

            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-1">
                <h4 className="font-bold text-xs text-slate-900 dark:text-white truncate">{u.name}</h4>
                <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-teal-50 dark:bg-teal-900/30 text-teal-700 dark:text-teal-300 shrink-0">
                  {u.role.replace('_', ' ')}
                </span>
              </div>

              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5 font-mono">
                {u.role === 'teacher'
                  ? `NIP: ${u.nip || '-'}${u.subject ? ` · ${u.subject}` : ''}`
                  : u.role === 'student'
                  ? `NISN/NIS: ${u.nisn || '-'}`
                  : u.email || '-'}
              </p>

              <div className="flex items-center gap-2 text-[10px] text-slate-400 mt-1.5">
                {u.role === 'teacher' && u.subject && (
                  <span className="font-semibold text-teal-600 dark:text-teal-300">{u.subject}</span>
                )}
                {u.role === 'student' && u.className && (
                  <span className="font-semibold text-slate-600 dark:text-slate-300">{u.className}</span>
                )}
                {(u.subject || u.className) && <span>·</span>}
                <span className="truncate">{u.school || 'SMA Negeri 1 Jakarta'}</span>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Add User Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#1A2E3B] rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 dark:border-slate-700 space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-700">
              <h3 className="font-bold text-sm text-slate-900 dark:text-white">Tambah Pengguna Baru</h3>
              <button onClick={() => setShowAddModal(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Nama Lengkap</label>
                <input
                  type="text"
                  required
                  placeholder="misal: Muhammad Rizky"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full bg-slate-50 dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-lg p-2 text-slate-800 dark:text-slate-100"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Peran</label>
                  <select
                    value={formData.role}
                    onChange={(e) => setFormData({ ...formData, role: e.target.value as any })}
                    className="w-full bg-slate-50 dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-lg p-2 text-slate-800 dark:text-slate-100"
                  >
                    <option value="student">Siswa</option>
                    <option value="teacher">Guru</option>
                    <option value="school_admin">Admin Sekolah</option>
                  </select>
                </div>

                {formData.role === 'student' && (
                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Kelas</label>
                    <input
                      type="text"
                      required
                      value={formData.className}
                      onChange={(e) => setFormData({ ...formData, className: e.target.value })}
                      className="w-full bg-slate-50 dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-lg p-2 text-slate-800 dark:text-slate-100"
                    />
                  </div>
                )}

                {formData.role === 'teacher' && (
                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Mata Pelajaran</label>
                    <input
                      type="text"
                      required
                      placeholder="misal: Matematika"
                      value={formData.subject}
                      onChange={(e) => setFormData({ ...formData, subject: e.target.value })}
                      className="w-full bg-slate-50 dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-lg p-2 text-slate-800 dark:text-slate-100"
                    />
                  </div>
                )}

                {formData.role === 'school_admin' && (
                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Email Admin</label>
                    <input
                      type="email"
                      required
                      placeholder="admin@sekolah.sch.id"
                      value={formData.email}
                      onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                      className="w-full bg-slate-50 dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-lg p-2 text-slate-800 dark:text-slate-100"
                    />
                  </div>
                )}
              </div>

              {formData.role === 'teacher' && (
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">NIP Guru (untuk Login)</label>
                  <input
                    type="text"
                    required
                    placeholder="misal: 198204152010012004"
                    value={formData.nip}
                    onChange={(e) => setFormData({ ...formData, nip: e.target.value })}
                    className="w-full bg-slate-50 dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-lg p-2 text-slate-800 dark:text-slate-100 font-mono"
                  />
                </div>
              )}

              {formData.role === 'student' && (
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">NISN / NIS Siswa (untuk Login)</label>
                  <input
                    type="text"
                    required
                    placeholder="misal: 0074512890"
                    value={formData.nisn}
                    onChange={(e) => setFormData({ ...formData, nisn: e.target.value })}
                    className="w-full bg-slate-50 dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-lg p-2 text-slate-800 dark:text-slate-100 font-mono"
                  />
                </div>
              )}

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Nomor WhatsApp / Kontak</label>
                <input
                  type="text"
                  placeholder="+62 812-xxxx-xxxx"
                  value={formData.phone}
                  onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                  className="w-full bg-slate-50 dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-lg p-2 text-slate-800 dark:text-slate-100"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-lg font-medium"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-teal-600 hover:bg-teal-500 text-white rounded-lg font-bold"
                >
                  Simpan Pengguna
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
