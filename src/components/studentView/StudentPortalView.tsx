import React, { useState } from 'react';
import { Play, KeyRound, ShieldCheck, BookOpen, Loader2, RotateCcw } from 'lucide-react';
import { Exam, User, ExamAttempt } from '../../types';

interface StudentPortalViewProps {
  currentUser: User;
  exams: Exam[];
  onStartExam: (exam: Exam, tokenEntered: string) => Promise<void> | void;
  attempts: ExamAttempt[];
  onViewResult: (attempt: ExamAttempt) => void;
}

const formatScore = (val?: number): string => {
  const n = Number(val ?? 0);
  if (!Number.isFinite(n)) return '0';
  return Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/\.?0+$/, '');
};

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
  const [isStarting, setIsStarting] = useState(false);

  const studentAttempts = attempts.filter((a) => a.studentId === currentUser.id);
  const finishedAttempts = studentAttempts.filter((a) => a.status !== 'in_progress');

  const handleOpenTokenModal = (exam: Exam) => {
    setSelectedExam(exam);
    setEnteredToken('');
    setTokenError(null);
  };

  const handleConfirmStart = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedExam || isStarting) return;

    setIsStarting(true);
    setTokenError(null);
    try {
      await onStartExam(selectedExam, enteredToken.trim());
      setSelectedExam(null);
    } catch (err: any) {
      setTokenError(
        err?.message ||
          `Token ujian "${enteredToken}" salah atau sesi tidak dapat dimulai. Silakan periksa token dari pengawas.`
      );
    } finally {
      setIsStarting(false);
    }
  };

  return (
    <div className="space-y-6 animate-fadeIn pb-12">
      {/* Student Welcome Banner */}
      <div className="bg-gradient-to-r from-[#1B3644] to-[#2B546B] text-white p-5 sm:p-6 rounded-3xl shadow-lg flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <span className="text-[10px] font-bold uppercase tracking-wider bg-white/20 px-2.5 py-0.5 rounded-full text-teal-200">
            Peserta Ujian Resmi
          </span>
          <h2 className="text-xl font-bold">Halo, {currentUser.name}!</h2>
          <p className="text-xs text-slate-300">
            NISN: <span className="font-mono text-teal-200">{currentUser.nisn || '0054892110'}</span> · Kelas:{' '}
            <span className="font-bold text-white">{currentUser.className || 'XII MIPA 1'}</span>
          </p>
        </div>

        <div className="flex items-center gap-2 bg-white/10 backdrop-blur-md px-3.5 py-2 rounded-2xl border border-white/20 text-xs">
          <ShieldCheck className="w-5 h-5 text-teal-300 shrink-0" />
          <div>
            <span className="font-bold block text-white text-[11px]">Sistem Anti-Nyontek Aktif</span>
            <span className="text-[10px] text-teal-200">Kamera, Kunci Layar & Autosave Server</span>
          </div>
        </div>
      </div>

      {/* Available Exams */}
      <div>
        <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-3">
          Jadwal Ujian Tersedia Hari Ini
        </h3>

        {exams.filter((e) => e.status === 'active').length === 0 ? (
          <div className="bg-white dark:bg-[#1A2E3B] p-8 rounded-2xl border border-dashed border-slate-200 dark:border-slate-700 text-center space-y-2">
            <BookOpen className="w-8 h-8 text-teal-600 mx-auto opacity-80" />
            <h4 className="font-bold text-sm text-slate-800 dark:text-slate-100">Belum Ada Ujian Aktif Saat Ini</h4>
            <p className="text-xs text-slate-400">
              Jadwal ujian akan muncul otomatis setelah guru mengajukan dan Admin Sekolah menyetujuinya.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {exams
              .filter((e) => e.status === 'active')
              .map((exam) => {
                const finishedAttempt = finishedAttempts.find((a) => a.examId === exam.id);
                const inProgressAttempt = studentAttempts.find(
                  (a) => a.examId === exam.id && a.status === 'in_progress'
                );

                return (
                  <div
                    key={exam.id}
                    className="bg-white dark:bg-[#1A2E3B] p-5 sm:p-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs flex flex-col justify-between space-y-4"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-teal-50 dark:bg-teal-900/30 text-teal-700 dark:text-teal-300">
                          {exam.subject} · {exam.grade}
                        </span>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300">
                          ● Sesi Dibuka
                        </span>
                      </div>

                      <h4 className="font-bold text-sm text-slate-900 dark:text-white">{exam.title}</h4>
                      <p className="text-xs text-slate-400">
                        Pengawas: {exam.teacherName} · Durasi: {exam.durationMinutes} Menit · {exam.questions.length} Soal
                      </p>

                      <div className="p-2.5 bg-slate-50 dark:bg-[#152733] rounded-xl text-[11px] text-slate-500 space-y-1">
                        <div className="flex items-center gap-1.5 text-teal-600 dark:text-teal-400 font-medium">
                          <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                          <span>Autosave Server Aktif (Aman saat halaman dimuat ulang)</span>
                        </div>
                        <p className="text-[10px]">
                          Wajib token ujian dari pengawas ruang untuk memulai pengerjaan.
                        </p>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                      {finishedAttempt ? (
                        <div className="p-2.5 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 rounded-xl text-xs font-semibold flex items-center justify-between gap-2">
                          <span>✓ Anda telah menyelesaikan ujian ini</span>
                          <button
                            type="button"
                            onClick={() => onViewResult(finishedAttempt)}
                            className="text-teal-600 dark:text-teal-300 hover:underline text-[11px] font-bold cursor-pointer shrink-0"
                          >
                            Lihat Nilai
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleOpenTokenModal(exam)}
                          className={`w-full py-2.5 text-white rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer shadow-md ${
                            inProgressAttempt
                              ? 'bg-amber-600 hover:bg-amber-500'
                              : 'bg-teal-600 hover:bg-teal-500'
                          }`}
                        >
                          {inProgressAttempt ? (
                            <>
                              <RotateCcw className="w-3.5 h-3.5" />
                              <span>Lanjutkan Ujian (Progres Tersimpan)</span>
                            </>
                          ) : (
                            <>
                              <Play className="w-3.5 h-3.5 fill-current" />
                              <span>Masukkan Token & Mulai Ujian</span>
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
          </div>
        )}
      </div>

      {/* Finished Exam History */}
      <div className="pt-4">
        <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-3">
          Riwayat Nilai Ujian Anda ({finishedAttempts.length})
        </h3>

        {finishedAttempts.length === 0 ? (
          <p className="text-xs text-slate-400">Belum ada riwayat ujian yang telah diselesaikan.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {finishedAttempts.map((att) => (
              <div
                key={att.id}
                className="p-4 bg-white dark:bg-[#1A2E3B] rounded-xl border border-slate-200/80 dark:border-slate-800 flex items-center justify-between"
              >
                <div>
                  <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                    Selesai & Terkoreksi Server
                  </span>
                  <h4 className="font-bold text-xs text-slate-900 dark:text-white mt-1">{att.examTitle}</h4>
                  <p className="text-[11px] text-slate-400">
                    {att.endTime ? new Date(att.endTime).toLocaleTimeString() : 'Hari ini'}
                  </p>
                </div>
                <div className="text-right">
                  <span className="text-xl font-bold text-teal-600 dark:text-teal-400 tabular-nums">
                    {formatScore(att.score)}
                  </span>
                  <span className="text-[10px] text-slate-400 block">/ {formatScore(att.maxScore)}</span>
                  <button
                    type="button"
                    onClick={() => onViewResult(att)}
                    className="mt-1 text-[10px] text-teal-600 dark:text-teal-400 hover:underline font-semibold cursor-pointer"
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
                {selectedExam.token && (
                  <span className="text-[10px] text-slate-400 mt-1 block">
                    Token pengawas: <span className="font-mono font-bold text-teal-600">{selectedExam.token}</span>
                  </span>
                )}
              </div>

              <div className="p-2.5 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-200 rounded-xl text-[11px] text-left">
                ⚠️ Begitu ujian dimulai, layar akan otomatis terkunci, jawaban tersimpan otomatis, dan nilai dihitung aman di server.
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={isStarting}
                  onClick={() => setSelectedExam(null)}
                  className="flex-1 py-2 bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl font-semibold cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isStarting}
                  className="flex-1 py-2 bg-teal-600 hover:bg-teal-500 disabled:opacity-60 text-white rounded-xl font-bold shadow-md flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {isStarting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{isStarting ? 'Memverifikasi...' : 'Masuk Ujian'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
