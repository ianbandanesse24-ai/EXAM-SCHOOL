import React from 'react';
import { Award, CheckCircle, AlertTriangle, ShieldCheck, ArrowLeft, Printer, Download } from 'lucide-react';
import { ExamAttempt } from '../types';

interface ExamResultsProps {
  attempt: ExamAttempt;
  passingScore?: number;
  onBackToDashboard: () => void;
}

const formatScoreValue = (val?: number): string => {
  const n = Number(val ?? 0);
  if (!Number.isFinite(n)) return '0';
  return Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/\.?0+$/, '');
};

export const ExamResults: React.FC<ExamResultsProps> = ({ attempt, passingScore = 75, onBackToDashboard }) => {
  const isPassed = (attempt.score || 0) >= passingScore;

  return (
    <div className="max-w-3xl mx-auto space-y-6 animate-fadeIn py-6">
      {/* Back button */}
      <button
        onClick={onBackToDashboard}
        className="flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 transition-colors cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Kembali ke Dashboard Utama</span>
      </button>

      {/* Result Card */}
      <div className="bg-white dark:bg-[#1A2E3B] rounded-3xl p-8 border border-slate-200/80 dark:border-slate-800 shadow-xl text-center space-y-6 relative overflow-hidden">
        <div className="absolute top-0 left-0 right-0 h-2 bg-gradient-to-r from-teal-500 to-emerald-500"></div>

        <div className={`w-20 h-20 rounded-3xl mx-auto flex items-center justify-center text-3xl shadow-lg ${
          attempt.status === 'disqualified'
            ? 'bg-rose-50 dark:bg-rose-950/40 text-rose-600 ring-4 ring-rose-100 dark:ring-rose-900/40'
            : isPassed
            ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 ring-4 ring-emerald-100 dark:ring-emerald-900/40'
            : 'bg-amber-50 dark:bg-amber-950/40 text-amber-600 ring-4 ring-amber-100 dark:ring-amber-900/40'
        }`}>
          {attempt.status === 'disqualified' ? '❌' : isPassed ? '🏆' : '⚠️'}
        </div>

        <div>
          <span className={`text-[10px] font-bold px-3 py-1 rounded-full uppercase tracking-wider ${
            attempt.status === 'disqualified'
              ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300'
              : isPassed
              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
              : 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300'
          }`}>
            {attempt.status === 'disqualified' ? 'Sesi Didiskualifikasi (Pelanggaran)' : isPassed ? 'Tuntas / Lulus Ujian' : 'Perlu Remidi'}
          </span>
          <h2 className="text-2xl font-extrabold text-slate-900 dark:text-white mt-3 tracking-tight">
            {attempt.examTitle}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {attempt.studentName} · Kelas {attempt.studentClass}
          </p>
        </div>

        <div className="flex justify-center items-center gap-8 py-6 border-y border-slate-100 dark:border-slate-800">
          <div>
            <p className="text-[11px] font-semibold text-slate-400 uppercase">Nilai Akhir</p>
            <h3 className="text-4xl font-extrabold text-teal-600 dark:text-teal-400 mt-1 tabular-nums">
              {formatScoreValue(attempt.score)} <span className="text-sm font-medium text-slate-400">/ {formatScoreValue(attempt.maxScore)}</span>
            </h3>
          </div>
          <div className="h-10 w-px bg-slate-200 dark:bg-slate-700"></div>
          <div>
            <p className="text-[11px] font-semibold text-slate-400 uppercase">Audit Anti-Nyontek</p>
            <h3 className={`text-base font-bold mt-1 ${attempt.violations.length === 0 ? 'text-emerald-600' : 'text-amber-600'}`}>
              {attempt.violations.length === 0 ? 'Bersih Tanpa Pelanggaran' : `${attempt.violations.length} Pelanggaran Dicatat`}
            </h3>
          </div>
        </div>

        {/* Violations Audit List */}
        {attempt.violations.length > 0 && (
          <div className="text-left bg-slate-50 dark:bg-[#152733] rounded-2xl p-5 border border-slate-200/80 dark:border-slate-800 space-y-2.5">
            <h4 className="font-bold text-xs text-slate-900 dark:text-white flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-500" />
              <span>Log Audit Pelanggaran Keamanan Ujian:</span>
            </h4>
            <div className="space-y-2">
              {attempt.violations.map((v) => (
                <div key={v.id} className="p-3 bg-white dark:bg-[#1E3340] rounded-xl text-xs flex items-center justify-between border border-slate-200/60 dark:border-slate-700">
                  <div>
                    <span className="font-bold text-rose-600 capitalize text-[11px]">{v.type.replace('_', ' ')}</span>
                    <p className="text-slate-600 dark:text-slate-300 text-[11px] mt-0.5">{v.details}</p>
                  </div>
                  <span className="font-mono text-slate-400 text-[10px] shrink-0">{v.timestamp}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="flex flex-col sm:flex-row justify-center gap-3 pt-2">
          <button
            onClick={() => window.print()}
            className="px-5 py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-200 text-xs font-semibold rounded-xl transition-colors flex items-center justify-center gap-2 cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>Cetak Sertifikat Nilai</span>
          </button>
          <button
            onClick={onBackToDashboard}
            className="px-6 py-2.5 bg-[#1B3644] hover:bg-[#294B5E] text-white text-xs font-bold rounded-xl transition-colors shadow-md cursor-pointer"
          >
            Kembali ke Beranda
          </button>
        </div>
      </div>
    </div>
  );
};
