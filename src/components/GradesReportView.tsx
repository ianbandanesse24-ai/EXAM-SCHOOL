import React, { useState } from 'react';
import { BarChart3, Award, Printer, Download, Eye, CheckCircle2, AlertTriangle, X } from 'lucide-react';
import { ExamAttempt } from '../types';

interface GradesReportViewProps {
  attempts: ExamAttempt[];
}

export const GradesReportView: React.FC<GradesReportViewProps> = ({ attempts }) => {
  const [selectedAttempt, setSelectedAttempt] = useState<ExamAttempt | null>(null);

  const handleExportCSV = () => {
    const headers = 'ID,Nama Siswa,Kelas,Mata Ujian,Skor,Skor Maksimal,Status,Pelanggaran,Waktu\n';
    const rows = attempts.map((a) => 
      `"${a.id}","${a.studentName}","${a.studentClass}","${a.examTitle}",${a.score},${a.maxScore},"${a.status}",${a.violations.length},"${a.endTime || a.startTime}"`
    ).join('\n');

    const blob = new Blob([headers + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `rekap_nilai_ujian_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const avgScore =
    attempts.length > 0
      ? (attempts.reduce((acc, a) => acc + (a.score || 0), 0) / attempts.length).toFixed(1)
      : '0.0';
  const cleanAttempts = attempts.filter((a) => a.violations.length === 0 && a.status !== 'disqualified').length;
  const integrityRate = attempts.length > 0 ? ((cleanAttempts / attempts.length) * 100).toFixed(1) : '100.0';

  return (
    <div className="space-y-6 animate-fadeIn pb-12">
      {/* Top Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200/80 dark:border-slate-800 pb-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">
            Nilai & Analisis Hasil Ujian
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Laporan komprehensif hasil evaluasi belajar siswa beserta audit riwayat anti-nyontek.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleExportCSV}
            disabled={attempts.length === 0}
            className="px-3.5 py-2 bg-white dark:bg-[#1A2E3B] hover:bg-slate-50 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-semibold flex items-center gap-2 shadow-xs transition-colors cursor-pointer disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5 text-teal-600" />
            <span>Export CSV</span>
          </button>

          <button
            onClick={() => window.print()}
            className="px-3.5 py-2 bg-[#1B3644] hover:bg-[#274B5E] text-white rounded-xl text-xs font-bold flex items-center gap-2 shadow-xs transition-colors cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5 text-teal-300" />
            <span>Cetak Rekap</span>
          </button>
        </div>
      </div>

      {/* Analytics Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-[#1A2E3B] p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs">
          <p className="text-[11px] font-semibold text-slate-400 uppercase">Rata-rata Skor Keseluruhan</p>
          <h3 className="text-2xl font-bold text-teal-600 dark:text-teal-400 mt-1">{avgScore} / 100</h3>
          <span className="text-[11px] text-emerald-600 font-semibold mt-1 block">
            {attempts.length > 0 ? 'Berdasarkan lembar ujian terkumpul' : 'Belum ada data ujian'}
          </span>
        </div>

        <div className="bg-white dark:bg-[#1A2E3B] p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs">
          <p className="text-[11px] font-semibold text-slate-400 uppercase">Tingkat Integritas Bebas Curang</p>
          <h3 className="text-2xl font-bold text-slate-900 dark:text-white mt-1">{integrityRate}%</h3>
          <span className="text-[11px] text-slate-400 mt-1 block">Rasio kepatuhan anti-nyontek</span>
        </div>

        <div className="bg-white dark:bg-[#1A2E3B] p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs">
          <p className="text-[11px] font-semibold text-slate-400 uppercase">Total Lembar Ujian Terkumpul</p>
          <h3 className="text-2xl font-bold text-slate-900 dark:text-white mt-1">{attempts.length} Berkas</h3>
          <span className="text-[11px] text-teal-600 font-semibold mt-1 block">100% Terkoreksi Otomatis</span>
        </div>
      </div>

      {/* Attempts Table */}
      <div className="bg-white dark:bg-[#1A2E3B] p-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-4">
        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
          Daftar Hasil Nilai Siswa
        </h3>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-100 dark:border-slate-700/80 text-slate-400 uppercase tracking-wider text-[10px]">
                <th className="pb-3">Siswa & Kelas</th>
                <th className="pb-3">Mata Ujian</th>
                <th className="pb-3">Nilai Akhir</th>
                <th className="pb-3">Status Kelulusan</th>
                <th className="pb-3">Pelanggaran</th>
                <th className="pb-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-slate-700 dark:text-slate-300">
              {attempts.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-xs text-slate-400">
                    Belum ada siswa yang mengumpulkan lembar ujian.
                  </td>
                </tr>
              ) : (
                attempts.map((att) => {
                const isPassed = (att.score || 0) >= 75;
                return (
                  <tr key={att.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-3 font-semibold text-slate-900 dark:text-white">
                      {att.studentName}
                      <span className="text-[11px] text-slate-400 block font-normal">{att.studentClass}</span>
                    </td>
                    <td className="py-3">{att.examTitle}</td>
                    <td className="py-3 font-bold text-sm text-teal-600 dark:text-teal-400 tabular-nums">
                      {att.score} <span className="text-[11px] text-slate-400 font-normal">/ {att.maxScore}</span>
                    </td>
                    <td className="py-3">
                      <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                        att.status === 'disqualified'
                          ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300'
                          : isPassed
                          ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                          : 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300'
                      }`}>
                        {att.status === 'disqualified' ? 'Didiskualifikasi' : isPassed ? 'Tuntas / Lulus' : 'Remidi'}
                      </span>
                    </td>
                    <td className="py-3">
                      {att.violations.length === 0 ? (
                        <span className="text-emerald-600 font-semibold flex items-center gap-1 text-[11px]">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Bersih (0)
                        </span>
                      ) : (
                        <span className="text-amber-600 font-semibold flex items-center gap-1 text-[11px]">
                          <AlertTriangle className="w-3.5 h-3.5" /> {att.violations.length}x Pelanggaran
                        </span>
                      )}
                    </td>
                    <td className="py-3 text-right">
                      <button
                        onClick={() => setSelectedAttempt(att)}
                        className="px-3 py-1 bg-teal-50 hover:bg-teal-100 text-teal-700 text-[11px] font-semibold rounded-lg transition-colors cursor-pointer"
                      >
                        Detail Jawaban
                      </button>
                    </td>
                  </tr>
                );
              })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Answer Sheet Modal */}
      {selectedAttempt && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#1A2E3B] rounded-2xl max-w-2xl w-full p-6 shadow-2xl border border-slate-200 dark:border-slate-700 space-y-4 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-700">
              <div>
                <h3 className="font-bold text-sm text-slate-900 dark:text-white">Lembar Jawaban Siswa</h3>
                <p className="text-xs text-slate-500">{selectedAttempt.studentName} · {selectedAttempt.examTitle}</p>
              </div>
              <button onClick={() => setSelectedAttempt(null)} className="text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 bg-slate-50 dark:bg-[#1E3340] rounded-xl flex items-center justify-between text-xs">
              <div>
                <span className="text-slate-400">Nilai Akhir:</span>
                <span className="font-bold text-base text-teal-600 ml-2">{selectedAttempt.score} / {selectedAttempt.maxScore}</span>
              </div>
              <div>
                <span className="text-slate-400">Total Pelanggaran:</span>
                <span className="font-bold text-rose-500 ml-2">{selectedAttempt.violations.length} Insiden</span>
              </div>
            </div>

            <div className="space-y-3 pt-2">
              <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200">Rincian Jawaban:</h4>
              {Object.entries(selectedAttempt.answers).map(([qId, ans], idx) => (
                <div key={qId} className="p-3.5 bg-slate-50 dark:bg-[#1E3340] rounded-xl text-xs space-y-1.5 border border-slate-100 dark:border-slate-700">
                  <div className="flex items-center justify-between font-semibold text-slate-800 dark:text-slate-200">
                    <span>Soal #{idx + 1}</span>
                    <span className="text-teal-600">Terjawab</span>
                  </div>
                  <p className="text-slate-600 dark:text-slate-300">
                    <span className="font-medium text-slate-500">Jawaban Siswa: </span>
                    {ans}
                  </p>
                </div>
              ))}
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-700">
              <button
                onClick={() => window.print()}
                className="px-4 py-2 bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-lg text-xs font-semibold flex items-center gap-1.5"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Cetak Lembar Nilai</span>
              </button>
              <button
                onClick={() => setSelectedAttempt(null)}
                className="px-4 py-2 bg-[#1B3644] text-white rounded-lg text-xs font-bold"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
