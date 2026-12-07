import React, { useState } from 'react';
import { Camera, ShieldAlert, AlertTriangle, CheckCircle, UserX, RefreshCw, Send, Lock, Eye } from 'lucide-react';
import { ViolationLog } from '../types';

interface LiveProctoringViewProps {
  violations: ViolationLog[];
  onSendWarning: (studentName: string) => void;
  onDisqualify: (studentName: string) => void;
}

export const LiveProctoringView: React.FC<LiveProctoringViewProps> = ({
  violations,
  onSendWarning,
  onDisqualify,
}) => {
  const [selectedStudent, setSelectedStudent] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  const activeStudents = [
    {
      id: 's1',
      name: 'Grace Stanley',
      class: 'XII MIPA 1',
      exam: 'Matematika Peminatan',
      status: 'aman',
      cameraStatus: 'Aktif (60 fps)',
      lastSeen: 'Baru saja',
      violations: 1,
      avatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=150'
    },
    {
      id: 's2',
      name: 'Ahmad Fauzan',
      class: 'XII MIPA 2',
      exam: 'Matematika Peminatan',
      status: 'aman',
      cameraStatus: 'Aktif (60 fps)',
      lastSeen: 'Baru saja',
      violations: 0,
      avatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150'
    },
    {
      id: 's3',
      name: 'Rendy Pratama',
      class: 'XII MIPA 1',
      exam: 'Matematika Peminatan',
      status: 'warning',
      cameraStatus: 'Tab Switch Terdeteksi',
      lastSeen: '1 mnt lalu',
      violations: 2,
      avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150'
    },
    {
      id: 's4',
      name: 'Zaskia Aurelia',
      class: 'XII MIPA 3',
      exam: 'Matematika Peminatan',
      status: 'danger',
      cameraStatus: 'Wajah Tidak Terdeteksi',
      lastSeen: '3 mnt lalu',
      violations: 3,
      avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150'
    }
  ];

  const handleAction = (type: 'warning' | 'lock' | 'disqualify', name: string) => {
    if (type === 'warning') {
      onSendWarning(name);
      setActionNotice(`Peringatan pop-up darurat telah dikirim ke layar ${name}!`);
    } else if (type === 'lock') {
      setActionNotice(`Layar perangkat ${name} telah dikunci sementara oleh pengawas.`);
    } else {
      onDisqualify(name);
      setActionNotice(`Siswa ${name} telah didiskualifikasi dan sesi ujian ditutup.`);
    }
    setTimeout(() => setActionNotice(null), 4000);
  };

  return (
    <div className="space-y-6 animate-fadeIn pb-12">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200/80 dark:border-slate-800 pb-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse"></span>
            <span>Live Proctoring & Pengawasan Kamera</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Pemantauan kecurangan real-time: Pelacakan tatapan wajah, sensor tab browser, dan penguncian layar.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <span className="text-xs font-semibold px-3 py-1 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 rounded-lg border border-emerald-200 dark:border-emerald-800">
            Sistem Anti-Nyontek Aktif
          </span>
        </div>
      </div>

      {actionNotice && (
        <div className="p-4 rounded-xl bg-teal-50 dark:bg-teal-950/40 text-teal-800 dark:text-teal-200 text-xs font-medium border border-teal-200 dark:border-teal-800 flex items-center justify-between">
          <span>{actionNotice}</span>
          <button onClick={() => setActionNotice(null)} className="text-slate-400 hover:text-slate-600">✕</button>
        </div>
      )}

      {/* KPI Proctoring Strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-[#1A2E3B] p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800">
          <p className="text-[11px] font-semibold text-slate-400 uppercase">Siswa Terpantau</p>
          <h4 className="text-xl font-bold text-slate-900 dark:text-white mt-1">4 Peserta</h4>
          <span className="text-[10px] text-emerald-600 font-semibold mt-0.5 block">Kamera 100% On</span>
        </div>

        <div className="bg-white dark:bg-[#1A2E3B] p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800">
          <p className="text-[11px] font-semibold text-slate-400 uppercase">Status Aman</p>
          <h4 className="text-xl font-bold text-emerald-600 mt-1">2 Peserta</h4>
          <span className="text-[10px] text-slate-400 mt-0.5 block">Integritas 98%</span>
        </div>

        <div className="bg-white dark:bg-[#1A2E3B] p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800">
          <p className="text-[11px] font-semibold text-slate-400 uppercase">Butuh Perhatian</p>
          <h4 className="text-xl font-bold text-amber-500 mt-1">1 Peserta</h4>
          <span className="text-[10px] text-amber-600 font-semibold mt-0.5 block">1x Tab Switch</span>
        </div>

        <div className="bg-white dark:bg-[#1A2E3B] p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800">
          <p className="text-[11px] font-semibold text-slate-400 uppercase">Kritis / Pelanggaran</p>
          <h4 className="text-xl font-bold text-rose-600 mt-1">1 Peserta</h4>
          <span className="text-[10px] text-rose-500 font-semibold mt-0.5 block">Wajah Tidak Terlihat</span>
        </div>
      </div>

      {/* Camera Live Grid */}
      <div>
        <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-3">
          Tampilan Kamera Pengawas Siswa (Live Grid)
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {activeStudents.map((st) => (
            <div
              key={st.id}
              className={`bg-white dark:bg-[#1A2E3B] rounded-2xl border overflow-hidden shadow-xs flex flex-col justify-between transition-all ${
                st.status === 'danger'
                  ? 'border-rose-400 dark:border-rose-700 ring-2 ring-rose-400/20'
                  : st.status === 'warning'
                  ? 'border-amber-400 dark:border-amber-700'
                  : 'border-slate-200/80 dark:border-slate-800'
              }`}
            >
              {/* Simulated Video Feed Container */}
              <div className="relative h-44 bg-slate-900 overflow-hidden flex items-center justify-center">
                <img
                  src={st.avatar}
                  alt={st.name}
                  className={`w-full h-full object-cover transition-opacity ${
                    st.status === 'danger' ? 'opacity-30 blur-xs' : 'opacity-90'
                  }`}
                />

                {/* Status Badge overlay */}
                <div className="absolute top-2 left-2 flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-black/60 backdrop-blur-md text-[10px] font-bold text-white">
                  <span className={`w-1.5 h-1.5 rounded-full ${
                    st.status === 'aman' ? 'bg-emerald-400 animate-pulse' : st.status === 'warning' ? 'bg-amber-400' : 'bg-rose-500 animate-ping'
                  }`}></span>
                  <span>{st.cameraStatus}</span>
                </div>

                <div className="absolute bottom-2 right-2 bg-black/60 px-2 py-0.5 rounded text-[10px] font-mono text-white">
                  Pelanggaran: {st.violations}/3
                </div>
              </div>

              {/* Student Info and Actions */}
              <div className="p-4 space-y-3">
                <div>
                  <h4 className="font-bold text-xs text-slate-900 dark:text-white">{st.name}</h4>
                  <p className="text-[11px] text-slate-400">{st.class} · {st.exam}</p>
                </div>

                <div className="grid grid-cols-2 gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <button
                    onClick={() => handleAction('warning', st.name)}
                    className="py-1.5 px-2 bg-amber-50 hover:bg-amber-100 text-amber-700 text-[10px] font-bold rounded-lg transition-colors flex items-center justify-center gap-1"
                  >
                    <Send className="w-3 h-3" /> Peringatkan
                  </button>

                  <button
                    onClick={() => handleAction('disqualify', st.name)}
                    className="py-1.5 px-2 bg-rose-50 hover:bg-rose-100 text-rose-700 text-[10px] font-bold rounded-lg transition-colors flex items-center justify-center gap-1"
                  >
                    <UserX className="w-3 h-3" /> Diskualifikasi
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Real-time Cheating Audit Log */}
      <div className="bg-white dark:bg-[#1A2E3B] p-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-teal-600" />
            <span>Audit Log Pelanggaran Anti-Nyontek Terbaru</span>
          </h3>
          <span className="text-xs text-slate-400">Total {violations.length} insiden tercatat</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-100 dark:border-slate-700/80 text-slate-400 uppercase tracking-wider text-[10px]">
                <th className="pb-3">Waktu</th>
                <th className="pb-3">Siswa</th>
                <th className="pb-3">Mata Ujian</th>
                <th className="pb-3">Jenis Pelanggaran</th>
                <th className="pb-3">Tingkat Bahaya</th>
                <th className="pb-3 text-right">Tindakan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-slate-700 dark:text-slate-300">
              {violations.map((v) => (
                <tr key={v.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="py-3 font-mono text-slate-500 dark:text-slate-400">{v.timestamp}</td>
                  <td className="py-3 font-semibold text-slate-900 dark:text-white">{v.studentName || 'Peserta'}</td>
                  <td className="py-3 text-slate-600 dark:text-slate-300">{v.examTitle || 'Ujian'}</td>
                  <td className="py-3">
                    <span className="inline-flex items-center gap-1.5 font-medium">
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
                      {v.details}
                    </span>
                  </td>
                  <td className="py-3">
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                      v.severity === 'high'
                        ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300'
                        : v.severity === 'medium'
                        ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300'
                        : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                    }`}>
                      {v.severity}
                    </span>
                  </td>
                  <td className="py-3 text-right">
                    <button
                      onClick={() => handleAction('warning', v.studentName || 'Siswa')}
                      className="text-teal-600 hover:text-teal-700 font-semibold text-[11px]"
                    >
                      Peringatkan
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
