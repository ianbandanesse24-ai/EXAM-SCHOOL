import React from 'react';
import { Calendar, Award, FileText, Play, Shield, CheckCircle, Clock } from 'lucide-react';
import { Exam, User } from '../types';

interface StudentDashboardProps {
  exams: Exam[];
  onStartExam: (exam: Exam) => void;
  currentUser: User;
}

export const StudentDashboard: React.FC<StudentDashboardProps> = ({ exams, onStartExam, currentUser }) => {
  return (
    <div className="space-y-8 animate-fadeIn">
      {/* Hero Welcome Banner (Figma UI match) */}
      <div className="bg-gradient-to-r from-indigo-900 to-[#3b52d4] text-white rounded-3xl p-8 shadow-xl relative overflow-hidden flex flex-col md:flex-row items-center justify-between gap-6">
        <div className="relative z-10 max-w-xl">
          <span className="bg-white/20 text-blue-100 text-xs font-semibold px-3 py-1 rounded-full uppercase tracking-wider">
            Portal Siswa Berprestasi
          </span>
          <h2 className="text-3xl font-extrabold mt-3 tracking-tight">Halo, {currentUser.name.split(' ')[0]}!</h2>
          <p className="text-blue-100 mt-2 text-sm leading-relaxed">
            Kamu memiliki {exams.filter(e => e.status === 'active').length} ujian aktif hari ini. Persiapkan diri dan pastikan perangkat dan kamera siap untuk sistem pengawasan anti-nyontek.
          </p>
        </div>
        <div className="bg-white/10 backdrop-blur-md rounded-2xl p-6 border border-white/20 text-center shrink-0">
          <Shield className="w-10 h-10 text-emerald-300 mx-auto mb-2" />
          <p className="text-xs text-blue-200">Keamanan Kamera & Layar</p>
          <p className="text-lg font-bold text-emerald-300 mt-0.5">Siap Aktif</p>
        </div>
      </div>

      {/* Main Grid: Active Exams & Progress Analytics */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left 2 Columns: Available Exams */}
        <div className="lg:col-span-2 space-y-6">
          <div className="flex items-center justify-between">
            <h3 className="text-xl font-bold text-slate-900">Ujian Hari Ini & Mendatang</h3>
            <span className="text-xs text-indigo-600 font-semibold cursor-pointer">Lihat Semua</span>
          </div>

          <div className="space-y-4">
            {exams.map((exam) => (
              <div key={exam.id} className="bg-white rounded-2xl p-6 border border-slate-100 shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold px-2.5 py-1 bg-indigo-50 text-indigo-700 rounded-lg">
                      {exam.subject}
                    </span>
                    <span className="text-xs text-slate-400">· {exam.durationMinutes} Menit</span>
                    <span className="text-xs text-slate-400">· {exam.questions.length} Soal</span>
                  </div>
                  <h4 className="font-bold text-lg text-slate-900">{exam.title}</h4>
                  <p className="text-xs text-slate-500">Pengajar: {exam.teacherName}</p>
                </div>

                <div className="flex items-center gap-3 w-full md:w-auto justify-end">
                  <div className="text-right hidden md:block">
                    <span className="text-xs font-bold text-emerald-600 block">Sistem Anti-Nyontek</span>
                    <span className="text-[10px] text-slate-400">Kamera & Fullscreen Wajib</span>
                  </div>
                  <button
                    onClick={() => onStartExam(exam)}
                    className="px-6 py-3 bg-[#3b52d4] hover:bg-indigo-700 text-white font-semibold text-sm rounded-xl transition-all shadow-md flex items-center gap-2 w-full md:w-auto justify-center"
                  >
                    <Play className="w-4 h-4 fill-white" />
                    <span>Mulai Ujian</span>
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Performance Summary Cards (Figma match) */}
          <div className="bg-white rounded-3xl p-6 border border-slate-100 shadow-xs space-y-4">
            <h4 className="font-bold text-lg text-slate-900">Statistik Performa Belajar</h4>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="p-4 bg-slate-50 rounded-2xl text-center">
                <p className="text-xs text-slate-500">Matematika</p>
                <h5 className="text-xl font-bold text-indigo-600 mt-1">95.4%</h5>
                <span className="text-[10px] text-emerald-600 font-semibold mt-1 block">Sangat Baik</span>
              </div>
              <div className="p-4 bg-slate-50 rounded-2xl text-center">
                <p className="text-xs text-slate-500">Fisika</p>
                <h5 className="text-xl font-bold text-indigo-600 mt-1">92.0%</h5>
                <span className="text-[10px] text-emerald-600 font-semibold mt-1 block">Sangat Baik</span>
              </div>
              <div className="p-4 bg-slate-50 rounded-2xl text-center">
                <p className="text-xs text-slate-500">Kimia</p>
                <h5 className="text-xl font-bold text-indigo-600 mt-1">88.5%</h5>
                <span className="text-[10px] text-emerald-600 font-semibold mt-1 block">Baik</span>
              </div>
              <div className="p-4 bg-slate-50 rounded-2xl text-center">
                <p className="text-xs text-slate-500">Biologi</p>
                <h5 className="text-xl font-bold text-indigo-600 mt-1">94.0%</h5>
                <span className="text-[10px] text-emerald-600 font-semibold mt-1 block">Sangat Baik</span>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Calendar & Upcoming Events (Figma match) */}
        <div className="space-y-6">
          <div className="bg-white rounded-3xl p-6 border border-slate-100 shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <h4 className="font-bold text-sm text-slate-900">Kalender Ujian</h4>
              <span className="text-xs text-indigo-600 font-semibold">Desember 2026</span>
            </div>
            
            <div className="p-4 bg-indigo-50/60 rounded-2xl border border-indigo-100 space-y-2">
              <div className="flex items-center justify-between text-xs font-bold text-indigo-900">
                <span>Ujian Matematika</span>
                <span>08:00 WIB</span>
              </div>
              <p className="text-xs text-slate-600">Sistem pengawasan kamera otomatis diaktifkan 10 menit sebelum ujian.</p>
            </div>

            <div className="p-4 bg-slate-50 rounded-2xl space-y-2">
              <div className="flex items-center justify-between text-xs font-bold text-slate-800">
                <span>Ujian Fisika Kuantum</span>
                <span>09:00 WIB</span>
              </div>
              <p className="text-xs text-slate-500">Materi: Gelombang elektromagnetik & de Broglie.</p>
            </div>
          </div>

          <div className="bg-white rounded-3xl p-6 border border-slate-100 shadow-xs space-y-4">
            <h4 className="font-bold text-sm text-slate-900">Guru Pengampu Terhubung</h4>
            <div className="space-y-3">
              <div className="flex items-center gap-3 p-2 rounded-xl hover:bg-slate-50 transition-colors">
                <img src="https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=150" alt="Teacher" className="w-10 h-10 rounded-xl object-cover" />
                <div>
                  <h5 className="text-xs font-bold text-slate-900">Siti Rahmawati, S.Pd</h5>
                  <p className="text-[10px] text-slate-500">Matematika Peminatan</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
