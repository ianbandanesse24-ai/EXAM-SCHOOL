import React, { useState } from 'react';
import { Play, KeyRound, Clock, ShieldCheck, CheckCircle2, AlertTriangle, BookOpen, Lock } from 'lucide-react';
import { Exam, User, ExamAttempt } from '../../types';

interface StudentPortalViewProps {
  currentUser: User;
  exams: Exam[];
  onStartExam: (exam: Exam, tokenEntered: string) => void;
  attempts: ExamAttempt[];
  onViewResult: (attempt: ExamAttempt) => void;
}

export const StudentPortalView: React.FC<StudentPortalViewProps> = ({
  currentUser,
  exams,
  onStartExam,
  attempts,
  onViewResult,
}) => {
  const [selectedExam, setSelectedExam] = useState<Exam | null>(null);
  const [enteredToken, setEnteredToken] = useState('');
  const [tokenError, setTokenError] = useState<string | null>(null);

  const studentAttempts = attempts.filter((a) => a.studentId === currentUser.id);

  const handleOpenTokenModal = (exam: Exam) => {
    setSelectedExam(exam);
    setEnteredToken('');
    setTokenError(null);
  };

  const handleConfirmStart = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedExam) return;

    if (selectedExam.token && enteredToken.trim().toUpperCase() !== selectedExam.token.trim().toUpperCase()) {
      setTokenError(`Token ujian "${enteredToken}" salah. Silakan minta token resmi kepada pengawas ruangan.`);
      return;
    }

    onStartExam(selectedExam, enteredToken);
  };

  return (
    <div className="space-y-6 animate-fadeIn pb-12">
      {/* Student Welcome Banner */}
      <div className="bg-gradient-to-r from-[#1B3644] to-[#2B546B] text-white p-6 rounded-3xl shadow-lg flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="space-y-1">
          <span className="text-[10px] font-bold uppercase tracking-wider bg-white/20 px-2.5 py-0.5 rounded-full text-teal-200">
            Peserta Ujian Resmi
          </span>
          <h2 className="text-xl font-bold">Halo, {currentUser.name}!</h2>
          <p className="text-xs text-slate-300">
            NISN: <span className="font-mono text-teal-200">{currentUser.nisn || '0054892110'}</span> · Kelas: <span className="font-bold text-white">{currentUser.className || 'XII MIPA 1'}</span>
          </p>
        </div>

        <div className="flex items-center gap-2 bg-white/10 backdrop-blur-md px-3.5 py-2 rounded-2xl border border-white/20 text-xs">
          <ShieldCheck className="w-5 h-5 text-teal-300" />
          <div>
            <span className="font-bold block text-white text-[11px]">Sistem Anti-Nyontek Aktif</span>
            <span className="text-[10px] text-teal-200">Kamera & Kunci Layar Siap</span>
          </div>
        </div>
      </div>

      {/* Available Exams */}
      <div>
        <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-3">
          Jadwal Ujian Tersedia Hari Ini
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {exams.filter(e => e.status === 'active').map((exam) => {
            const hasFinished = studentAttempts.some(a => a.examId === exam.id);
            return (
              <div
                key={exam.id}
                className="bg-white dark:bg-[#1A2E3B] p-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs flex flex-col justify-between space-y-4"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-teal-50 dark:bg-teal-900/30 text-teal-700 dark:text-teal-300">
                      {exam.subject} · {exam.grade}
                    </span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-50 text-emerald-700">
                      ● Sesi Dibuka
                    </span>
                  </div>

                  <h4 className="font-bold text-sm text-slate-900 dark:text-white">{exam.title}</h4>
                  <p className="text-xs text-slate-400">Pengawas: {exam.teacherName} · Durasi: {exam.durationMinutes} Menit</p>

                  <div className="p-2.5 bg-slate-50 dark:bg-[#152733] rounded-xl text-[11px] text-slate-500 space-y-1">
                    <div className="flex items-center gap-1.5 text-teal-600 dark:text-teal-400 font-medium">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>Dilengkapi Autosave Otomatis (Aman dari padam listrik)</span>
                    </div>
                    <p className="text-[10px]">Wajib token ujian dari pengawas ruang untuk memulai pengerjaan.</p>
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                  {hasFinished ? (
                    <div className="p-2.5 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 rounded-xl text-xs font-semibold flex items-center justify-between">
                      <span>✓ Anda telah menyelesaikan ujian ini</span>
                      <button
                        onClick={() => {
                          const att = studentAttempts.find(a => a.examId === exam.id);
                          if (att) onViewResult(att);
                        }}
                        className="text-teal-600 hover:underline text-[11px] font-bold cursor-pointer"
                      >
                        Lihat Nilai
                      </button>
                    </div>
                  ) : (
                    <button
                      onClick={() => handleOpenTokenModal(exam)}
                      className="w-full py-2.5 bg-teal-600 hover:bg-teal-500 text-white rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer shadow-md"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>Masukkan Token & Mulai Ujian</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Finished Exam History */}
      <div className="pt-4">
        <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-3">
          Riwayat Nilai Ujian Anda ({studentAttempts.length})
        </h3>

        {studentAttempts.length === 0 ? (
          <p className="text-xs text-slate-400">Belum ada riwayat ujian yang telah diselesaikan.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {studentAttempts.map((att) => (
              <div key={att.id} className="p-4 bg-white dark:bg-[#1A2E3B] rounded-xl border border-slate-200/80 dark:border-slate-800 flex items-center justify-between">
                <div>
                  <span className="text-[10px] font-bold text-emerald-600">Selesai & Terkoreksi</span>
                  <h4 className="font-bold text-xs text-slate-900 dark:text-white mt-1">{att.examTitle}</h4>
                  <p className="text-[11px] text-slate-400">{att.endTime ? new Date(att.endTime).toLocaleTimeString() : 'Hari ini'}</p>
                </div>
                <div className="text-right">
                  <span className="text-xl font-bold text-teal-600 tabular-nums">{att.score}</span>
                  <span className="text-[10px] text-slate-400 block">/ {att.maxScore}</span>
                  <button
                    onClick={() => onViewResult(att)}
                    className="mt-1 text-[10px] text-teal-600 hover:underline font-semibold"
                  >
                    Buka Sertifikat
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Modal Masukkan Token Ujian */}
      {selectedExam && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#1A2E3B] rounded-2xl max-w-sm w-full p-6 shadow-2xl border border-slate-200 dark:border-slate-700 space-y-4 text-center">
            <div className="w-12 h-12 rounded-full bg-teal-50 dark:bg-teal-950/40 text-teal-600 dark:text-teal-400 flex items-center justify-center mx-auto">
              <KeyRound className="w-6 h-6" />
            </div>

            <div>
              <h3 className="font-bold text-sm text-slate-900 dark:text-white">Masukkan Token Ujian Resmi</h3>
              <p className="text-xs text-slate-400 mt-0.5">{selectedExam.title}</p>
            </div>

            {tokenError && (
              <div className="p-2.5 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 text-xs rounded-lg">
                {tokenError}
              </div>
            )}

            <form onSubmit={handleConfirmStart} className="space-y-3 text-xs">
              <div>
                <input
                  type="text"
                  required
                  placeholder="Ketik token di sini..."
                  value={enteredToken}
                  onChange={(e) => setEnteredToken(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-[#1E3340] border border-slate-300 dark:border-slate-700 rounded-xl p-3 text-center text-sm font-mono font-bold tracking-widest uppercase outline-none focus:border-teal-500"
                />
                <span className="text-[10px] text-slate-400 mt-1 block">
                  Token pengawas: <span className="font-mono font-bold text-teal-600">{selectedExam.token || 'MAT-2026-X'}</span>
                </span>
              </div>

              <div className="p-2.5 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-200 rounded-xl text-[11px] text-left">
                ⚠️ Begitu ujian dimulai, layar akan otomatis terkunci dan kamera Anda akan memantau pengerjaan secara terus menerus.
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSelectedExam(null)}
                  className="flex-1 py-2 bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl font-semibold"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2 bg-teal-600 hover:bg-teal-500 text-white rounded-xl font-bold shadow-md"
                >
                  Masuk Ujian
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
