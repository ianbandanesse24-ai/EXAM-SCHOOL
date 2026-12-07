import React, { useState } from 'react';
import { Layers, Plus, Play, ShieldAlert, Clock, Calendar, CheckCircle2, Search, X, User } from 'lucide-react';
import { Exam, Question } from '../types';

interface ExamListViewProps {
  exams: Exam[];
  onStartExam: (exam: Exam) => void;
  onAddExam: (exam: Exam) => void;
  onNavigateTab: (tab: string) => void;
  availableQuestions: Question[];
  userRole: string;
}

export const ExamListView: React.FC<ExamListViewProps> = ({
  exams,
  onStartExam,
  onAddExam,
  onNavigateTab,
  availableQuestions,
  userRole,
}) => {
  const [filterStatus, setFilterStatus] = useState<'all' | 'active' | 'upcoming' | 'completed'>('all');
  const [search, setSearch] = useState('');
  const [showCreateModal, setShowCreateModal] = useState(false);

  // New Exam Form
  const [newTitle, setNewTitle] = useState('');
  const [newSubject, setNewSubject] = useState('Matematika Peminatan');
  const [newGrade, setNewGrade] = useState('XII');
  const [newDuration, setNewDuration] = useState(60);
  const [newAntiCheat, setNewAntiCheat] = useState<'strict' | 'standard'>('strict');
  const [newToken, setNewToken] = useState('EXAM-2026');

  const filteredExams = exams.filter((e) => {
    if (filterStatus !== 'all' && e.status !== filterStatus) return false;
    if (search && !e.title.toLowerCase().includes(search.toLowerCase()) && !e.subject.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const createdExam: Exam = {
      id: `exam-${Date.now()}`,
      title: newTitle || `Ujian ${newSubject} ${newGrade}`,
      subject: newSubject,
      grade: newGrade,
      durationMinutes: newDuration,
      startTime: new Date().toISOString(),
      endTime: new Date(Date.now() + 86400000).toISOString(),
      teacherId: 'teacher-1',
      teacherName: 'Siti Rahmawati, S.Pd',
      status: 'active',
      antiCheatLevel: newAntiCheat,
      token: newToken,
      enrolledStudentsCount: 36,
      questions: availableQuestions.length > 0 ? availableQuestions.slice(0, 5) : [
        {
          id: `q-demo-1`,
          type: 'multiple_choice',
          question: 'Berapakah hasil turunan fungsi f(x) = 3x² + 5x - 7?',
          options: ['6x + 5', '6x - 5', '3x + 5', '6x² + 5'],
          correctAnswer: '6x + 5',
          explanation: 'Turunan f\'(x) = d/dx(3x²) + d/dx(5x) = 6x + 5.',
          points: 50
        },
        {
          id: `q-demo-2`,
          type: 'true_false',
          question: 'Layar ujian akan otomatis terkunci dan kamera merekam selama ujian berlangsung.',
          options: ['Benar', 'Salah'],
          correctAnswer: 'Benar',
          explanation: 'Sistem anti-nyontek ExamGuard ID memberlakukan protokol keamanan penuh.',
          points: 50
        }
      ]
    };

    onAddExam(createdExam);
    setShowCreateModal(false);
    setNewTitle('');
  };

  return (
    <div className="space-y-6 animate-fadeIn pb-12">
      {/* Top Banner and Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200/80 dark:border-slate-800 pb-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">
            Jadwal & Ruang Ujian Sekolah
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Daftar sesi ujian terproteksi proctoring anti-nyontek kamera & kunci layar.
          </p>
        </div>

        <button
          onClick={() => setShowCreateModal(true)}
          className="px-4 py-2 bg-teal-600 hover:bg-teal-500 text-white rounded-xl text-xs font-bold flex items-center gap-2 shadow-xs transition-colors cursor-pointer self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Jadwalkan Ujian Baru</span>
        </button>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 p-1 bg-white dark:bg-[#1A2E3B] border border-slate-200 dark:border-slate-800 rounded-xl">
          {(['all', 'active', 'upcoming', 'completed'] as const).map((st) => (
            <button
              key={st}
              onClick={() => setFilterStatus(st)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize transition-colors cursor-pointer ${
                filterStatus === st
                  ? 'bg-[#1B3644] text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
              }`}
            >
              {st === 'all' ? 'Semua Status' : st === 'active' ? 'Sedang Aktif' : st === 'upcoming' ? 'Terjadwal' : 'Selesai'}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <input
            type="text"
            placeholder="Cari mata ujian..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full bg-white dark:bg-[#1A2E3B] border border-slate-200 dark:border-slate-800 rounded-xl pl-3 pr-8 py-2 text-xs text-slate-800 dark:text-slate-100 outline-none focus:border-teal-500"
          />
          <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-2.5" />
        </div>
      </div>

      {/* Exam Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {filteredExams.map((exam) => (
          <div
            key={exam.id}
            className="bg-white dark:bg-[#1A2E3B] p-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs flex flex-col justify-between space-y-4 hover:shadow-md transition-shadow relative overflow-hidden group"
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-teal-50 dark:bg-teal-900/30 text-teal-700 dark:text-teal-300">
                  {exam.subject} · Kelas {exam.grade}
                </span>

                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full capitalize ${
                  exam.status === 'active'
                    ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                    : exam.status === 'upcoming'
                    ? 'bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                }`}>
                  ● {exam.status === 'active' ? 'Aktif' : exam.status === 'upcoming' ? 'Terjadwal' : 'Selesai'}
                </span>
              </div>

              <h3 className="font-bold text-sm text-slate-900 dark:text-white leading-snug group-hover:text-teal-600 dark:group-hover:text-teal-400 transition-colors">
                {exam.title}
              </h3>

              <div className="space-y-1.5 text-xs text-slate-500 dark:text-slate-400 pt-1">
                <div className="flex items-center gap-2">
                  <Clock className="w-3.5 h-3.5 text-slate-400" />
                  <span>Durasi: {exam.durationMinutes} Menit ({exam.questions.length} Butir Soal)</span>
                </div>
                <div className="flex items-center gap-2">
                  <User className="w-3.5 h-3.5 text-slate-400" />
                  <span>Pengawas: {exam.teacherName}</span>
                </div>
                <div className="flex items-center gap-2">
                  <ShieldAlert className="w-3.5 h-3.5 text-teal-600" />
                  <span className="text-teal-700 dark:text-teal-400 font-medium">
                    Anti-Nyontek: {exam.antiCheatLevel === 'strict' ? 'Kamera & Layar Terkunci' : 'Standar'}
                  </span>
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2">
              <button
                onClick={() => onStartExam(exam)}
                className="flex-1 py-2.5 bg-[#1B3644] hover:bg-[#28495A] text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all shadow-xs cursor-pointer"
              >
                <Play className="w-3.5 h-3.5 fill-current text-teal-300" />
                <span>Masuk & Kerjakan</span>
              </button>

              <button
                onClick={() => onNavigateTab('proctoring')}
                className="px-3 py-2.5 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-semibold transition-colors"
                title="Buka Pengawasan Kamera"
              >
                Pantau
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Create Exam Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#1A2E3B] rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 dark:border-slate-700 space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-700">
              <h3 className="font-bold text-sm text-slate-900 dark:text-white">Jadwalkan Ujian Baru</h3>
              <button onClick={() => setShowCreateModal(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Judul Ujian</label>
                <input
                  type="text"
                  required
                  placeholder="misal: Ujian Harian Matematika Trigonometri"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-lg p-2 text-slate-800 dark:text-slate-100"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Mata Pelajaran</label>
                  <input
                    type="text"
                    required
                    value={newSubject}
                    onChange={(e) => setNewSubject(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-lg p-2 text-slate-800 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Tingkat Kelas</label>
                  <select
                    value={newGrade}
                    onChange={(e) => setNewGrade(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-lg p-2 text-slate-800 dark:text-slate-100"
                  >
                    <option value="X">Kelas X</option>
                    <option value="XI">Kelas XI</option>
                    <option value="XII">Kelas XII</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Durasi (Menit)</label>
                  <input
                    type="number"
                    min={15}
                    max={180}
                    value={newDuration}
                    onChange={(e) => setNewDuration(Number(e.target.value))}
                    className="w-full bg-slate-50 dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-lg p-2 text-slate-800 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Token Akses</label>
                  <input
                    type="text"
                    value={newToken}
                    onChange={(e) => setNewToken(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-lg p-2 text-slate-800 dark:text-slate-100 font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Protokol Anti-Nyontek</label>
                <select
                  value={newAntiCheat}
                  onChange={(e) => setNewAntiCheat(e.target.value as any)}
                  className="w-full bg-slate-50 dark:bg-[#1E3340] border border-slate-200 dark:border-slate-700 rounded-lg p-2 text-slate-800 dark:text-slate-100"
                >
                  <option value="strict">Ketat (Wajib Kamera + Kunci Fullscreen + Batas 3 Tab)</option>
                  <option value="standard">Standar (Kamera + Peringatan)</option>
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-lg font-medium"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-teal-600 hover:bg-teal-500 text-white rounded-lg font-bold"
                >
                  Buat Ujian
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
