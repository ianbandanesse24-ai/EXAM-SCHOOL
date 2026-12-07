import React from 'react';
import { ShieldCheck, Users, FileText, AlertTriangle, CheckCircle, Server } from 'lucide-react';
import { Exam, ExamAttempt } from '../types';

interface AdminDashboardProps {
  exams: Exam[];
  attempts: ExamAttempt[];
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({ exams, attempts }) => {
  return (
    <div className="space-y-8 animate-fadeIn">
      {/* Welcome Banner */}
      <div className="bg-gradient-to-r from-indigo-900 to-[#3b52d4] text-white rounded-3xl p-8 shadow-xl relative overflow-hidden flex flex-col md:flex-row items-center justify-between gap-6">
        <div className="relative z-10 max-w-xl">
          <span className="bg-white/20 text-blue-100 text-xs font-semibold px-3 py-1 rounded-full uppercase tracking-wider">
            Superadmin & Developer Portal
          </span>
          <h2 className="text-3xl font-extrabold mt-3 tracking-tight">Sistem Ujian Nasional & Sekolah Terpadu</h2>
          <p className="text-blue-100 mt-2 text-sm leading-relaxed">
            Pemantauan keamanan ujian real-time, audit kecurangan otomatis, dan pengelolaan bank soal terpusat berbasis kecerdasan buatan.
          </p>
        </div>
        <div className="bg-white/10 backdrop-blur-md rounded-2xl p-6 border border-white/20 text-center shrink-0">
          <Server className="w-10 h-10 text-emerald-300 mx-auto mb-2" />
          <p className="text-xs text-blue-200">Status Server AI & Proctoring</p>
          <p className="text-lg font-bold text-emerald-300 mt-0.5">99.98% Optimal</p>
        </div>
      </div>

      {/* KPI Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-slate-400 uppercase">Total Sekolah</p>
            <h3 className="text-2xl font-bold text-slate-900 mt-1">48</h3>
            <span className="text-xs text-emerald-600 font-semibold mt-1 inline-block">+3 sekolah baru minggu ini</span>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold text-xl">
            🏫
          </div>
        </div>

        <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-slate-400 uppercase">Siswa Aktif Ujian</p>
            <h3 className="text-2xl font-bold text-slate-900 mt-1">1,420</h3>
            <span className="text-xs text-indigo-600 font-semibold mt-1 inline-block">Sedang berlangsung</span>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold text-xl">
            👥
          </div>
        </div>

        <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-slate-400 uppercase">Pelanggaran Terdeteksi</p>
            <h3 className="text-2xl font-bold text-rose-600 mt-1">12</h3>
            <span className="text-xs text-rose-500 font-semibold mt-1 inline-block">Tab switch / camera blur</span>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center font-bold text-xl">
            ⚠️
          </div>
        </div>

        <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-slate-400 uppercase">Ujian Selesai</p>
            <h3 className="text-2xl font-bold text-slate-900 mt-1">320</h3>
            <span className="text-xs text-emerald-600 font-semibold mt-1 inline-block">Tingkat kelulusan 94.2%</span>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold text-xl">
            ✅
          </div>
        </div>
      </div>

      {/* Security & Violation Logs Table */}
      <div className="bg-white rounded-2xl p-6 border border-slate-100 shadow-xs">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h3 className="text-lg font-bold text-slate-900">Log Aktivitas & Pelanggaran Anti-Nyontek</h3>
            <p className="text-xs text-slate-500">Pemantauan otomatis tindakan mencurigakan selama ujian berlangsung.</p>
          </div>
          <span className="text-xs font-semibold px-3 py-1 bg-emerald-50 text-emerald-700 rounded-lg">
            Live Proctoring Active
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-xs font-semibold text-slate-400 uppercase tracking-wider">
                <th className="pb-3">Siswa & Kelas</th>
                <th className="pb-3">Mata Ujian</th>
                <th className="pb-3">Jenis Pelanggaran</th>
                <th className="pb-3">Waktu</th>
                <th className="pb-3">Status Tindakan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50 text-slate-700">
              <tr>
                <td className="py-4 font-medium text-slate-900">
                  Grace Stanley <span className="text-xs text-slate-400 block">XII IPA 1</span>
                </td>
                <td className="py-4">Matematika Peminatan</td>
                <td className="py-4">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-50 text-amber-700 text-xs font-medium">
                    <AlertTriangle className="w-3.5 h-3.5" /> Perpindahan Tab Browser (1x)
                  </span>
                </td>
                <td className="py-4 text-xs font-mono text-slate-500">08:12:30 WIB</td>
                <td className="py-4">
                  <span className="text-xs font-semibold text-amber-600 bg-amber-50 px-2 py-1 rounded">Peringatan 1 Dikirim</span>
                </td>
              </tr>
              <tr>
                <td className="py-4 font-medium text-slate-900">
                  Ahmad Fauzan <span className="text-xs text-slate-400 block">XII IPS 2</span>
                </td>
                <td className="py-4">Ekonomi Lanjutan</td>
                <td className="py-4">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-rose-50 text-rose-700 text-xs font-medium">
                    <AlertTriangle className="w-3.5 h-3.5" /> Wajah Tidak Terdeteksi (Kamera Tertutup)
                  </span>
                </td>
                <td className="py-4 text-xs font-mono text-slate-500">08:25:10 WIB</td>
                <td className="py-4">
                  <span className="text-xs font-semibold text-rose-600 bg-rose-50 px-2 py-1 rounded">Peringatan 2 / Diskualifikasi</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
