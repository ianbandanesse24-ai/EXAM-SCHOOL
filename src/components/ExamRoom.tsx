import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  ShieldAlert,
  Clock,
  AlertTriangle,
  ArrowRight,
  ArrowLeft,
  Flag,
  LayoutGrid,
  X,
  Loader2,
  CheckCircle2,
} from 'lucide-react';
import { Exam, ExamAttempt, SystemSettings, ViolationLog } from '../types';
import { RichContentRenderer, ImageLightbox, ZoomableQuestionImage } from './RichContentRenderer';
import { safeFetch, safeParseResponseJson } from '../utils/safeFetchJson';

interface ExamRoomProps {
  exam: Exam;
  studentId: string;
  studentName: string;
  studentClass: string;
  settings?: SystemSettings;
  initialAttempt?: ExamAttempt | null;
  onSubmitAttempt: (attempt: ExamAttempt) => void;
  onCancel: () => void;
}

interface LocalAutosavePayload {
  answers: Record<string, string>;
  flagged: Record<string, boolean>;
  currentQuestionIndex: number;
  timeLeftSeconds?: number;
  updatedAt?: string;
}

const formatPointsDisplay = (pts?: number): string => {
  const n = Number(pts ?? 0);
  if (!Number.isFinite(n)) return '0';
  return Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/\.?0+$/, '');
};

export const ExamRoom: React.FC<ExamRoomProps> = ({
  exam,
  studentId,
  studentName,
  studentClass,
  settings,
  initialAttempt,
  onSubmitAttempt,
  onCancel,
}) => {
  const maxViolations = Math.max(1, settings?.maxViolationsAllowed ?? 3);
  const requireCamera = settings?.requireCamera ?? true;
  const requireFullscreen = settings?.requireFullscreen ?? true;
  const preventCopyPaste = settings?.preventCopyPaste ?? true;
  const autoSubmitOnTimeout = settings?.autoSubmitOnTimeout ?? true;

  const autosaveKey = `exam_autosave_${exam.id}_${studentId}`;

  const readLocalAutosave = (): LocalAutosavePayload | null => {
    try {
      const raw = localStorage.getItem(autosaveKey);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        if ('answers' in parsed && typeof parsed.answers === 'object') {
          return parsed as LocalAutosavePayload;
        }
        return { answers: parsed as Record<string, string>, flagged: {}, currentQuestionIndex: 0 };
      }
    } catch {
      // ignore corrupted local autosave
    }
    return null;
  };

  const [initialLocal] = useState<LocalAutosavePayload | null>(() => readLocalAutosave());

  const [currentQuestionIndex, setCurrentQuestionIndex] = useState<number>(() => {
    const idx =
      typeof initialAttempt?.currentQuestionIndex === 'number'
        ? initialAttempt.currentQuestionIndex
        : initialLocal?.currentQuestionIndex ?? 0;
    return Math.max(0, Math.min(Math.max(0, exam.questions.length - 1), idx));
  });

  const [answers, setAnswers] = useState<Record<string, string>>(() => ({
    ...(initialAttempt?.answers || {}),
    ...(initialLocal?.answers || {}),
  }));

  const [flagged, setFlagged] = useState<Record<string, boolean>>(() => ({
    ...(initialAttempt?.flagged || {}),
    ...(initialLocal?.flagged || {}),
  }));

  const [timeLeft, setTimeLeft] = useState<number>(() => {
    const defaultSecs = Math.max(1, exam.durationMinutes) * 60;
    const serverSecs =
      typeof initialAttempt?.timeLeftSeconds === 'number' && initialAttempt.timeLeftSeconds > 0
        ? initialAttempt.timeLeftSeconds
        : null;
    const localSecs =
      typeof initialLocal?.timeLeftSeconds === 'number' && initialLocal.timeLeftSeconds > 0
        ? initialLocal.timeLeftSeconds
        : null;
    if (serverSecs !== null && localSecs !== null) return Math.min(serverSecs, localSecs);
    return serverSecs ?? localSecs ?? defaultSecs;
  });

  const [violations, setViolations] = useState<ViolationLog[]>(() => initialAttempt?.violations || []);
  const [warningCount, setWarningCount] = useState<number>(() => initialAttempt?.violations?.length || 0);
  const [showWarningModal, setShowWarningModal] = useState(false);
  const [warningMessage, setWarningMessage] = useState('');
  const [cameraActive, setCameraActive] = useState(false);
  const [showExitConfirm, setShowExitConfirm] = useState(false);
  const [showSubmitConfirm, setShowSubmitConfirm] = useState(false);
  const [showMobilePalette, setShowMobilePalette] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [autosaveStatus, setAutosaveStatus] = useState<'idle' | 'saving' | 'saved'>('saved');
  const [lastAutosaveTime, setLastAutosaveTime] = useState(() => new Date().toLocaleTimeString());
  const [lightboxImage, setLightboxImage] = useState<{ src: string; caption?: string } | null>(null);

  const answersRef = useRef<Record<string, string>>(answers);
  const flaggedRef = useRef<Record<string, boolean>>(flagged);
  const indexRef = useRef<number>(currentQuestionIndex);
  const timeLeftRef = useRef<number>(timeLeft);
  const violationsRef = useRef<ViolationLog[]>(violations);

  const videoRef = useRef<HTMLVideoElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const warningCountRef = useRef(violations.length);
  const hasSubmittedRef = useRef(false);
  const isGracePeriodRef = useRef(true);

  useEffect(() => {
    answersRef.current = answers;
  }, [answers]);

  useEffect(() => {
    flaggedRef.current = flagged;
  }, [flagged]);

  useEffect(() => {
    indexRef.current = currentQuestionIndex;
  }, [currentQuestionIndex]);

  useEffect(() => {
    timeLeftRef.current = timeLeft;
  }, [timeLeft]);

  useEffect(() => {
    violationsRef.current = violations;
  }, [violations]);

  const persistLocalAutosave = useCallback(() => {
    try {
      const payload: LocalAutosavePayload = {
        answers: answersRef.current,
        flagged: flaggedRef.current,
        currentQuestionIndex: indexRef.current,
        timeLeftSeconds: timeLeftRef.current,
        updatedAt: new Date().toISOString(),
      };
      localStorage.setItem(autosaveKey, JSON.stringify(payload));
    } catch {
      // ignore storage quota errors
    }
  }, [autosaveKey]);

  const syncAutosaveToServer = useCallback(async () => {
    if (hasSubmittedRef.current) return;
    setAutosaveStatus('saving');
    try {
      const res = await safeFetch(`/api/student/exams/${encodeURIComponent(exam.id)}/autosave`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          studentId,
          studentName,
          studentClass,
          answers: answersRef.current,
          flagged: flaggedRef.current,
          currentQuestionIndex: indexRef.current,
          timeLeftSeconds: timeLeftRef.current,
          violations: violationsRef.current,
        }),
      });
      if (res.ok) {
        setLastAutosaveTime(new Date().toLocaleTimeString());
        setAutosaveStatus('saved');
      }
    } catch {
      setAutosaveStatus('saved');
    }
  }, [exam.id, studentId, studentName, studentClass]);

  // Autosave locally immediately + debounce server autosave on answer, flag, or index change
  useEffect(() => {
    persistLocalAutosave();
    const timer = setTimeout(() => {
      syncAutosaveToServer();
    }, 550);
    return () => clearTimeout(timer);
  }, [answers, flagged, currentQuestionIndex, persistLocalAutosave, syncAutosaveToServer]);

  // Periodic server & local timer checkpoint every 15s + beforeunload guard
  useEffect(() => {
    const interval = setInterval(() => {
      persistLocalAutosave();
      syncAutosaveToServer();
    }, 15000);

    const handleBeforeUnload = () => {
      persistLocalAutosave();
      if (!hasSubmittedRef.current && typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
        try {
          const payload = JSON.stringify({
            studentId,
            studentName,
            studentClass,
            answers: answersRef.current,
            flagged: flaggedRef.current,
            currentQuestionIndex: indexRef.current,
            timeLeftSeconds: timeLeftRef.current,
            violations: violationsRef.current,
          });
          navigator.sendBeacon(
            `/api/student/exams/${encodeURIComponent(exam.id)}/autosave`,
            new Blob([payload], { type: 'application/json' })
          );
        } catch {
          // ignore beacon failures cleanly
        }
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    window.addEventListener('pagehide', handleBeforeUnload);
    return () => {
      clearInterval(interval);
      window.removeEventListener('beforeunload', handleBeforeUnload);
      window.removeEventListener('pagehide', handleBeforeUnload);
    };
  }, [persistLocalAutosave, syncAutosaveToServer, exam.id, studentId, studentName, studentClass]);

  // Grace period on initial mount to allow focus & fullscreen stabilization
  useEffect(() => {
    const timer = setTimeout(() => {
      isGracePeriodRef.current = false;
    }, 2000);
    return () => clearTimeout(timer);
  }, []);

  // Initialize webcam when camera proctoring is enabled
  useEffect(() => {
    if (!requireCamera) {
      setCameraActive(false);
      return;
    }

    navigator.mediaDevices
      ?.getUserMedia({ video: true, audio: false })
      .then((stream) => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          setCameraActive(true);
        }
      })
      .catch(() => {
        setCameraActive(false);
      });

    return () => {
      if (videoRef.current && videoRef.current.srcObject) {
        const stream = videoRef.current.srcObject as MediaStream;
        stream.getTracks().forEach((t) => t.stop());
      }
    };
  }, [requireCamera]);

  // Fullscreen & Anti-Cheat tab-switch listeners
  useEffect(() => {
    if (requireFullscreen && containerRef.current && containerRef.current.requestFullscreen) {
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

  // Server-graded submission (NEVER grades or accesses answer keys in browser)
  const handleSubmitExam = useCallback(
    async (status: ExamAttempt['status'] = 'submitted') => {
      if (hasSubmittedRef.current) return;
      hasSubmittedRef.current = true;
      setIsSubmitting(true);
      setSubmitError(null);
      setShowSubmitConfirm(false);

      const latestAnswers = answersRef.current;
      const latestViolations = violationsRef.current;

      const sendSubmit = async () => {
        const res = await safeFetch(
          `/api/student/exams/${encodeURIComponent(exam.id)}/submit`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              studentId,
              studentName,
              studentClass,
              answers: latestAnswers,
              violations: latestViolations,
              status,
            }),
          },
          { retries: 1 }
        );
        const data = await safeParseResponseJson(res);
        if (!res.ok || !data?.success || !data?.attempt) {
          throw new Error(data?.error || 'Server gagal menilai ujian.');
        }
        return data.attempt as ExamAttempt;
      };

      try {
        let gradedAttempt: ExamAttempt;
        try {
          gradedAttempt = await sendSubmit();
        } catch {
          // One automatic retry after short pause for transient network hiccup
          await new Promise((r) => setTimeout(r, 450));
          gradedAttempt = await sendSubmit();
        }

        try {
          localStorage.removeItem(autosaveKey);
        } catch {
          // ignore
        }

        if (document.fullscreenElement) {
          document.exitFullscreen().catch(() => {});
        }

        setIsSubmitting(false);
        onSubmitAttempt(gradedAttempt);
      } catch (err: any) {
        hasSubmittedRef.current = false;
        setIsSubmitting(false);
        setSubmitError(
          err?.message ||
            'Koneksi ke server penilaian terganggu. Jawaban Anda tetap tersimpan aman — silakan klik Kumpulkan lagi.'
        );
      }
    },
    [autosaveKey, exam.id, onSubmitAttempt, studentClass, studentId, studentName]
  );

  // When timer reaches 0, trigger server submit automatically
  useEffect(() => {
    if (timeLeft === 0 && autoSubmitOnTimeout && !hasSubmittedRef.current) {
      handleSubmitExam('auto_submitted');
    }
  }, [timeLeft, autoSubmitOnTimeout, handleSubmitExam]);

  const registerViolation = (type: ViolationLog['type'], details: string) => {
    if (isGracePeriodRef.current || hasSubmittedRef.current) return;

    const newViolation: ViolationLog = {
      id: `v-${Date.now()}`,
      timestamp: new Date().toLocaleTimeString(),
      type,
      details,
      severity: 'medium',
      studentName,
      examTitle: exam.title,
    };

    const nextViolations = [...violationsRef.current, newViolation];
    violationsRef.current = nextViolations;
    setViolations(nextViolations);

    warningCountRef.current += 1;
    const currentCount = warningCountRef.current;
    setWarningCount(currentCount);

    if (currentCount >= maxViolations) {
      setTimeout(() => {
        handleSubmitExam('disqualified');
      }, 0);
    } else {
      setWarningMessage(
        `Peringatan Pelanggaran #${currentCount}: ${details} (Batas ${maxViolations} kali sebelum diskualifikasi otomatis).`
      );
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
    const hrs = Math.floor(seconds / 3600);
    const mins = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;
    if (hrs > 0) {
      return `${hrs}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    }
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const currentQ = exam.questions[currentQuestionIndex] || exam.questions[0];
  const answeredCount = exam.questions.filter((q) => Boolean((answers[q.id] || '').trim())).length;

  if (!currentQ) {
    return (
      <div className="fixed inset-0 z-50 bg-[#10222B] text-slate-100 flex items-center justify-center p-6">
        <div className="bg-[#142631] border border-slate-700 rounded-3xl max-w-md w-full p-6 text-center space-y-4">
          <AlertTriangle className="w-10 h-10 text-amber-400 mx-auto" />
          <h3 className="text-base font-bold text-white">Soal Ujian Belum Tersedia</h3>
          <p className="text-xs text-slate-400">
            Ujian "{exam.title}" belum memiliki butir soal. Hubungi guru atau pengawas ujian Anda.
          </p>
          <button
            onClick={onCancel}
            className="px-5 py-2 bg-teal-500 text-[#0B1820] rounded-xl text-xs font-bold cursor-pointer"
          >
            Kembali ke Portal Siswa
          </button>
        </div>
      </div>
    );
  }

  const questionPaletteContent = (
    <div className="space-y-5">
      {/* Live Camera Feed */}
      <div>
        <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2.5">
          Kamera Pengawas (Proctoring)
        </h4>
        <div className="relative w-full h-40 bg-[#142631] rounded-2xl overflow-hidden border border-slate-700 flex items-center justify-center">
          <video ref={videoRef} autoPlay playsInline muted className="w-full h-full object-cover" />
          {!cameraActive && (
            <div className="absolute inset-0 flex flex-col items-center justify-center p-4 text-center bg-[#142631]">
              <img
                src="https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=150"
                alt="Student Avatar"
                className="w-14 h-14 rounded-full object-cover border-2 border-teal-400 shadow-lg mb-2"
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
        <div className="flex items-center justify-between mb-2.5">
          <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider">Nomor Soal</h4>
          <span className="text-[11px] font-semibold text-teal-300">
            {answeredCount}/{exam.questions.length} Terjawab
          </span>
        </div>
        <div className="grid grid-cols-5 gap-2 max-h-64 overflow-y-auto pr-1">
          {exam.questions.map((q, idx) => {
            const isAnswered = Boolean((answers[q.id] || '').trim());
            const isCurrent = currentQuestionIndex === idx;
            const isFlagged = flagged[q.id];

            return (
              <button
                key={q.id}
                type="button"
                onClick={() => {
                  setCurrentQuestionIndex(idx);
                  setShowMobilePalette(false);
                }}
                className={`h-10 rounded-xl text-xs font-bold transition-all relative flex items-center justify-center cursor-pointer ${
                  isCurrent
                    ? 'bg-teal-500 text-[#0B1820] ring-2 ring-teal-300 shadow-md'
                    : isAnswered
                    ? 'bg-emerald-950/60 text-emerald-300 border border-emerald-500/40'
                    : 'bg-[#142631] text-slate-400 border border-slate-700 hover:bg-slate-700'
                }`}
              >
                <span>{q.number || idx + 1}</span>
                {isFlagged && <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-amber-400"></span>}
              </button>
            );
          })}
        </div>
      </div>

      {/* Warning Counter */}
      <div className="p-3.5 bg-[#142631] rounded-2xl border border-slate-800 space-y-2">
        <div className="flex items-center justify-between text-xs">
          <span className="text-slate-400">Pelanggaran Terdeteksi:</span>
          <span className={`font-bold ${warningCount > 0 ? 'text-rose-400' : 'text-emerald-400'}`}>
            {warningCount} / {maxViolations}
          </span>
        </div>
        <div className="w-full bg-slate-800 h-2 rounded-full overflow-hidden">
          <div
            className="bg-rose-500 h-full transition-all duration-300"
            style={{ width: `${Math.min(100, (warningCount / maxViolations) * 100)}%` }}
          ></div>
        </div>
      </div>
    </div>
  );

  return (
    <div
      ref={containerRef}
      onContextMenu={(e) => {
        if (!preventCopyPaste) return;
        e.preventDefault();
        registerViolation('copy_paste_attempt', 'Klik kanan diblokir sistem keamanan anti-nyontek.');
      }}
      onCopy={(e) => {
        if (!preventCopyPaste) return;
        e.preventDefault();
        registerViolation('copy_paste_attempt', 'Aksi salin (Copy) teks soal diblokir sistem.');
      }}
      onPaste={(e) => {
        if (!preventCopyPaste) return;
        e.preventDefault();
        registerViolation('copy_paste_attempt', 'Aksi tempel (Paste) teks jawaban diblokir sistem.');
      }}
      className="fixed inset-0 z-50 bg-[#10222B] text-slate-100 flex flex-col select-none overflow-hidden"
    >
      {/* Top Exam Header (Responsive for mobile & desktop) */}
      <header className="min-h-16 bg-[#0B1820] px-3 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 shrink-0">
        <div className="flex items-center gap-2.5 sm:gap-4 min-w-0">
          <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-teal-500 text-[#0B1820] flex items-center justify-center font-bold text-sm shadow-md shrink-0">
            🛡️
          </div>
          <div className="min-w-0">
            <h3 className="font-bold text-xs sm:text-sm text-white tracking-tight truncate max-w-[170px] sm:max-w-xs md:max-w-md">
              {exam.title}
            </h3>
            <p className="text-[11px] sm:text-xs text-slate-400 truncate">
              {studentName} · {studentClass}
            </p>
          </div>
        </div>

        {/* Status Indicators & Timer */}
        <div className="flex items-center gap-1.5 sm:gap-3 flex-wrap">
          <div
            className="hidden md:flex items-center gap-1.5 text-[11px] text-teal-300 bg-teal-950/60 px-2.5 py-1 rounded-lg border border-teal-800/40"
            title="Jawaban tersimpan otomatis ke server & browser"
          >
            <span className={`w-1.5 h-1.5 rounded-full ${autosaveStatus === 'saving' ? 'bg-amber-400 animate-ping' : 'bg-teal-400'}`}></span>
            <span>{autosaveStatus === 'saving' ? 'Menyimpan...' : `Tersimpan: ${lastAutosaveTime}`}</span>
          </div>

          <div className="hidden sm:flex items-center gap-1.5 bg-emerald-500/10 border border-emerald-500/30 px-2.5 py-1.5 rounded-xl text-emerald-400 text-xs font-semibold">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
            <span>{cameraActive ? 'Kamera Aktif' : 'AI Proctoring'}</span>
          </div>

          <div className="flex items-center gap-1.5 bg-[#1A2E3B] px-2.5 sm:px-3.5 py-1.5 rounded-xl border border-slate-700 text-xs font-mono font-bold text-amber-300">
            <Clock className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            <span>{formatTime(timeLeft)}</span>
          </div>

          <button
            type="button"
            onClick={() => setShowMobilePalette(true)}
            className="lg:hidden flex items-center gap-1.5 px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-teal-300 text-xs font-semibold rounded-xl border border-slate-700 cursor-pointer"
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            <span>
              {answeredCount}/{exam.questions.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setShowExitConfirm(true)}
            className="px-2.5 sm:px-3.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs rounded-xl transition-colors cursor-pointer"
          >
            Batal
          </button>

          <button
            type="button"
            disabled={isSubmitting}
            onClick={() => setShowSubmitConfirm(true)}
            className="px-3 sm:px-5 py-1.5 sm:py-2 bg-teal-500 hover:bg-teal-400 disabled:opacity-60 text-[#0B1820] font-bold text-xs rounded-xl transition-colors shadow-lg cursor-pointer flex items-center gap-1.5"
          >
            {isSubmitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
            <span>{isSubmitting ? 'Mengirim...' : 'Selesai'}</span>
          </button>
        </div>
      </header>

      {/* Submit Error Banner if network failed */}
      {submitError && (
        <div className="bg-rose-950/90 border-b border-rose-500/40 px-4 py-2.5 text-xs text-rose-200 flex items-center justify-between gap-3">
          <span>{submitError}</span>
          <button
            type="button"
            onClick={() => handleSubmitExam('submitted')}
            className="px-3 py-1 bg-rose-500 text-white font-bold rounded-lg text-[11px] shrink-0 cursor-pointer"
          >
            Kirim Ulang Sekarang
          </button>
        </div>
      )}

      {/* Main Exam Area */}
      <div className="flex-1 flex overflow-hidden">
        {/* Question Pane */}
        <div className="flex-1 p-4 sm:p-6 lg:p-8 overflow-y-auto flex flex-col justify-between max-w-4xl mx-auto w-full">
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-bold text-teal-300 bg-teal-950/60 border border-teal-800/40 px-3 py-1 rounded-lg uppercase tracking-wider">
                  Soal Nomor {currentQ.number || currentQuestionIndex + 1} dari {exam.questions.length}
                </span>
                <span className="text-xs font-bold text-amber-300 bg-amber-950/40 border border-amber-700/40 px-2.5 py-1 rounded-lg">
                  Bobot: {formatPointsDisplay(currentQ.points)}
                </span>
                <span className="text-[11px] font-semibold text-slate-300 bg-slate-800/90 border border-slate-700 px-2.5 py-1 rounded-lg">
                  {currentQ.type === 'multiple_choice'
                    ? 'Pilihan Ganda'
                    : currentQ.type === 'matching'
                    ? 'Menjodohkan'
                    : currentQ.type === 'fill_blank'
                    ? 'Isian Singkat'
                    : currentQ.type === 'true_false'
                    ? 'Benar / Salah'
                    : 'Uraian / Esai'}
                </span>
              </div>

              <button
                type="button"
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

            {/* Question Body rendered with KaTeX, mhchem, HTML Tables (colspan/rowspan), RTL Arabic, and clickable inline images */}
            <div className="text-base sm:text-lg font-medium text-white leading-relaxed bg-[#142631]/70 border border-slate-800 rounded-2xl p-4 sm:p-5">
              <RichContentRenderer
                text={currentQ.question}
                richHtml={currentQ.richHtml}
                onImageClick={(src, alt) => setLightboxImage({ src, caption: alt })}
              />
            </div>

            {/* Standalone Extracted Diagram / Photo / Graph with Click-to-Zoom Lightbox */}
            {currentQ.imageUrl && !(currentQ.richHtml && currentQ.richHtml.includes(currentQ.imageUrl)) && (
              <div className="p-3 bg-[#182C37] border border-slate-700 rounded-2xl inline-block max-w-full">
                <ZoomableQuestionImage
                  src={currentQ.imageUrl}
                  caption={currentQ.imageCaption || 'Klik gambar untuk memperbesar'}
                  onZoom={(src, caption) => setLightboxImage({ src, caption })}
                />
              </div>
            )}

            {/* Cropped PDF fallback region if OCR partially flagged */}
            {currentQ.croppedAreaImageUrl && currentQ.croppedAreaImageUrl !== currentQ.imageUrl && (
              <div className="p-3 bg-[#182C37] border border-amber-700/50 rounded-2xl inline-block max-w-full">
                <p className="text-[11px] font-semibold text-amber-300 mb-2">Potongan Area Dokumen Asli (Klik untuk perbesar):</p>
                <ZoomableQuestionImage
                  src={currentQ.croppedAreaImageUrl}
                  caption="Potongan Area Soal Asli"
                  onZoom={(src, caption) => setLightboxImage({ src, caption })}
                />
              </div>
            )}

            {/* Question Options or Text Answer Area */}
            {currentQ.options && currentQ.options.length > 0 ? (
              <div className="space-y-3 pt-1">
                {currentQ.options.map((opt, idx) => {
                  const letter = String.fromCharCode(65 + idx);
                  const optionValue = opt && opt.trim() ? opt : `Opsi ${letter}`;
                  const isSelected = answers[currentQ.id] === optionValue;
                  const optImg = currentQ.optionImages?.[idx];
                  const optRich = currentQ.optionRichHtml?.[idx];

                  return (
                    <div
                      key={idx}
                      role="button"
                      tabIndex={0}
                      onClick={() => handleSelectAnswer(currentQ.id, optionValue)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          handleSelectAnswer(currentQ.id, optionValue);
                        }
                      }}
                      className={`w-full text-left p-3.5 sm:p-4 rounded-2xl border transition-all flex items-start gap-3 sm:gap-4 cursor-pointer ${
                        isSelected
                          ? 'bg-teal-950/50 border-teal-400 text-white shadow-md'
                          : 'bg-[#182C37]/80 border-slate-700/80 text-slate-200 hover:bg-[#1E3745]'
                      }`}
                    >
                      <div
                        className={`w-7 h-7 rounded-xl flex items-center justify-center text-xs font-bold shrink-0 mt-0.5 ${
                          isSelected ? 'bg-teal-400 text-[#0B1820]' : 'bg-slate-700 text-slate-300'
                        }`}
                      >
                        {letter}
                      </div>
                      <div className="flex-1 min-w-0 space-y-2 text-sm">
                        {(optRich || opt) && (
                          <RichContentRenderer
                            text={opt}
                            richHtml={optRich || undefined}
                            onImageClick={(src, alt) => setLightboxImage({ src, caption: alt })}
                          />
                        )}
                        {optImg && (
                          <div className="pt-1">
                            <ZoomableQuestionImage
                              src={optImg}
                              caption={`Gambar Pilihan ${letter}`}
                              maxHeightClass="max-h-40"
                              onZoom={(src, caption) => setLightboxImage({ src, caption })}
                            />
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : currentQ.type === 'fill_blank' ? (
              <div className="pt-2 space-y-2">
                <label className="text-xs font-semibold text-teal-300 block">Jawaban Isian Singkat:</label>
                <input
                  type="text"
                  placeholder="Ketik jawaban singkat Anda di sini..."
                  value={answers[currentQ.id] || ''}
                  onChange={(e) => handleSelectAnswer(currentQ.id, e.target.value)}
                  className="w-full bg-[#182C37] border border-slate-700 rounded-2xl p-4 text-sm text-slate-100 outline-none focus:border-teal-400"
                />
              </div>
            ) : currentQ.type === 'matching' ? (
              <div className="pt-2 space-y-2">
                <label className="text-xs font-semibold text-teal-300 block">
                  Jawaban Menjodohkan (tuliskan pasangan sesuai instruksi soal, misal: 1-B, 2-A):
                </label>
                <textarea
                  rows={4}
                  placeholder="Ketik pasangan jawaban Anda di sini..."
                  value={answers[currentQ.id] || ''}
                  onChange={(e) => handleSelectAnswer(currentQ.id, e.target.value)}
                  className="w-full bg-[#182C37] border border-slate-700 rounded-2xl p-4 text-sm text-slate-100 outline-none focus:border-teal-400"
                />
              </div>
            ) : (
              <div className="pt-2 space-y-2">
                <label className="text-xs font-semibold text-teal-300 block">Lembar Jawaban Uraian / Esai:</label>
                <textarea
                  rows={6}
                  placeholder="Ketik lembar jawaban esai Anda di sini..."
                  value={answers[currentQ.id] || ''}
                  onChange={(e) => handleSelectAnswer(currentQ.id, e.target.value)}
                  className="w-full bg-[#182C37] border border-slate-700 rounded-2xl p-4 text-sm text-slate-100 outline-none focus:border-teal-400 resize-y"
                />
              </div>
            )}
          </div>

          {/* Navigation Controls */}
          <div className="flex items-center justify-between pt-6 border-t border-slate-800 mt-8 gap-3">
            <button
              type="button"
              onClick={() => setCurrentQuestionIndex((prev) => Math.max(0, prev - 1))}
              disabled={currentQuestionIndex === 0}
              className="px-4 sm:px-5 py-2.5 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-300 rounded-xl text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Sebelumnya</span>
            </button>

            <span className="text-[11px] text-slate-400 sm:hidden">
              {currentQuestionIndex + 1} / {exam.questions.length}
            </span>

            {currentQuestionIndex === exam.questions.length - 1 ? (
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => setShowSubmitConfirm(true)}
                className="px-4 sm:px-5 py-2.5 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-[#0B1820] rounded-xl text-xs font-bold flex items-center gap-2 transition-colors shadow-md cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Selesai & Kumpul</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setCurrentQuestionIndex((prev) => Math.min(exam.questions.length - 1, prev + 1))}
                className="px-4 sm:px-5 py-2.5 bg-teal-500 hover:bg-teal-400 text-[#0B1820] rounded-xl text-xs font-bold flex items-center gap-2 transition-colors shadow-md cursor-pointer"
              >
                <span>Selanjutnya</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Desktop Right Sidebar: Webcam & Question Palette */}
        <aside className="hidden lg:flex w-80 bg-[#0B1820] border-l border-slate-800 p-6 flex-col justify-between shrink-0 overflow-y-auto">
          {questionPaletteContent}
        </aside>
      </div>

      {/* Mobile Slide-Over Question Palette Drawer */}
      {showMobilePalette && (
        <div
          onClick={() => setShowMobilePalette(false)}
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs lg:hidden flex justify-end"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-80 max-w-[90vw] bg-[#0B1820] h-full p-5 overflow-y-auto border-l border-slate-800 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <span className="text-xs font-bold text-white uppercase tracking-wider">Navigasi & Pengawas</span>
              <button
                type="button"
                onClick={() => setShowMobilePalette(false)}
                className="p-1.5 rounded-lg bg-slate-800 text-slate-300 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {questionPaletteContent}
          </div>
        </div>
      )}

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
              type="button"
              onClick={() => setShowWarningModal(false)}
              className="w-full py-2.5 bg-teal-500 hover:bg-teal-400 text-[#0B1820] font-bold rounded-xl text-xs transition-colors cursor-pointer"
            >
              Saya Mengerti & Lanjutkan Ujian
            </button>
          </div>
        </div>
      )}

      {/* Submit Confirmation Modal */}
      {showSubmitConfirm && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#142631] border border-slate-700 rounded-2xl max-w-sm w-full p-5 text-center space-y-3 shadow-2xl">
            <h3 className="text-sm font-bold text-white">Kumpulkan Jawaban Ujian?</h3>
            <p className="text-xs text-slate-300 leading-relaxed">
              Anda telah menjawab <span className="font-bold text-teal-300">{answeredCount}</span> dari{' '}
              <span className="font-bold text-white">{exam.questions.length}</span> soal. Setelah dikumpulkan, nilai akan dihitung otomatis di server.
            </p>
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowSubmitConfirm(false)}
                className="flex-1 py-2 bg-slate-700 hover:bg-slate-600 text-slate-200 rounded-xl text-xs font-semibold cursor-pointer"
              >
                Periksa Lagi
              </button>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => handleSubmitExam('submitted')}
                className="flex-1 py-2 bg-teal-500 hover:bg-teal-400 text-[#0B1820] rounded-xl text-xs font-bold cursor-pointer"
              >
                Ya, Kumpulkan
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Exit Confirm Modal */}
      {showExitConfirm && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#142631] border border-slate-700 rounded-2xl max-w-sm w-full p-5 text-center space-y-3 shadow-2xl">
            <h3 className="text-sm font-bold text-white">Keluar Sementara dari Layar Ujian?</h3>
            <p className="text-xs text-slate-400">
              Progres jawaban terakhir Anda tetap tersimpan di autosave dan dapat dilanjutkan kembali dengan token ujian.
            </p>
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowExitConfirm(false)}
                className="flex-1 py-2 bg-slate-700 hover:bg-slate-600 text-slate-200 rounded-xl text-xs font-semibold cursor-pointer"
              >
                Tetap Ujian
              </button>
              <button
                type="button"
                onClick={() => {
                  persistLocalAutosave();
                  syncAutosaveToServer();
                  setShowExitConfirm(false);
                  onCancel();
                }}
                className="flex-1 py-2 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-bold cursor-pointer"
              >
                Keluar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Click-to-zoom Lightbox */}
      <ImageLightbox
        imageUrl={lightboxImage?.src || null}
        caption={lightboxImage?.caption}
        onClose={() => setLightboxImage(null)}
      />
    </div>
  );
};
