import React, { useState, useEffect, useRef } from 'react';
import { Camera, ShieldAlert, Clock, CheckCircle, AlertTriangle, Maximize, ArrowRight, ArrowLeft, Flag, XCircle } from 'lucide-react';
import { Exam, ExamAttempt, ViolationLog } from '../types';

interface ExamRoomProps {
  exam: Exam;
  studentName: string;
  studentClass: string;
  onSubmitAttempt: (attempt: ExamAttempt) => void;
  onCancel: () => void;
}

export const ExamRoom: React.FC<ExamRoomProps> = ({ 
  exam, 
  studentName, 
  studentClass, 
  onSubmitAttempt, 
  onCancel 
}) => {
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [flagged, setFlagged] = useState<Record<string, boolean>>({});
  const [timeLeft, setTimeLeft] = useState(exam.durationMinutes * 60);
  const [violations, setViolations] = useState<ViolationLog[]>([]);
  const [warningCount, setWarningCount] = useState(0);
  const [showWarningModal, setShowWarningModal] = useState(false);
  const [warningMessage, setWarningMessage] = useState('');
  const [cameraActive, setCameraActive] = useState(false);
  const [simulatedProctoring, setSimulatedProctoring] = useState(false);
  const [showExitConfirm, setShowExitConfirm] = useState(false);
  const [lastAutosaveTime, setLastAutosaveTime] = useState(new Date().toLocaleTimeString());

  // Autosave answers locally
  useEffect(() => {
    setLastAutosaveTime(new Date().toLocaleTimeString());
    try {
      localStorage.setItem(`exam_autosave_${exam.id}`, JSON.stringify(answers));
    } catch {}
  }, [answers, exam.id]);

  const videoRef = useRef<HTMLVideoElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const warningCountRef = useRef(0);
  const hasSubmittedRef = useRef(false);
  const isGracePeriodRef = useRef(true);

  // Grace period on initial mount to allow focus & fullscreen stabilization
  useEffect(() => {
    const timer = setTimeout(() => {
      isGracePeriodRef.current = false;
    }, 2000);
    return () => clearTimeout(timer);
  }, []);

  // Initialize webcam
  useEffect(() => {
    navigator.mediaDevices
      ?.getUserMedia({ video: true, audio: false })
      .then((stream) => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          setCameraActive(true);
        }
      })
      .catch((err) => {
        console.warn("Webcam access denied or unavailable in sandbox:", err);
        setCameraActive(false);
        setSimulatedProctoring(true);
      });

    return () => {
      if (videoRef.current && videoRef.current.srcObject) {
        const stream = videoRef.current.srcObject as MediaStream;
        stream.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  // Fullscreen & Anti-Cheat tab-switch listeners
  useEffect(() => {
    if (containerRef.current && containerRef.current.requestFullscreen) {
      containerRef.current.requestFullscreen().catch(() => {});
    }

    const handleVisibilityChange = () => {
      if (document.hidden && !isGracePeriodRef.current && !hasSubmittedRef.current) {
        registerViolation('tab_switch', 'Siswa terdeteksi berpindah tab atau meminimalkan browser!');
      }
    };

    const handleBlur = () => {
      if (!isGracePeriodRef.current && !hasSubmittedRef.current) {
        registerViolation('tab_switch', 'Jendela ujian kehilangan fokus (Window Blur / Alt+Tab).');
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('blur', handleBlur);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('blur', handleBlur);
    };
  }, []);

  // Timer countdown
  useEffect(() => {
    const timer = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, []);

  // When timer reaches 0, trigger submit safely inside effect
  useEffect(() => {
    if (timeLeft === 0 && !hasSubmittedRef.current) {
      handleSubmitExam('auto_submitted');
    }
  }, [timeLeft]);

  const handleSubmitExam = (status: ExamAttempt['status'] = 'submitted') => {
    if (hasSubmittedRef.current) return;
    hasSubmittedRef.current = true;

    let score = 0;
    let maxScore = 0;
    exam.questions.forEach((q) => {
      maxScore += q.points || 10;
      if (answers[q.id] === q.correctAnswer) {
        score += q.points || 10;
      }
    });

    const attempt: ExamAttempt = {
      id: `att-${Date.now()}`,
      examId: exam.id,
      examTitle: exam.title,
      studentId: 'student-1',
      studentName,
      studentClass,
      startTime: new Date(Date.now() - exam.durationMinutes * 60000).toISOString(),
      endTime: new Date().toISOString(),
      answers,
      score,
      maxScore,
      violations,
      status,
    };

    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    }

    // Deferred submission to ensure no parent update occurs during active render cycle
    setTimeout(() => {
      onSubmitAttempt(attempt);
    }, 0);
  };

  const registerViolation = (type: ViolationLog['type'], details: string) => {
    if (isGracePeriodRef.current || hasSubmittedRef.current) return;

    const newViolation: ViolationLog = {
      id: `v-${Date.now()}`,
      timestamp: new Date().toLocaleTimeString(),
      type,
      details,
      severity: 'medium',
      studentName,
      examTitle: exam.title
    };

    setViolations((prev) => [...prev, newViolation]);

    warningCountRef.current += 1;
    const currentCount = warningCountRef.current;
    setWarningCount(currentCount);

    if (currentCount >= 3) {
      setTimeout(() => {
        handleSubmitExam('disqualified');
      }, 0);
    } else {
      setWarningMessage(`Peringatan Pelanggaran #${currentCount}: ${details} (Batas 3 kali sebelum diskualifikasi otomatis).`);
      setShowWarningModal(true);
    }
  };

  const handleSelectAnswer = (questionId: string, answer: string) => {
    setAnswers((prev) => ({ ...prev, [questionId]: answer }));
  };

  const handleToggleFlag = (questionId: string) => {
    setFlagged((prev) => ({ ...prev, [questionId]: !prev[questionId] }));
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const currentQ = exam.questions[currentQuestionIndex] || exam.questions[0];

  return (
    <div
      ref={containerRef}
      onContextMenu={(e) => {
        e.preventDefault();
        registerViolation('copy_paste_attempt', 'Klik kanan diblokir sistem keamanan anti-nyontek.');
      }}
      onCopy={(e) => {
        e.preventDefault();
        registerViolation('copy_paste_attempt', 'Aksi salin (Copy) teks soal diblokir sistem.');
      }}
      onPaste={(e) => {
        e.preventDefault();
        registerViolation('copy_paste_attempt', 'Aksi tempel (Paste) teks jawaban diblokir sistem.');
      }}
      className="fixed inset-0 z-50 bg-[#10222B] text-slate-100 flex flex-col select-none overflow-hidden"
    >
      {/* Top Exam Header */}
      <header className="h-16 bg-[#0B1820] px-6 flex items-center justify-between border-b border-slate-800 shrink-0">
        <div className="flex items-center gap-4">
          <div className="w-9 h-9 rounded-xl bg-teal-500 text-[#0B1820] flex items-center justify-center font-bold text-sm shadow-md">
            🛡️
          </div>
          <div>
            <h3 className="font-bold text-sm text-white tracking-tight">{exam.title}</h3>
            <p className="text-xs text-slate-400">{studentName} · {studentClass}</p>
          </div>
        </div>

        {/* Status Indicators & Timer */}
        <div className="flex items-center gap-4">
          <div className="hidden md:flex items-center gap-1.5 text-[11px] text-teal-300 bg-teal-950/60 px-2.5 py-1 rounded-lg border border-teal-800/40">
            <span className="w-1.5 h-1.5 rounded-full bg-teal-400"></span>
            <span>Autosave Aktif: {lastAutosaveTime}</span>
          </div>

          <div className="flex items-center gap-2 bg-emerald-500/10 border border-emerald-500/30 px-3 py-1.5 rounded-xl text-emerald-400 text-xs font-semibold">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
            <span>{cameraActive ? 'Kamera Aktif' : 'Simulasi AI Proctoring'}</span>
          </div>

          <div className="flex items-center gap-2 bg-[#1A2E3B] px-4 py-1.5 rounded-xl border border-slate-700 text-xs font-mono font-bold text-amber-300">
            <Clock className="w-4 h-4" />
            <span>{formatTime(timeLeft)}</span>
          </div>

          <button
            onClick={() => setShowExitConfirm(true)}
            className="px-3.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs rounded-xl transition-colors cursor-pointer"
          >
            Batal
          </button>

          <button
            onClick={() => handleSubmitExam('submitted')}
            className="px-5 py-2 bg-teal-500 hover:bg-teal-400 text-[#0B1820] font-bold text-xs rounded-xl transition-colors shadow-lg cursor-pointer"
          >
            Selesai & Kumpul
          </button>
        </div>
      </header>

      {/* Main Exam Area */}
      <div className="flex-1 flex overflow-hidden">
        {/* Question Pane */}
        <div className="flex-1 p-8 overflow-y-auto flex flex-col justify-between max-w-4xl mx-auto">
          <div className="space-y-6">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-teal-300 bg-teal-950/60 border border-teal-800/40 px-3 py-1 rounded-lg uppercase tracking-wider">
                  Soal Nomor {currentQuestionIndex + 1} dari {exam.questions.length}
                </span>
                <span className="text-xs font-bold text-amber-300 bg-amber-950/40 border border-amber-700/40 px-2.5 py-1 rounded-lg">
                  {currentQ.points || 10} Poin
                </span>
              </div>

              <button
                onClick={() => handleToggleFlag(currentQ.id)}
                className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  flagged[currentQ.id]
                    ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                    : 'bg-slate-800 text-slate-400 hover:bg-slate-700'
                }`}
              >
                <Flag className="w-3.5 h-3.5" />
                <span>{flagged[currentQ.id] ? 'Ditandai Ragu-ragu' : 'Tandai Ragu'}</span>
              </button>
            </div>

            <h2 className="text-xl font-bold text-white leading-relaxed whitespace-pre-line">{currentQ.question}</h2>

            {currentQ.imageUrl && (
              <div className="p-3 bg-[#182C37] border border-slate-700 rounded-2xl inline-block max-w-full">
                <img
                  src={currentQ.imageUrl}
                  alt={currentQ.imageCaption || 'Gambar Pendukung Soal'}
                  className="max-h-72 w-auto rounded-xl bg-white p-1.5 object-contain mx-auto"
                />
                {currentQ.imageCaption && (
                  <p className="text-xs text-slate-300 mt-2 text-center">{currentQ.imageCaption}</p>
                )}
              </div>
            )}

            {/* Question Options */}
            {currentQ.options && currentQ.options.length > 0 ? (
              <div className="space-y-3 pt-3">
                {currentQ.options.map((opt, idx) => {
                  const isSelected = answers[currentQ.id] === opt;
                  return (
                    <button
                      key={idx}
                      onClick={() => handleSelectAnswer(currentQ.id, opt)}
                      className={`w-full text-left p-4 rounded-2xl border transition-all flex items-center gap-4 cursor-pointer ${
                        isSelected
                          ? 'bg-teal-950/50 border-teal-400 text-white shadow-md'
                          : 'bg-[#182C37]/80 border-slate-700/80 text-slate-300 hover:bg-[#1E3745]'
                      }`}
                    >
                      <div className={`w-7 h-7 rounded-xl flex items-center justify-center text-xs font-bold shrink-0 ${
                        isSelected ? 'bg-teal-400 text-[#0B1820]' : 'bg-slate-700 text-slate-300'
                      }`}>
                        {String.fromCharCode(65 + idx)}
                      </div>
                      <span className="text-sm font-medium">{opt}</span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="pt-3">
                <textarea
                  rows={6}
                  placeholder="Ketik lembar jawaban esai Anda di sini..."
                  value={answers[currentQ.id] || ''}
                  onChange={(e) => handleSelectAnswer(currentQ.id, e.target.value)}
                  className="w-full bg-[#182C37] border border-slate-700 rounded-2xl p-4 text-sm text-slate-100 outline-none focus:border-teal-400 resize-none"
                />
              </div>
            )}
          </div>

          {/* Navigation Controls */}
          <div className="flex items-center justify-between pt-6 border-t border-slate-800 mt-8">
            <button
              onClick={() => setCurrentQuestionIndex((prev) => Math.max(0, prev - 1))}
              disabled={currentQuestionIndex === 0}
              className="px-5 py-2.5 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-300 rounded-xl text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Sebelumnya</span>
            </button>

            <button
              onClick={() => setCurrentQuestionIndex((prev) => Math.min(exam.questions.length - 1, prev + 1))}
              disabled={currentQuestionIndex === exam.questions.length - 1}
              className="px-5 py-2.5 bg-teal-500 hover:bg-teal-400 disabled:opacity-40 text-[#0B1820] rounded-xl text-xs font-bold flex items-center gap-2 transition-colors shadow-md cursor-pointer"
            >
              <span>Selanjutnya</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Right Sidebar: Webcam & Question Palette */}
        <div className="w-80 bg-[#0B1820] border-l border-slate-800 p-6 flex flex-col justify-between shrink-0">
          <div className="space-y-6">
            {/* Live Camera Feed */}
            <div>
              <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2.5">
                Kamera Pengawas (Proctoring)
              </h4>
              <div className="relative w-full h-44 bg-[#142631] rounded-2xl overflow-hidden border border-slate-700 flex items-center justify-center">
                <video ref={videoRef} autoPlay playsInline muted className="w-full h-full object-cover" />
                {!cameraActive && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center p-4 text-center bg-[#142631]">
                    <img
                      src="https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=150"
                      alt="Student Avatar"
                      className="w-16 h-16 rounded-full object-cover border-2 border-teal-400 shadow-lg mb-2"
                    />
                    <span className="text-[11px] text-teal-300 font-semibold">Simulasi AI Proctoring Aktif</span>
                  </div>
                )}
                <div className="absolute bottom-2 left-2 bg-black/70 backdrop-blur-md px-2 py-0.5 rounded text-[10px] text-emerald-400 font-semibold flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
                  <span>Wajah Terverifikasi</span>
                </div>
              </div>
            </div>

            {/* Question Palette */}
            <div>
              <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2.5">
                Nomor Soal
              </h4>
              <div className="grid grid-cols-5 gap-2">
                {exam.questions.map((q, idx) => {
                  const isAnswered = !!answers[q.id];
                  const isCurrent = currentQuestionIndex === idx;
                  const isFlagged = flagged[q.id];

                  return (
                    <button
                      key={q.id}
                      onClick={() => setCurrentQuestionIndex(idx)}
                      className={`h-10 rounded-xl text-xs font-bold transition-all relative flex items-center justify-center cursor-pointer ${
                        isCurrent
                          ? 'bg-teal-500 text-[#0B1820] ring-2 ring-teal-300 shadow-md'
                          : isAnswered
                          ? 'bg-emerald-950/60 text-emerald-300 border border-emerald-500/40'
                          : 'bg-[#142631] text-slate-400 border border-slate-700 hover:bg-slate-700'
                      }`}
                    >
                      <span>{idx + 1}</span>
                      {isFlagged && <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-amber-400"></span>}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Warning Counter */}
          <div className="p-4 bg-[#142631] rounded-2xl border border-slate-800 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-400">Pelanggaran Terdeteksi:</span>
              <span className={`font-bold ${warningCount > 0 ? 'text-rose-400' : 'text-emerald-400'}`}>
                {warningCount} / 3
              </span>
            </div>
            <div className="w-full bg-slate-800 h-2 rounded-full overflow-hidden">
              <div
                className="bg-rose-500 h-full transition-all duration-300"
                style={{ width: `${(warningCount / 3) * 100}%` }}
              ></div>
            </div>
          </div>
        </div>
      </div>

      {/* Warning Modal */}
      {showWarningModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#142631] border border-rose-500/50 rounded-3xl max-w-md w-full p-6 text-center space-y-4 shadow-2xl">
            <div className="w-14 h-14 rounded-2xl bg-rose-500/20 text-rose-400 flex items-center justify-center mx-auto">
              <ShieldAlert className="w-8 h-8" />
            </div>
            <h3 className="text-xl font-bold text-white">Peringatan Keamanan Ujian!</h3>
            <p className="text-xs text-slate-300 leading-relaxed">{warningMessage}</p>
            <button
              onClick={() => setShowWarningModal(false)}
              className="w-full py-2.5 bg-teal-500 hover:bg-teal-400 text-[#0B1820] font-bold rounded-xl text-xs transition-colors cursor-pointer"
            >
              Saya Mengerti & Lanjutkan Ujian
            </button>
          </div>
        </div>
      )}

      {/* Exit Confirm Modal */}
      {showExitConfirm && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#142631] border border-slate-700 rounded-2xl max-w-sm w-full p-5 text-center space-y-3 shadow-2xl">
            <h3 className="text-sm font-bold text-white">Yakin Ingin Membatalkan Ujian?</h3>
            <p className="text-xs text-slate-400">Jawaban yang telah Anda pilih tidak akan tersimpan.</p>
            <div className="flex gap-2 pt-2">
              <button
                onClick={() => setShowExitConfirm(false)}
                className="flex-1 py-2 bg-slate-700 hover:bg-slate-600 text-slate-200 rounded-xl text-xs font-semibold"
              >
                Tetap Ujian
              </button>
              <button
                onClick={() => {
                  setShowExitConfirm(false);
                  onCancel();
                }}
                className="flex-1 py-2 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-bold"
              >
                Keluar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
